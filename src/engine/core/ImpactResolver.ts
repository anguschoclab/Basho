import type { WorldState } from "@/engine/types/world";
import type { NarrativeContext } from "@/engine/types/events";
import type { StateImpact } from "@/engine/core/StateImpact";
import { logEngineEvent } from "@/engine/events/events";
import { error } from "@/engine/utils/Logger";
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
  /**
   * World container key — dot-separated for segment-nested containers
   * ("economy.sponsorPool"). Top-level keys resolve exactly as before;
   * the type is widened to string because segmentation moves fields out
   * of keyof WorldState incrementally.
   */
  worldField: string;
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

export const ENTITY_UPDATE_CONFIGS: EntityUpdateConfig[] = [
  { impactField: "heyaUpdates", worldField: "heyas", idListFields: HEYA_ID_LIST_FIELDS },
  { impactField: "rikishiUpdates", worldField: "rikishi", idListFields: RIKISHI_ID_LIST_FIELDS },
  { impactField: "oyakataUpdates", worldField: "oyakata" },
  { impactField: "trainingStateUpdates", worldField: "training.heyaStates" },
  { impactField: "staffUpdates", worldField: "staff", condition: (w) => !!w.staff },
  {
    impactField: "sponsorUpdates",
    worldField: "economy.sponsorPool",
    nestedField: "sponsors",
    condition: (w) => !!w.economy.sponsorPool,
  },
  {
    impactField: "koenkaiUpdates",
    worldField: "economy.sponsorPool",
    nestedField: "koenkais",
    condition: (w) => !!w.economy.sponsorPool,
  },
  {
    impactField: "myosekiUpdates",
    worldField: "economy.myosekiMarket",
    nestedField: "stocks",
    isRecord: true,
    condition: (w) => !!w.economy.myosekiMarket,
  },
];

