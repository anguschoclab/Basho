/**
 * impactFieldApplication.ts — impact field-application machinery extracted
 * from ImpactResolver.ts: entity-update configs and generic application,
 * dotted container paths, ID-list sanitization, array-append batching, and
 * the removal-aware record merge used by the culture channel.
 */

import type { WorldState } from "@/engine/types/world";
import type { StateImpact } from "@/engine/core/StateImpact";
import { dedupeIdList } from "@/engine/core/idIntegrity";
import { deepMerge } from "@/engine/utils/objectMerge";

/**
 * Registry of entity update configurations for generic application.
 */
export interface EntityUpdateConfig {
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

export const HEYA_ID_LIST_FIELDS = ["rikishiIds", "staffIds", "absorbedRikishiIds"];
export const RIKISHI_ID_LIST_FIELDS = ["tsukebitoIds", "menteeIds"];

/**
 * Return `entity` with the given array fields deduplicated. Returns the same
 * reference when every field is already unique (dedupeIdList fast path), so
 * clean merges allocate nothing extra.
 */
export function sanitizeIdListFields<T>(entity: T, fields: string[]): T {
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
export function resolveContainerPath(world: WorldState, path: string): unknown {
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
export function withContainerPath(world: WorldState, path: string, value: unknown): WorldState {
  const parts = path.split(".");
  if (parts.length === 1) {
    return { ...world, [parts[0]]: value } as WorldState;
  }
  const [head, ...rest] = parts;
  const parent = (world as unknown as Record<string, unknown>)[head];
  const inner = withContainerPath((parent ?? {}) as WorldState, rest.join("."), value);
  return { ...world, [head]: inner } as WorldState;
}

export function applyEntityUpdates(
  world: WorldState,
  entities: StateImpact["entities"]
): WorldState {
  if (!entities) return world;
  let result = world;
  const entityMap = entities as Record<string, Map<string, unknown> | undefined>;

  for (const config of ENTITY_UPDATE_CONFIGS) {
    const updates = entityMap[config.impactField];
    if (!updates || updates.size === 0) continue;
    if (config.condition && !config.condition(result)) continue;

    if (config.isRecord) {
      const parent = resolveContainerPath(result, config.worldField) as
        Record<string, unknown> | undefined;
      if (!parent || !config.nestedField) continue;
      const nextNested = { ...(parent[config.nestedField] as Record<string, unknown>) };
      for (const [id, update] of updates) {
        const existing = nextNested[id];
        nextNested[id] = existing
          ? deepMerge(existing as Record<string, unknown>, update as Record<string, unknown>)
          : update;
      }
      result = withContainerPath(result, config.worldField, {
        ...parent,
        [config.nestedField]: nextNested,
      });
    } else if (config.nestedField) {
      const parent = resolveContainerPath(result, config.worldField) as
        Record<string, unknown> | undefined;
      if (!parent) continue;
      const nextMap = new Map((parent[config.nestedField] as Map<string, unknown>) || new Map());
      for (const [id, update] of updates) {
        const existing = nextMap.get(id);
        nextMap.set(
          id,
          existing
            ? deepMerge(existing as Record<string, unknown>, update as Record<string, unknown>)
            : update
        );
      }
      result = withContainerPath(result, config.worldField, {
        ...parent,
        [config.nestedField]: nextMap,
      });
    } else {
      const nextMap = new Map(
        (resolveContainerPath(result, config.worldField) as Map<string, unknown>) || new Map()
      );
      for (const [id, update] of updates) {
        const existing = nextMap.get(id);
        const merged = existing
          ? deepMerge(existing as Record<string, unknown>, update as Record<string, unknown>)
          : update;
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
export function appendDeduped<T>(existing: readonly T[] | undefined, items: readonly T[]): T[] {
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

export function applyArrayAppends(
  world: WorldState,
  appends: StateImpact["arrayAppends"]
): WorldState {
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
            pendingExhibitions: appendDeduped(
              result.competition.pendingExhibitions,
              items
            ) as never,
          },
        };
        break;
    }
  }

  return result;
}

export function mergeRecordWithRemovals<T>(
  existing: Record<string, T> | undefined,
  patch: Record<string, T | undefined>
): Record<string, T> {
  const merged: Record<string, T> = {};
  for (const [key, value] of Object.entries(existing ?? {})) {
    if (!(key in patch) || patch[key] !== undefined) merged[key] = value;
  }
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) merged[key] = value;
  }
  return merged;
}
