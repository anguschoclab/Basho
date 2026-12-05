/**
 * impactRemovals.ts — entity collection and removal machinery extracted from
 * ImpactResolver.ts: collection adds/removes, rikishi lifecycle transitions,
 * deleted-entity application, and the myoseki owner-reference sweep.
 */

import type { WorldState } from "@/engine/types/world";
import type { StateImpact } from "@/engine/core/StateImpact";
import {
  sanitizeIdListFields,
  HEYA_ID_LIST_FIELDS,
  RIKISHI_ID_LIST_FIELDS,
} from "@/engine/core/impactFieldApplication";

/** Entity ids removed from the world by this impact (any collection or deletion op). */
export function collectRemovedIds(impact: StateImpact, into: Set<string>): void {
  const c = impact.collections;
  for (const id of c?.rikishiToRemove ?? []) into.add(id);
  for (const id of c?.oyakataToRemove ?? []) into.add(id);
  const d = impact.deletedEntities;
  for (const id of d?.rikishiIds ?? []) into.add(id);
  for (const id of d?.oyakataIds ?? []) into.add(id);
  for (const id of d?.heyaIds ?? []) into.add(id);
}

/**
 * V17-D02 — resolve-time ref sweep. Producers race on absolute
 * `worldFields.myosekiMarket` writes (merge last-wins), so a stale write
 * can resurrect stocks owned by an oyakata a succession/merger removed in
 * the same batch. Stocks whose ownerId/holderId references an id the batch
 * actually removed are released to the JSA pool — mirrors
 * releaseElderStockToPool. Runs once per batch so resurrection by a later
 * impact is also caught.
 */
export function sweepMyosekiRefsToRemovedOwners(
  world: WorldState,
  removedIds: Set<string>
): WorldState {
  const market = world.economy?.myosekiMarket;
  if (!market?.stocks || removedIds.size === 0) return world;

  let changed = false;
  const nextStocks: typeof market.stocks = {};
  for (const [id, stock] of Object.entries(market.stocks)) {
    if (!removedIds.has(stock.ownerId) && !removedIds.has(stock.holderId)) {
      nextStocks[id] = stock;
    } else {
      nextStocks[id] = {
        ...stock,
        ownerId: "JSA",
        holderId: "JSA",
        status: "available",
        askingPrice: undefined,
        leaseFee: undefined,
      };
      changed = true;
    }
  }
  if (!changed) return world;
  return {
    ...world,
    economy: { ...world.economy, myosekiMarket: { ...market, stocks: nextStocks } },
  };
}

/** Lazily-accumulated heya map shared across collection operations. */
interface HeyaSync {
  next: Map<string, import("@/engine/types/heya").Heya> | undefined;
  changed: boolean;
}

/** Applies all collection operations (adds/removes/migrations + roster sync). */
export function applyCollections(
  result: WorldState,
  collections: NonNullable<StateImpact["collections"]>
): WorldState {
  const sync: HeyaSync = { next: undefined, changed: false };
  const ensureHeyas = (): Map<string, import("@/engine/types/heya").Heya> => {
    if (!sync.next) sync.next = new Map(result.heyas);
    return sync.next;
  };

  // Handle activeRikishiIds operations
  if (collections.activeRikishiIdsToAdd || collections.activeRikishiIdsToRemove) {
    const nextActiveIds = new Set(result.activeRikishiIds);
    if (collections.activeRikishiIdsToAdd) {
      for (const id of collections.activeRikishiIdsToAdd) {
        nextActiveIds.add(id);
      }
    }
    if (collections.activeRikishiIdsToRemove) {
      for (const id of collections.activeRikishiIdsToRemove) {
        nextActiveIds.delete(id);
      }
    }
    result = { ...result, activeRikishiIds: nextActiveIds };
  }

  if (collections.rikishiToAdd) {
    const nextRikishi = new Map(result.rikishi);
    for (const rikishi of collections.rikishiToAdd) {
      nextRikishi.set(rikishi.id, sanitizeIdListFields(rikishi, RIKISHI_ID_LIST_FIELDS));

      // Sync Heya Roster
      const heya = sync.next?.get(rikishi.heyaId) || result.heyas.get(rikishi.heyaId);
      if (heya) {
        const ids = new Set(heya.rikishiIds || []);
        ids.add(rikishi.id);
        ensureHeyas().set(rikishi.heyaId, { ...heya, rikishiIds: Array.from(ids) });
        sync.changed = true;
      }
    }
    result = { ...result, rikishi: nextRikishi };
  }

  if (collections.rikishiToRemove || collections.rikishiToHistorical) {
    result = applyRikishiRemovals(result, collections, sync, ensureHeyas);
  }

  if (collections.heyaToAdd) {
    const nextHeyas = ensureHeyas();
    for (const h of collections.heyaToAdd) {
      nextHeyas.set(h.id, sanitizeIdListFields(h, HEYA_ID_LIST_FIELDS));
    }
    sync.changed = true;
  }

  if (sync.changed && sync.next) {
    result = { ...result, heyas: sync.next };
  }

  if (collections.rikishiFromHistorical) {
    const nextRikishi = new Map(result.rikishi);
    const nextHistorical = new Map(result.historicalRikishi);
    for (const id of collections.rikishiFromHistorical) {
      const entry = nextHistorical.get(id);
      if (entry) {
        nextHistorical.delete(id);
        // Only move full Rikishi back to active. Summaries are compact
        // records that cannot be re-activated directly; re-activation would
        // need to load the full record from cold storage first.
        if ("stats" in entry && (entry as { isSummary?: unknown }).isSummary !== true) {
          nextRikishi.set(id, entry);
        }
      }
    }
    result = { ...result, rikishi: nextRikishi, historicalRikishi: nextHistorical };
  }

  if (collections.staffToAdd) {
    const nextStaff = new Map(result.staff);
    for (const s of collections.staffToAdd) {
      nextStaff.set(s.id, s);
    }
    result = { ...result, staff: nextStaff };
  }

  if (collections.staffToRemove) {
    const nextStaff = new Map(result.staff);
    for (const id of collections.staffToRemove) {
      nextStaff.delete(id);
    }
    result = { ...result, staff: nextStaff };
  }

  result = applyOyakataCollections(result, collections);

  return result;
}

