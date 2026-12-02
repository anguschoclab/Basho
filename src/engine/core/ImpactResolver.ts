import type { WorldState } from "@/engine/types/world";
import type { NarrativeContext } from "@/engine/types/events";
import type { StateImpact } from "@/engine/core/StateImpact";
import { logEngineEvent } from "@/engine/events/events";
import { getNextTimestamp } from "@/engine/core/StateImpact";
import { error, warn } from "@/engine/utils/Logger";
import { dedupeIdList } from "@/engine/core/idIntegrity";
import { clearQueryCaches } from "@/engine/core/queries";
import { calculateTenureAchievements } from "@/engine/legacy/lineage";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";

/**
 * V17-D04 — does this impact change anything a roster/bias memoization
 * could be serving? `getHeyaRoster` caches by (world, week), so any world
 * that stays referenced after a roster mutation — or is poked in place by
 * a non-canonical caller — must not keep serving the pre-change roster.
 * Clearing is a WeakMap reassign — cheap, and idempotent across a batch.
 */
function impactAffectsRosterQueries(impact: StateImpact): boolean {
  const c = impact.collections;
  if (
    c?.rikishiToAdd?.length ||
    c?.rikishiToRemove?.length ||
    c?.rikishiToHistorical?.length ||
    c?.rikishiFromHistorical?.length ||
    c?.heyaToAdd?.length
  ) {
    return true;
  }
  if (impact.deletedEntities?.rikishiIds?.length || impact.deletedEntities?.heyaIds?.length) {
    return true;
  }
  for (const u of impact.entities?.heyaUpdates?.values() ?? []) {
    if ("rikishiIds" in u) return true;
  }
  for (const u of impact.entities?.rikishiUpdates?.values() ?? []) {
    if ("heyaId" in u) return true;
  }
  const wf = impact.worldFields as { heyas?: unknown; rikishi?: unknown } | undefined;
  if (wf?.heyas !== undefined || wf?.rikishi !== undefined) return true;
  return false;
}

/**
 * Registry of entity update configurations for generic application.
 */
interface EntityUpdateConfig {
  impactField: string;
  worldField: keyof WorldState;
  nestedField?: string;
  isRecord?: boolean;
  /** Entity ID-list fields deduplicated after each merge (ID integrity). */
  idListFields?: string[];
  condition?: (world: WorldState) => boolean;
}

/**
 * ID-list fields enforced unique on entities when they are created or
 * patched. Central list for both the update merge path and collection adds.
 */
const HEYA_ID_LIST_FIELDS = ["rikishiIds", "staffIds"];
const RIKISHI_ID_LIST_FIELDS = ["tsukebitoIds", "menteeIds"];

/**
 * Return `entity` with the given array fields deduplicated. Returns the same
 * reference when every field is already unique (dedupeIdList fast path), so
 * clean merges allocate nothing extra.
 */
function sanitizeIdListFields<T>(entity: T, fields: string[]): T {
  let out = entity;
  for (const f of fields) {
    const arr = (entity as Record<string, unknown>)[f];
    if (Array.isArray(arr)) {
      const deduped = dedupeIdList(arr as string[]);
      if (deduped !== arr) out = { ...out, [f]: deduped };
    }
  }
  return out;
}

const ENTITY_UPDATE_CONFIGS: EntityUpdateConfig[] = [
  { impactField: "heyaUpdates", worldField: "heyas", idListFields: HEYA_ID_LIST_FIELDS },
  { impactField: "rikishiUpdates", worldField: "rikishi", idListFields: RIKISHI_ID_LIST_FIELDS },
  { impactField: "oyakataUpdates", worldField: "oyakata" },
  { impactField: "trainingStateUpdates", worldField: "trainingState" },
  { impactField: "staffUpdates", worldField: "staff", condition: (w) => !!w.staff },
  {
    impactField: "sponsorUpdates",
    worldField: "sponsorPool",
    nestedField: "sponsors",
    condition: (w) => !!w.sponsorPool,
  },
  {
    impactField: "koenkaiUpdates",
    worldField: "sponsorPool",
    nestedField: "koenkais",
    condition: (w) => !!w.sponsorPool,
  },
  {
    impactField: "myosekiUpdates",
    worldField: "myosekiMarket",
    nestedField: "stocks",
    isRecord: true,
    condition: (w) => !!w.myosekiMarket,
  },
];