/** Dotted-path read for segment-nested entity containers ("economy.sponsorPool"). */
function resolveContainerPath(world: WorldState, path: string): unknown {
  const parts = path.split(".");
  let cur: unknown = world;
  for (const part of parts) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

/**
 * Dotted-path immutable write-back — preserves every sibling along the path.
 * Only depth-1/2 paths exist today; written generically so future segment
 * migrations need no resolver changes.
 */
function withContainerPath(world: WorldState, path: string, value: unknown): WorldState {
  const parts = path.split(".");
  if (parts.length === 1) {
    return { ...world, [parts[0]]: value } as WorldState;
  }
  const [head, ...rest] = parts;
  const parent = (world as unknown as Record<string, unknown>)[head];
  const inner = withContainerPath(
    (parent ?? {}) as WorldState,
    rest.join("."),
    value
  );
  return { ...world, [head]: inner } as WorldState;
}

function applyEntityUpdates(world: WorldState, entities: StateImpact["entities"]): WorldState {
  if (!entities) return world;
  let result = world;
  const entityMap = entities as Record<string, Map<string, unknown> | undefined>;

  for (const config of ENTITY_UPDATE_CONFIGS) {
    const updates = entityMap[config.impactField];
    if (!updates || updates.size === 0) continue;
    if (config.condition && !config.condition(result)) continue;

    if (config.isRecord) {
      const parent = resolveContainerPath(result, config.worldField) as Record<string, unknown> | undefined;
      if (!parent || !config.nestedField) continue;
      const nextNested = { ...(parent[config.nestedField] as Record<string, unknown>) };
      for (const [id, update] of updates) {
        const existing = nextNested[id];
        nextNested[id] = existing
          ? { ...existing, ...(update as Record<string, unknown>) }
          : update;
      }
      result = withContainerPath(result, config.worldField, { ...parent, [config.nestedField]: nextNested });
    } else if (config.nestedField) {
      const parent = resolveContainerPath(result, config.worldField) as Record<string, unknown> | undefined;
      if (!parent) continue;
      const nextMap = new Map((parent[config.nestedField] as Map<string, unknown>) || new Map());
      for (const [id, update] of updates) {
        const existing = nextMap.get(id);
        nextMap.set(
          id,
          existing ? { ...existing, ...(update as Record<string, unknown>) } : update
        );
      }
      result = withContainerPath(result, config.worldField, { ...parent, [config.nestedField]: nextMap });
    } else {
      const nextMap = new Map((resolveContainerPath(result, config.worldField) as Map<string, unknown>) || new Map());
      for (const [id, update] of updates) {
        const existing = nextMap.get(id);
        const merged = existing ? { ...existing, ...(update as Record<string, unknown>) } : update;
        nextMap.set(
          id,
          config.idListFields ? sanitizeIdListFields(merged, config.idListFields) : merged
        );
      }
      result = withContainerPath(result, config.worldField, nextMap);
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
        result = {
          ...result,
          history: {
            ...result.history,
            ledger: appendDeduped(result.history.ledger, items) as never,
          },
        };
        break;
      case "almanacSnapshots":
        result = {
          ...result,
          history: {
            ...result.history,
            almanacSnapshots: appendDeduped(result.history.almanacSnapshots, items) as never,
          },
        };
        break;
      case "basho.matches":
        if (result.competition.basho) {
          result = {
            ...result,
            competition: {
              ...result.competition,
              basho: {
                ...result.competition.basho,
                matches: appendDeduped(result.competition.basho.matches, items) as never,
              },
            },
          };
        }
        break;
      case "governanceLog":
        result = {
          ...result,
          economy: {
            ...result.economy,
            governanceLog: appendDeduped(result.economy?.governanceLog, items) as never,
          },
        };
        break;
      case "awardLog":
        result = {
          ...result,
          history: {
            ...result.history,
            awardLog: appendDeduped(result.history.awardLog, items) as never,
          },
        };
        break;
      case "myosekiMarket.history":
        if (result.economy?.myosekiMarket) {
          result = {
            ...result,
            economy: {
              ...result.economy,
              myosekiMarket: {
                ...result.economy.myosekiMarket,
                history: appendDeduped(result.economy.myosekiMarket.history, items) as never,
              },
            },
          };
        }
        break;
      case "pendingExhibitions":
        result = {
          ...result,
          competition: {
            ...result.competition,
            pendingExhibitions: appendDeduped(result.competition.pendingExhibitions, items) as never,
          },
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
    const heyas = { ...(result.narrative.culture?.heyas ?? {}) };
    for (const [heyaId, patch] of impact.culturePatches) {
      const existing = heyas[heyaId] ?? {};
      heyas[heyaId] = {
        ...existing,
        ...patch,
        knowledge: patch.knowledge ? mergeRecordWithRemovals(existing.knowledge, patch.knowledge) : existing.knowledge,
        activeEffects: patch.activeEffects ? mergeRecordWithRemovals(existing.activeEffects, patch.activeEffects) : existing.activeEffects,
        receipts: patch.receipts ? mergeRecordWithRemovals(existing.receipts, patch.receipts) : existing.receipts,
        payments: patch.payments ? mergeRecordWithRemovals(existing.payments, patch.payments) : existing.payments,
        readings: patch.readings ? mergeRecordWithRemovals(existing.readings, patch.readings) : existing.readings,
        scheduledActions: patch.scheduledActions ? mergeRecordWithRemovals(existing.scheduledActions, patch.scheduledActions) : existing.scheduledActions,
        cooldowns: patch.cooldowns ? mergeRecordWithRemovals(existing.cooldowns, patch.cooldowns) : existing.cooldowns,
        interactionFamiliarity: patch.interactionFamiliarity ? mergeRecordWithRemovals(existing.interactionFamiliarity, patch.interactionFamiliarity) : existing.interactionFamiliarity,
      };
    }
    result = { ...result, narrative: { ...result.narrative, culture: { version: 1 as const, ...(result.narrative.culture ?? {}), heyas } } };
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

  // Apply runtime-control segment updates — granular shallow merge into
  // world.runtime (never whole-object replacement; see StateImpact.runtimeUpdates).
  if (impact.runtimeUpdates) {
    result = {
      ...result,
      runtime: { ...result.runtime, ...impact.runtimeUpdates },
    };
  }

  // Apply recruitment-segment updates — granular shallow merge into
  // world.recruitment (never whole-object replacement; see StateImpact.recruitmentUpdates).
  if (impact.recruitmentUpdates) {
    result = {
      ...result,
      recruitment: { ...result.recruitment, ...impact.recruitmentUpdates },
    };
  }

  // world.economy — same granular-composition contract as recruitment.
  if (impact.economyUpdates) {
    result = {
      ...result,
      economy: { ...result.economy, ...impact.economyUpdates },
    };
  }

  // world.history — same granular-composition contract as the other segments.
  if (impact.historyUpdates) {
    result = {
      ...result,
      history: { ...result.history, ...impact.historyUpdates },
    };
  }

  // world.training — same granular-composition contract as the other segments.
  if (impact.trainingUpdates) {
    result = {
      ...result,
      training: { ...(result.training ?? {}), ...impact.trainingUpdates },
    };
  }

  // world.competition — same granular-composition contract as the other segments.
  if (impact.competitionUpdates) {
    result = {
      ...result,
      competition: { ...(result.competition ?? {}), ...impact.competitionUpdates },
    };
  }

  if (impact.decisionsUpdates) {
    result = {
      ...result,
      decisions: { ...(result.decisions ?? {}), ...impact.decisionsUpdates },
    };
  }

  if (impact.narrativeUpdates) {
    result = {
      ...result,
      narrative: { ...(result.narrative ?? {}), ...impact.narrativeUpdates } as import("@/engine/types/world").NarrativeState,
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
        // logEngineEvent mutates world.narrative.events in place. The shallow copy above
        // shares that object with the caller's input, so detach it first or the
        // event log/dedupe writes would leak into the pre-resolution world.
        if (result.narrative?.events !== undefined && result.narrative.events === world.narrative?.events) {
          // dedupe keys are versioned with @dayIndex — keys from prior days
          // are unreachable dead weight, so don't pay to copy them.
          const dedupe =
            result.narrative.events.dedupeDay === result.dayIndexGlobal ? { ...result.narrative.events.dedupe } : {};
          result = {
            ...result,
            narrative: {
              ...result.narrative,
              events: {
                ...result.narrative.events,
                log: [...result.narrative.events.log],
                dedupe,
              },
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




