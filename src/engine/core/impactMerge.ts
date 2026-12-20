/**
 * Cross-impact composition: merge, supersession, and progressive sequencing.
 *
 * Extracted from core/ImpactResolver.ts in the Wave 6 monolith split — the
 * composition responsibility. Dependency direction is strictly one-way:
 * this module consumes resolveImpacts (for sequenceImpacts' progressive
 * resolution); the resolver never imports composition. mergeImpacts itself
 * is pure structure-on-structure composition with no world resolution.
 *
 * Semantics pinned by tests/unit/engine/core/impactMergeSemantics.test.ts.
 * Batch composition is DEEP UNION (§3 defect-class extinction wave):
 * - Entity updates and segment-channel plain-object values deep-merge, so
 *   two impacts writing disjoint subfields of the same nested object in one
 *   batch compose instead of the second wholesale-discarding the first.
 * - Arrays, Maps, and class instances wholesale-replace (never concatenate
 *   or recurse) — arrays are the residual unmergeable collision class,
 *   detected by the array-collision warning.
 * - Same-leaf scalar conflicts remain last-write-wins. Correct progressive
 *   sequencing produces superset-shaped successive snapshots where union is
 *   identical to latest, so sequencing is unaffected; frozen-base complete
 *   snapshots of the same leaf are information-theoretically ambiguous and
 *   inherently last-wins — sequenceImpacts remains the answer there.
 * - Apply-time resolution deep-merges entity patches into base entities
 *   (impactFieldApplication) so minimal nested patches compose end-to-end.
 *   Segment-channel application stays per-key replacement, preserving the
 *   deletion-by-omission idioms (boutTactics filtered rebuilds, npcBidPolicies
 *   key-dropping, {} posture resets).
 *
 * THE FOUR PROGRESSIVE-COMPOSITION PATTERNS — when a batch loop's writes
 * depend on its own earlier writes, pick exactly one:
 * 1. `sequenceImpacts(world, producers)` — each producer receives the
 *    progressively-resolved world. The strongest tool: correct even for
 *    same-leaf dependent computation (complete-snapshot writers). Cost:
 *    N intermediate resolutions.
 * 2. `worldWithQueuedFields(world, builder)` — overlays queued worldFields
 *    and segment channels onto a world view for downstream producers.
 *    Does NOT overlay queued entity/collection writes.
 * 3. Builder queued reads (`builder.effectiveHeya`, `queuedRikishi`,
 *    `isQueuedForDeletion`, `queuedDeletions`) — point reads of what this
 *    builder already staged. The cheap correct answer for batch loops
 *    composing incremental writes (governanceReview, heirLoans, chains).
 * 4. Manual overlay (`mergeAbsorb`/`absorbSegmentChannels` in npc_ai) —
 *    mutable world mutation for hot loops; the legacy escape hatch, prefer
 *    pattern 3 for new code.
 * Frozen-base complete-snapshot collisions on the SAME leaf remain
 * information-theoretically ambiguous in every merge policy — use pattern 1.
 */

import { resolveImpacts } from "./ImpactResolver";
import { ENTITY_UPDATE_CONFIGS } from "@/engine/core/impactFieldApplication";
import type { WorldState } from "@/engine/types/world";
import type { StateImpact } from "@/engine/core/StateImpact";
import { mergeHeyaCulturePatch } from "@/engine/core/ImpactBuilder";
import { getNextTimestamp } from "@/engine/core/StateImpact";
import { deepMerge } from "@/engine/utils/objectMerge";
import { error, warn } from "@/engine/utils/Logger";

/**
 * Array-collision detection — the residual lossy class. Batch composition
 * deep-merges plain objects, so disjoint nested writes no longer lose
 * anything; arrays are the remaining unmergeable shape: two writers pushing
 * different arrays to the same entity key in one batch lose the first write
 * wholesale. Replacement is sometimes intentional, so this warns rather
 * than throws — naming the entity, field, and key so the lossy write is
 * discoverable. Silence cases: identical content loses nothing, and
 * prefix-shaped arrays (the winner extends the loser element-for-element —
 * the correct progressive-snapshot pattern) compose by construction.
 */