function applyEntityUpdates(world: WorldState, entities: StateImpact["entities"]): WorldState {
  if (!entities) return world;
  let result = world;
  const entityMap = entities as Record<string, Map<string, unknown> | undefined>;

  for (const config of ENTITY_UPDATE_CONFIGS) {
    const updates = entityMap[config.impactField];
    if (!updates || updates.size === 0) continue;
    if (config.condition && !config.condition(result)) continue;

    if (config.isRecord) {
      const parent = result[config.worldField] as Record<string, unknown> | undefined;
      if (!parent || !config.nestedField) continue;
      const nextNested = { ...(parent[config.nestedField] as Record<string, unknown>) };
      for (const [id, update] of updates) {
        const existing = nextNested[id];
        nextNested[id] = existing
          ? { ...existing, ...(update as Record<string, unknown>) }
          : update;
      }
      result = { ...result, [config.worldField]: { ...parent, [config.nestedField]: nextNested } };
    } else if (config.nestedField) {
      const parent = result[config.worldField] as Record<string, unknown> | undefined;
      if (!parent) continue;
      const nextMap = new Map((parent[config.nestedField] as Map<string, unknown>) || new Map());
      for (const [id, update] of updates) {
        const existing = nextMap.get(id);
        nextMap.set(
          id,
          existing ? { ...existing, ...(update as Record<string, unknown>) } : update
        );
      }
      result = { ...result, [config.worldField]: { ...parent, [config.nestedField]: nextMap } };
    } else {
      const nextMap = new Map((result[config.worldField] as Map<string, unknown>) || new Map());
      for (const [id, update] of updates) {
        const existing = nextMap.get(id);
        const merged = existing ? { ...existing, ...(update as Record<string, unknown>) } : update;
        nextMap.set(
          id,
          config.idListFields ? sanitizeIdListFields(merged, config.idListFields) : merged
        );
      }
      result = { ...result, [config.worldField]: nextMap };
    }
  }

  // Historical rikishi updates: full replacement (no merge).
  // Summaries are atomic replacements for full Rikishi objects, not partial patches.
  const histUpdates = entityMap["historicalRikishiUpdates"];
  if (histUpdates && histUpdates.size > 0) {
    const nextHist = new Map(
      (result.historicalRikishi as Map<string, unknown> | undefined) || new Map()
    );
    for (const [id, update] of histUpdates) {
      nextHist.set(id, update);
    }
    result = { ...result, historicalRikishi: nextHist as WorldState["historicalRikishi"] };
  }

  return result;
}

/**
 * Appends items to `existing`, reminting any `.id` that collides with an
 * entry already present (or with an earlier append in the same batch) by
 * suffixing `-d${n}`. Deterministic: the suffix depends only on append order.
 * Seeded RNG labels can legitimately mint the same id twice in one batch
 * (e.g. two identical governance rulings for one heya on one day), and the
 * world-level ID-integrity invariant forbids duplicates in these arrays.
 */
function appendDeduped<T>(existing: readonly T[] | undefined, items: readonly T[]): T[] {
  // Fast path: no appended item carries a string `.id` (e.g. basho.matches
  // entries keyed by boutId), so dedupe is unreachable — skip building the
  // seen set, which is O(existing) on large arrays.
  let anyStringId = false;
  for (const item of items) {
    if (typeof (item as { id?: unknown }).id === "string") {
      anyStringId = true;
      break;
    }
  }
  if (!anyStringId) return [...(existing ?? []), ...items];

  const seen = new Set<string>();
  for (const e of existing ?? []) {
    const id = (e as { id?: unknown }).id;
    if (typeof id === "string") seen.add(id);
  }
  const out: T[] = [...(existing ?? [])];
  for (const item of items) {
    const id = (item as { id?: unknown }).id;
    if (typeof id !== "string" || !seen.has(id)) {
      if (typeof id === "string") seen.add(id);
      out.push(item);
      continue;
    }
    let n = 1;
    let nextId = `${id}-d${n}`;
    while (seen.has(nextId)) nextId = `${id}-d${++n}`;
    seen.add(nextId);
    out.push({ ...(item as object), id: nextId } as T);
  }
  return out;
}