/**
 * Rikishi removals (active roster drops + retirements to historical), sharing
 * one rikishi map and one removals-by-heya ledger for roster sync.
 */
export function applyRikishiRemovals(
  result: WorldState,
  collections: NonNullable<StateImpact["collections"]>,
  sync: HeyaSync,
  ensureHeyas: () => Map<string, import("@/engine/types/heya").Heya>
): WorldState {
  const nextRikishi = new Map(result.rikishi);
  const nextHistorical = collections.rikishiToHistorical
    ? new Map(result.historicalRikishi)
    : result.historicalRikishi;
  const removalsByHeya = new Map<string, Set<string>>();

  const stageRemoval = (heyaId: string, id: string): void => {
    let bucket = removalsByHeya.get(heyaId);
    if (!bucket) {
      bucket = new Set();
      removalsByHeya.set(heyaId, bucket);
    }
    bucket.add(id);
  };

  if (collections.rikishiToRemove) {
    for (const id of collections.rikishiToRemove) {
      const r = nextRikishi.get(id);
      if (r) {
        stageRemoval(r.heyaId, id);
        nextRikishi.delete(id);
      }
    }
  }

  if (collections.rikishiToHistorical) {
    for (const id of collections.rikishiToHistorical) {
      const rikishi = nextRikishi.get(id);
      if (rikishi) {
        nextRikishi.delete(id);
        nextHistorical.set(id, rikishi);
        stageRemoval(rikishi.heyaId, id);
      }
    }
  }

  for (const [heyaId, idsToRemove] of removalsByHeya) {
    const heya = sync.next?.get(heyaId) || result.heyas.get(heyaId);
    if (heya) {
      const ids = new Set(heya.rikishiIds || []);
      for (const id of idsToRemove) ids.delete(id);
      ensureHeyas().set(heyaId, { ...heya, rikishiIds: Array.from(ids) });
      sync.changed = true;
    }
  }
  return { ...result, rikishi: nextRikishi, historicalRikishi: nextHistorical };
}

/** Applies oyakata add/remove collections. */
export function applyOyakataCollections(
  result: WorldState,
  collections: NonNullable<StateImpact["collections"]>
): WorldState {
  if (collections.oyakataToAdd) {
    const nextOyakata = new Map(result.oyakata);
    for (const o of collections.oyakataToAdd) {
      nextOyakata.set(o.id, o);
    }
    result = { ...result, oyakata: nextOyakata };
  }

  if (collections.oyakataToRemove) {
    const nextOyakata = new Map(result.oyakata);
    for (const id of collections.oyakataToRemove) {
      nextOyakata.delete(id);
    }
    result = { ...result, oyakata: nextOyakata };
  }
  return result;
}

/** Applies entity deletions (heya/oyakata/rikishi ID lists). */
export function applyDeletedEntities(
  result: WorldState,
  deleted: NonNullable<StateImpact["deletedEntities"]>
): WorldState {
  if (deleted.heyaIds && deleted.heyaIds.length > 0) {
    const nextHeyas = new Map(result.heyas);
    for (const id of deleted.heyaIds) {
      nextHeyas.delete(id);
    }
    result = { ...result, heyas: nextHeyas };
  }

  if (deleted.oyakataIds && deleted.oyakataIds.length > 0) {
    const nextOyakata = new Map(result.oyakata);
    for (const id of deleted.oyakataIds) {
      nextOyakata.delete(id);
    }
    result = { ...result, oyakata: nextOyakata };
  }

  if (deleted.rikishiIds && deleted.rikishiIds.length > 0) {
    const nextRikishi = new Map(result.rikishi);
    for (const id of deleted.rikishiIds) {
      nextRikishi.delete(id);
    }
    result = { ...result, rikishi: nextRikishi };
  }

  return result;
}