export function reportConflictingArrayWrites(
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
    if (va === vb) continue;
    if (!Array.isArray(va) || !Array.isArray(vb)) continue;
    const isPrefixExtension =
      vb.length >= va.length && va.every((item, i) => item === vb[i]);
    if (isPrefixExtension) continue;
    warn(
      `lossy array write in merged impacts: ${field} "${id}" key "${key}" — ` +
        `earlier array (${va.length} items) is wholesale-replaced by a non-prefix array (${vb.length} items); ` +
        `read queued state or sequence the writers`,
      "ImpactResolver"
    );
  }
}

/**
 * Fold one segment-channel patch into the merged channel object, key by key.
 * Plain-object values deep-merge so two impacts writing disjoint rows of the
 * same table compose; scalars/arrays/Maps still replace per deepMerge's
 * documented non-plain semantics.
 */
function foldSegmentChannel<T extends Record<string, unknown>>(
  mergedValues: T | undefined,
  incoming: T
): T {
  const out: Record<string, unknown> = { ...(mergedValues ?? {}) };
  for (const key of Object.keys(incoming)) {
    const existing = out[key];
    const value = incoming[key];
    out[key] =
      typeof existing === "object" && existing !== null &&
      typeof value === "object" && value !== null
        ? deepMerge(existing as Record<string, unknown>, value as Record<string, unknown>)
        : value;
  }
  return out as T;
}

/**
 * Fold segment-channel writes into the merged impact — key-level so disjoint
 * producers compose, deep-union within shared object-valued keys. Extracted
 * module-level so mergeImpacts stays inside the function-length budget as
 * channels accrete.
 */
function mergeSegmentChannels(merged: StateImpact, impact: StateImpact): void {
  if (impact.recruitmentUpdates) {
    merged.recruitmentUpdates = foldSegmentChannel(
      merged.recruitmentUpdates,
      impact.recruitmentUpdates
    );
  }
  if (impact.economyUpdates) {
    merged.economyUpdates = foldSegmentChannel(merged.economyUpdates, impact.economyUpdates);
  }
  if (impact.historyUpdates) {
    merged.historyUpdates = foldSegmentChannel(merged.historyUpdates, impact.historyUpdates);
  }
  if (impact.trainingUpdates) {
    merged.trainingUpdates = foldSegmentChannel(merged.trainingUpdates, impact.trainingUpdates);
  }
  if (impact.competitionUpdates) {
    merged.competitionUpdates = foldSegmentChannel(
      merged.competitionUpdates,
      impact.competitionUpdates
    );
  }
  if (impact.decisionsUpdates) {
    merged.decisionsUpdates = foldSegmentChannel(merged.decisionsUpdates, impact.decisionsUpdates);
  }
  if (impact.narrativeUpdates) {
    merged.narrativeUpdates = foldSegmentChannel(merged.narrativeUpdates, impact.narrativeUpdates);
  }
}

/**
 * Fold one impact's entity updates into the merged impact. Deep union per
 * entity: disjoint nested subfields compose; the array-collision warning
 * covers the residual lossy class. Extracted module-level for the
 * function-length ratchet.
 */
function foldEntityUpdates(merged: StateImpact, impact: StateImpact): void {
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
      if (existing) {
        reportConflictingArrayWrites(field, id, existing, update);
        targetMap.set(
          id,
          deepMerge(existing as Record<string, unknown>, update as Record<string, unknown>)
        );
      } else {
        targetMap.set(id, update);
      }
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
    // Merge entity updates (deep union — disjoint nested subfields compose)
    if (impact.entities) {
      foldEntityUpdates(merged, impact);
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
      merged.runtimeUpdates = foldSegmentChannel(merged.runtimeUpdates, impact.runtimeUpdates);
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