function applyArrayAppends(world: WorldState, appends: StateImpact["arrayAppends"]): WorldState {
  if (!appends || appends.length === 0) return world;

  // Batch items by field to avoid intermediate array allocations
  const fieldItems = new Map<string, unknown[]>();
  for (const append of appends) {
    const existing = fieldItems.get(append.field);
    if (existing) {
      existing.push(...append.items);
    } else {
      fieldItems.set(append.field, [...append.items]);
    }
  }

  let result = world;
  for (const [field, items] of fieldItems) {
    switch (field) {
      case "history":
        result = { ...result, history: appendDeduped(result.history, items) as never };
        break;
      case "almanacSnapshots":
        result = {
          ...result,
          almanacSnapshots: appendDeduped(result.almanacSnapshots, items) as never,
        };
        break;
      case "basho.matches":
        if (result.currentBasho) {
          result = {
            ...result,
            currentBasho: {
              ...result.currentBasho,
              matches: appendDeduped(result.currentBasho.matches, items) as never,
            },
          };
        }
        break;
      case "governanceLog":
        result = {
          ...result,
          governanceLog: appendDeduped(result.governanceLog, items) as never,
        };
        break;
      case "awardLog":
        result = { ...result, awardLog: appendDeduped(result.awardLog, items) as never };
        break;
      case "myosekiMarket.history":
        if (result.myosekiMarket) {
          result = {
            ...result,
            myosekiMarket: {
              ...result.myosekiMarket,
              history: appendDeduped(result.myosekiMarket.history, items) as never,
            },
          };
        }
        break;
      case "pendingExhibitions":
        result = {
          ...result,
          pendingExhibitions: appendDeduped(result.pendingExhibitions, items) as never,
        };
        break;
    }
  }

  return result;
}

/**
 * Apply a single StateImpact to a WorldState.
 * Returns a new WorldState with the impact applied.
 * Pure: no side effects.
 */
export function applyImpact(world: WorldState, impact: StateImpact): WorldState {
  return _applyImpact({ ...world }, impact);
}

/**
 * Internal: applies a single impact to a WorldState.
 *
 * CONTRACT / WARNING: This function does NOT mutate an accumulator in-place.
 * It sequentially returns shallow copies of the result and its internal Maps for each applied change,
 * resulting in multiple allocations. Do not assume O(1) in-place mutation when chaining impacts.
 */

function mergeRecordWithRemovals<T>(existing: Record<string, T> | undefined, patch: Record<string, T | undefined>): Record<string, T> {
  const merged: Record<string, T> = {};
  for (const [key, value] of Object.entries(existing ?? {})) {
    if (!(key in patch) || patch[key] !== undefined) merged[key] = value;
  }
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) merged[key] = value;
  }
  return merged;
}

