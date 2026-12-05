/**
 * Cross-impact composition: merge, supersession, and progressive sequencing.
 *
 * Extracted from core/ImpactResolver.ts in the Wave 6 monolith split — the
 * composition responsibility. Dependency direction is strictly one-way:
 * this module consumes resolveImpacts (for sequenceImpacts' progressive
 * resolution); the resolver never imports composition. mergeImpacts itself
 * is pure structure-on-structure composition with no world resolution.
 *
 * Semantics pinned by tests/unit/engine/core/impactMergeSemantics.test.ts:
 * shallow entity-merge, nested-object replacement, deterministic add/delete
 * supersession, loss-aware conflicting-write detection.
 */

import { resolveImpacts } from "./ImpactResolver";
import { ENTITY_UPDATE_CONFIGS } from "@/engine/core/impactFieldApplication";
import type { WorldState } from "@/engine/types/world";
import type { StateImpact } from "@/engine/core/StateImpact";
import { mergeHeyaCulturePatch } from "@/engine/core/ImpactBuilder";
import { getNextTimestamp } from "@/engine/core/StateImpact";
import { error, warn } from "@/engine/utils/Logger";

/**
 * Wave 6 loud rejection: when two impacts in one batch write the same nested
 * plain-object key on the same entity, the shallow merge silently discards
 * the first write's subfields. Replacement is sometimes intentional, so this
 * warns rather than throws — but the warning names the entity, field, and
 * key so the lossy write is discoverable instead of silent. Shared object
 * identity (same reference written twice) loses nothing and does not warn;
 * arrays are wholesale-replaced by design and also do not warn.
 */
export function reportConflictingNestedWrites(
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

/**
 * Fold segment-channel writes (recruitment/economy/history) into the merged impact —
 * key-level so disjoint producers compose. Extracted module-level so
 * mergeImpacts stays inside the function-length budget as channels accrete.
 */
function mergeSegmentChannels(merged: StateImpact, impact: StateImpact): void {
  if (impact.recruitmentUpdates) {
    merged.recruitmentUpdates = {
      ...(merged.recruitmentUpdates || {}),
      ...impact.recruitmentUpdates,
    };
  }
  if (impact.economyUpdates) {
    merged.economyUpdates = { ...(merged.economyUpdates || {}), ...impact.economyUpdates };
  }
  if (impact.historyUpdates) {
    merged.historyUpdates = { ...(merged.historyUpdates || {}), ...impact.historyUpdates };
  }
  if (impact.trainingUpdates) {
    merged.trainingUpdates = { ...(merged.trainingUpdates || {}), ...impact.trainingUpdates };
  }
  if (impact.competitionUpdates) {
    merged.competitionUpdates = {
      ...(merged.competitionUpdates || {}),
      ...impact.competitionUpdates,
    };
  }
  if (impact.decisionsUpdates) {
    merged.decisionsUpdates = { ...(merged.decisionsUpdates || {}), ...impact.decisionsUpdates };
  }
  if (impact.narrativeUpdates) {
    merged.narrativeUpdates = { ...(merged.narrativeUpdates || {}), ...impact.narrativeUpdates };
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
      for (const [id, person] of impact.personIdentityUpserts)
        merged.personIdentityUpserts.set(id, person);
    }

    if (impact.culturePatches?.size) {
      if (!merged.culturePatches) merged.culturePatches = new Map();
      for (const [heyaId, patch] of impact.culturePatches) {
        const existing = merged.culturePatches.get(heyaId);
        merged.culturePatches.set(heyaId, mergeHeyaCulturePatch(existing, patch));
      }
    }

    if (impact.worldFields) {
      merged.worldFields = { ...(merged.worldFields || {}), ...impact.worldFields };
    }

    if (impact.runtimeUpdates) {
      merged.runtimeUpdates = { ...(merged.runtimeUpdates || {}), ...impact.runtimeUpdates };
    }

    mergeSegmentChannels(merged, impact);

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
export function dropSupersededDeletes(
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
export function dropSupersededAdds(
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