function _applyImpact(result: WorldState, impact: StateImpact): WorldState {
  // Apply entity updates
  result = applyEntityUpdates(result, impact.entities);

  // Apply canonical person identity upserts. Identities are immutable once present;
  // later writes replace only when the whole identity object is supplied (used by tests
  // and player-created identities), never through partial patching.
  if (impact.personIdentityUpserts?.size) {
    const next = new Map(result.personIdentities ?? []);
    for (const [id, person] of impact.personIdentityUpserts) next.set(id, person);
    result = { ...result, personIdentities: next };
  }

  // Apply per-heya cultural patches without losing sibling heya state. Nested objects
  // are shallow-composed; arrays and active-effect records supplied by a producer are
  // authoritative for that producer's patch key.
  if (impact.culturePatches?.size) {
    const heyas = { ...(result.culture?.heyas ?? {}) };
    for (const [heyaId, patch] of impact.culturePatches) {
      const existing = heyas[heyaId] ?? {};
      heyas[heyaId] = {
        ...existing,
        ...patch,
        knowledge: patch.knowledge ? mergeRecordWithRemovals(existing.knowledge, patch.knowledge) : existing.knowledge,
        activeEffects: patch.activeEffects ? mergeRecordWithRemovals(existing.activeEffects, patch.activeEffects) : existing.activeEffects,
        receipts: patch.receipts ? mergeRecordWithRemovals(existing.receipts, patch.receipts) : existing.receipts,
      };
    }
    result = { ...result, culture: { version: 1, ...(result.culture ?? {}), heyas } };
  }

  // Apply collection operations
  if (impact.collections) {
    result = applyCollections(result, impact.collections);
  }

  // Apply entity deletions
  if (impact.deletedEntities) {
    result = applyDeletedEntities(result, impact.deletedEntities);
  }

  // Apply world field updates
  if (impact.worldFields) {
    result = {
      ...result,
      ...impact.worldFields,
    };
  }

  // Apply array appends
  result = applyArrayAppends(result, impact.arrayAppends);

  return result;
}

/** Entity ids removed from the world by this impact (any collection or deletion op). */
function collectRemovedIds(impact: StateImpact, into: Set<string>): void {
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
function sweepMyosekiRefsToRemovedOwners(world: WorldState, removedIds: Set<string>): WorldState {
  const market = world.myosekiMarket;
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
  return { ...world, myosekiMarket: { ...market, stocks: nextStocks } };
}

/** Lazily-accumulated heya map shared across collection operations. */
interface HeyaSync {
  next: Map<string, import("@/engine/types/heya").Heya> | undefined;
  changed: boolean;
}

/** Applies all collection operations (adds/removes/migrations + roster sync). */
function applyCollections(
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
function applyRikishiRemovals(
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
function applyOyakataCollections(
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
function applyDeletedEntities(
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

/** "BOUT_RESOLVED" -> "Bout Resolved" */
function humanizeEventType(type: string): string {
  return type
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Builds a factual one-line summary from whichever context fields the producer
 * populated. Never fabricates entities — falls back to the event type itself.
 */
function summarizeEventData(type: string, data: NarrativeContext): string {
  const winner = typeof data.winner === "string" && data.winner ? data.winner : undefined;
  const loser = typeof data.loser === "string" && data.loser ? data.loser : undefined;
  const kimarite = typeof data.kimarite === "string" && data.kimarite ? data.kimarite : undefined;
  if (winner && loser) {
    return kimarite
      ? `${winner} defeated ${loser} by ${kimarite}.`
      : `${winner} defeated ${loser}.`;
  }
  const shikona = typeof data.shikona === "string" && data.shikona ? data.shikona : undefined;
  const label = humanizeEventType(type);
  return shikona ? `${label}: ${shikona}.` : `${label}.`;
}

/**
 * Resolves an array of StateImpact objects against a base WorldState.
 * Sequentially applies immutable patches, returning a new WorldState reference
 * if any impacts were applied.
 */
export function resolveImpacts(world: WorldState, impacts: StateImpact[]): WorldState {
  if (impacts.length === 0) {
    return world;
  }

  let result = { ...world };
  const removedPersonIds = new Set<string>();

  for (const impact of impacts) {
    try {
      const prev = result;
      result = _applyImpact(result, impact);
      result = reconcileOyakataLineage(prev, result, impact);
      if (impactAffectsRosterQueries(impact)) clearQueryCaches();
      collectRemovedIds(impact, removedPersonIds);

      // Log events (side effect isolated to coordinator)
      if (impact.events && impact.events.length > 0) {
        // logEngineEvent mutates world.events in place. The shallow copy above
        // shares that object with the caller's input, so detach it first or the
        // event log/dedupe writes would leak into the pre-resolution world.
        if (result.events !== undefined && result.events === world.events) {
          // dedupe keys are versioned with @dayIndex — keys from prior days
          // are unreachable dead weight, so don't pay to copy them.
          const dedupe =
            result.events.dedupeDay === result.dayIndexGlobal ? { ...result.events.dedupe } : {};
          result = {
            ...result,
            events: {
              ...result.events,
              log: [...result.events.log],
              dedupe,
            },
          };
        }
        for (const eventDef of impact.events) {
          const data = (eventDef.data ?? {}) as NarrativeContext & {
            title?: string;
            summary?: string;
          };
          logEngineEvent(result, {
            type: eventDef.type,
            category: eventDef.category,
            heyaId: eventDef.heyaId,
            rikishiId: eventDef.rikishiId,
            data: eventDef.data,
            importance: eventDef.importance || "notable",
            causalEventId: eventDef.causalEventId,
            title: data.title || humanizeEventType(eventDef.type),
            summary: data.summary || summarizeEventData(eventDef.type, data),
          });
        }
      }
    } catch (err) {
      error(
        `Error in impact from "${impact.metadata?.source || "unknown"}"`,
        "ImpactResolver",
        err
      );
    }
  }

  result = sweepMyosekiRefsToRemovedOwners(result, removedPersonIds);

  return result;
}

/**
 * Per-heya oyakata legacy ledger. `recordOyakataHandover` writes `lineage`
 * in the same patch that swaps `oyakataId`, but the DynastyService paths
 * (heir succession, trustee fallback, forced retirement) write the field
 * directly — without this sweep nearly every transition leaves the tree
 * empty (v10: 46/47 successions recorded nothing). Runs at the single
 * chokepoint every writer flows through: a heya patch that changes
 * `oyakataId` without carrying its own `lineage` write.
 */
function reconcileOyakataLineage(
  prev: WorldState,
  result: WorldState,
  impact: StateImpact
): WorldState {
  const updates = impact.entities?.heyaUpdates;
  if (!updates?.size) return result;

  let patched: WorldState["heyas"] | undefined;
  for (const [heyaId, update] of updates) {
    if (!("oyakataId" in update) || "lineage" in update) continue;
    const before = prev.heyas.get(heyaId);
    const after = result.heyas.get(heyaId);
    const nextId = after?.oyakataId;
    if (!after || !nextId || before?.oyakataId === nextId) continue;

    const lineage = [...(after.lineage ?? [])];
    if (lineage.length === 0 && before?.oyakataId) {
      // Saves/genesis worlds predating the ledger: the outgoing master was
      // never recorded — backfill his tenure so the tree isn't truncated.
      const outgoing = prev.oyakata?.get(before.oyakataId);
      lineage.push({
        oyakataId: before.oyakataId,
        name: outgoing?.name ?? before.oyakataId,
        generation: 1,
        startYear: Math.max(
          DEFAULT_START_YEAR,
          result.year - Math.max(0, outgoing?.yearsInCharge ?? 0)
        ),
        achievements: {
          titlesWon: 0,
          rekishiProducedCount: 0,
          sekitoriCount: 0,
          specialAwards: [],
        },
        ...(outgoing?.isCaretaker ? { notes: "Trustee appointment" } : {}),
      });
    }
    const lastIdx = lineage.length - 1;
    if (lastIdx >= 0 && lineage[lastIdx].endYear === undefined) {
      lineage[lastIdx] = {
        ...lineage[lastIdx],
        endYear: result.year,
        achievements: calculateTenureAchievements(result, after),
      };
    }
    const incoming = result.oyakata?.get(nextId);
    lineage.push({
      oyakataId: nextId,
      name: incoming?.name ?? nextId,
      generation: lineage.length + 1,
      startYear: result.year,
      achievements: {
        titlesWon: 0,
        rekishiProducedCount: 0,
        sekitoriCount: 0,
        specialAwards: [],
      },
      ...(incoming?.isCaretaker ? { notes: "Trustee appointment" } : {}),
    });
    if (!patched) patched = new Map(result.heyas);
    patched.set(heyaId, {
      ...after,
      lineage,
      // A new master gets a grace window: the underperformance counter is
      // heya-level and would otherwise oust each successor within a year
      // (v12 probe: Nishonoseki churned three masters in three years).
      consecutiveUnderperformanceBasho: 0,
    });
  }
  return patched ? { ...result, heyas: patched } : result;
}

/**
 * Merges multiple StateImpact objects into a single impact.
 * Uses lazy sub-map creation and Map-based array append merging.
 */
/**
 * Wave 6 loud rejection: when two impacts in one batch write the same nested
 * plain-object key on the same entity, the shallow merge silently discards
 * the first write's subfields. Replacement is sometimes intentional, so this
 * warns rather than throws — but the warning names the entity, field, and
 * key so the lossy write is discoverable instead of silent. Shared object
 * identity (same reference written twice) loses nothing and does not warn;
 * arrays are wholesale-replaced by design and also do not warn.
 */
function reportConflictingNestedWrites(
  field: string,
  id: string,
  existing: unknown,
  update: unknown
): void {
  if (!existing || !update || typeof existing !== "object" || typeof update !== "object") return;
  const a = existing as Record<string, unknown>;
  const b = update as Record<string, unknown>;
  for (const key of Object.keys(b)) {
    const va = a[key];
    const vb = b[key];
    if (va === undefined || va === vb) continue;
    if (!va || !vb || typeof va !== "object" || typeof vb !== "object") continue;
    if (Array.isArray(va) || Array.isArray(vb)) continue;
    if (va instanceof Map || vb instanceof Map) continue;
    // True-loss discrimination: replacement of a nested object is only
    // certainly lossy when the discarded object carries SUBFIELDS the winner
    // lacks entirely — those keys vanish from the entity. When the winner
    // carries every key the loser had, the collision is ambiguous by design:
    // the winner may be a strictly-later superset snapshot (the sequenced
    // composition pattern) or a stale-baseline overwrite — indistinguishable
    // at merge time, so it does not warn.
    const lostKeys = Object.keys(va as Record<string, unknown>).filter(
      (k) => !(k in (vb as Record<string, unknown>))
    );
    if (lostKeys.length === 0) continue;
    warn(
      `lossy nested write in merged impacts: ${field} "${id}" key "${key}" — ` +
        `subfields [${lostKeys.join(", ")}] are absent from the replacing object and silently vanish`,
      "ImpactResolver"
    );
  }
}

export function mergeImpacts(impacts: StateImpact[]): StateImpact {
  const merged: StateImpact = {
    metadata: {
      source: "merged",
      timestamp: getNextTimestamp(),
    },
  };

  // Accumulate array appends by field to avoid O(n²) .find()
  const appendMap = new Map<string, unknown[]>();

  for (const impact of impacts) {
    // Merge entity updates with lazy sub-map creation
    if (impact.entities) {
      if (!merged.entities) merged.entities = {};
      for (const config of ENTITY_UPDATE_CONFIGS) {
        const field = config.impactField;
        const sourceMap = (impact.entities as Record<string, Map<string, unknown> | undefined>)[
          field
        ];
        if (!sourceMap || sourceMap.size === 0) continue;
        let targetMap = (merged.entities as Record<string, Map<string, unknown> | undefined>)[
          field
        ];
        if (!targetMap) {
          targetMap = new Map();
          (merged.entities as Record<string, Map<string, unknown>>)[field] = targetMap;
        }
        for (const [id, update] of sourceMap) {
          const existing = targetMap.get(id);
          if (existing) reportConflictingNestedWrites(field, id, existing, update);
          targetMap.set(
            id,
            existing ? { ...existing, ...(update as Record<string, unknown>) } : update
          );
        }
      }

      // Historical rikishi updates: full replacement (last wins, no merge)
      const histSource = (impact.entities as Record<string, Map<string, unknown> | undefined>)[
        "historicalRikishiUpdates"
      ];
      if (histSource && histSource.size > 0) {
        let histTarget = (merged.entities as Record<string, Map<string, unknown> | undefined>)[
          "historicalRikishiUpdates"
        ];
        if (!histTarget) {
          histTarget = new Map();
          (merged.entities as Record<string, Map<string, unknown>>)["historicalRikishiUpdates"] =
            histTarget;
        }
        for (const [id, update] of histSource) {
          histTarget.set(id, update); // full replacement
        }
      }
    }

    // Merge collections with lazy array creation, then reconcile ordering:
    // this impact's adds supersede earlier-merged deletes of the same entity
    // (_applyImpact applies collections before deletes, so a stale delete
    // would kill a re-added entity).
    if (impact.collections) {
      if (!merged.collections) merged.collections = {};
      for (const key in impact.collections) {
        if (!Object.prototype.hasOwnProperty.call(impact.collections, key)) continue;
        const arr = (impact.collections as Record<string, unknown[]>)[key];
        if (!Array.isArray(arr) || arr.length === 0) continue;
        let target = (merged.collections as Record<string, unknown[]>)[key];
        if (!target) {
          target = [];
          (merged.collections as Record<string, unknown[]>)[key] = target;
        }
        target.push(...arr);
      }
      dropSupersededDeletes(merged, impact.collections);
    }

    // Merge deletions with lazy array creation, then drop earlier-merged
    // adds of the same entity (delete wins for the later writer).
    if (impact.deletedEntities) {
      if (!merged.deletedEntities) merged.deletedEntities = {};
      for (const key in impact.deletedEntities) {
        if (!Object.prototype.hasOwnProperty.call(impact.deletedEntities, key)) continue;
        const ids = (impact.deletedEntities as Record<string, string[]>)[key];
        if (!Array.isArray(ids) || ids.length === 0) continue;
        let target = (merged.deletedEntities as Record<string, string[]>)[key];
        if (!target) {
          target = [];
          (merged.deletedEntities as Record<string, string[]>)[key] = target;
        }
        target.push(...ids);
      }
      dropSupersededAdds(merged, impact.deletedEntities);
    }

    if (impact.personIdentityUpserts?.size) {
      if (!merged.personIdentityUpserts) merged.personIdentityUpserts = new Map();
      for (const [id, person] of impact.personIdentityUpserts) merged.personIdentityUpserts.set(id, person);
    }

    if (impact.culturePatches?.size) {
      if (!merged.culturePatches) merged.culturePatches = new Map();
      for (const [heyaId, patch] of impact.culturePatches) {
        const existing = merged.culturePatches.get(heyaId);
        merged.culturePatches.set(heyaId, existing ? { ...existing, ...patch } : patch);
      }
    }

    if (impact.worldFields) {
      merged.worldFields = { ...(merged.worldFields || {}), ...impact.worldFields };
    }

    // Accumulate array appends by field
    if (impact.arrayAppends) {
      for (const append of impact.arrayAppends) {
        const existing = appendMap.get(append.field);
        if (existing) {
          existing.push(...append.items);
        } else {
          appendMap.set(append.field, [...append.items]);
        }
      }
    }

    // Merge events
    if (impact.events && impact.events.length > 0) {
      if (!merged.events) merged.events = [];
      merged.events.push(...impact.events);
    }
  }

  // Convert accumulated array appends back to array format
  if (appendMap.size > 0) {
    merged.arrayAppends = [];
    for (const [field, items] of appendMap.entries()) {
      merged.arrayAppends.push({ field, items } as never);
    }
  }

  return merged;
}

/**
 * Adds in `collections` supersede earlier-merged deletes of the same entity
 * (last-wins across the merged batch).
 */
function dropSupersededDeletes(
  merged: StateImpact,
  collections: NonNullable<StateImpact["collections"]>
): void {
  const deletes = merged.deletedEntities as Record<string, string[] | undefined> | undefined;
  if (!deletes) return;
  const cols = collections as Record<string, unknown[] | undefined>;
  const supersede = (addKey: string, deleteKey: string, flatKey?: string) => {
    const ids = new Set<string>([
      ...(cols[addKey] ?? []).map((o) => (o as { id: string }).id),
      ...((flatKey ? (cols[flatKey] as string[] | undefined) : undefined) ?? []),
    ]);
    const existing = deletes[deleteKey];
    if (existing && ids.size > 0) deletes[deleteKey] = existing.filter((id) => !ids.has(id));
  };
  supersede("rikishiToAdd", "rikishiIds", "activeRikishiIdsToAdd");
  supersede("heyaToAdd", "heyaIds");
  supersede("oyakataToAdd", "oyakataIds");
}

/**
 * Deletes in `deleted` supersede earlier-merged adds of the same entity
 * (last-wins across the merged batch).
 */
function dropSupersededAdds(
  merged: StateImpact,
  deleted: NonNullable<StateImpact["deletedEntities"]>
): void {
  const cols = merged.collections as Record<string, unknown[] | undefined> | undefined;
  if (!cols) return;
  const dropObjects = (addKey: string, ids: Set<string>) => {
    const arr = cols[addKey];
    if (arr) cols[addKey] = arr.filter((o) => !ids.has((o as { id: string }).id));
  };
  const dropIds = (addKey: string, ids: Set<string>) => {
    const arr = cols[addKey] as string[] | undefined;
    if (arr) cols[addKey] = arr.filter((id) => !ids.has(id));
  };
  if (deleted.rikishiIds?.length) {
    const ids = new Set(deleted.rikishiIds);
    dropObjects("rikishiToAdd", ids);
    dropIds("activeRikishiIdsToAdd", ids);
  }
  if (deleted.heyaIds?.length) dropObjects("heyaToAdd", new Set(deleted.heyaIds));
  if (deleted.oyakataIds?.length) dropObjects("oyakataToAdd", new Set(deleted.oyakataIds));
}

/**
 * Sequentially compute StateImpacts against a progressively-resolved world.
 *
 * Contract:
 * - Executes producer functions sequentially in array order.
 * - Each producer receives a `WorldState` that includes all impacts resolved by earlier producers in the array.
 * - `resolveImpacts` is called internally after each non-null impact, returning a new `WorldState` reference.
 * - Fault Isolation: If a producer throws an error, it is logged and execution continues. Impacts from previous producers in the array are preserved.
 *
 * Why sequence instead of flat merge?
 * `mergeImpacts` composes entity/world-field updates with last-wins semantics.
 * When several producers each write a COMPLETE snapshot derived from the same base world
 * (e.g. `economics`, `funds`, `stats`, `candidatePool`, `mediaState`), a flat merge silently discards
 * all but the last writer's absolute replacements if their domains intersect (e.g., the JSA-salary-credit bug).
 * Sequencing ensures every absolute value computed incorporates earlier updates.
 *
 * @param world - The initial `WorldState` base.
 * @param producers - An array of functions returning `StateImpact | null | undefined`.
 * @returns An object containing the array of generated `StateImpact`s and the final resolved `WorldState`.
 */
export function sequenceImpacts(
  world: WorldState,
  producers: Array<(w: WorldState) => StateImpact | null | undefined>
): { impacts: StateImpact[]; world: WorldState } {
  const impacts: StateImpact[] = [];
  let current = world;
  for (const produce of producers) {
    // Per-producer fault isolation — one throwing producer must not discard
    // the impacts already computed in this batch (matches resolveImpacts).
    try {
      const impact = produce(current);
      if (!impact) continue;
      impacts.push(impact);
      current = resolveImpacts(current, [impact]);
    } catch (err) {
      error(`Error in sequenced producer "${produce.name || "anonymous"}"`, "ImpactResolver", err);
    }
  }
  return { impacts, world: current };
}
