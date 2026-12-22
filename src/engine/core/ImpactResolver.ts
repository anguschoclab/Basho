import type { WorldState } from "@/engine/types/world";
import type { NarrativeContext } from "@/engine/types/events";
import type { StateImpact } from "@/engine/core/StateImpact";
import { logEngineEvent } from "@/engine/events/events";
import { presentEvent, defaultImportanceFor } from "@/engine/events/eventPresentation";
import { enrichEventContext } from "@/engine/events/domains/context";
import { error } from "@/engine/utils/Logger";
import {
  applyEntityUpdates,
  applyArrayAppends,
  mergeRecordWithRemovals,
} from "@/engine/core/impactFieldApplication";
import {
  collectRemovedIds,
  sweepMyosekiRefsToRemovedOwners,
  applyCollections,
  applyDeletedEntities,
} from "@/engine/core/impactRemovals";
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
  // Entity collections are no longer writable through worldFields at all
  // (WritableWorldFields narrowing — §3 extinction), so roster-query impact
  // detection is entirely covered by the entity/deleted channels above.
  return false;
}

/**
 * ID-list fields enforced unique on entities when they are created or
 * patched. Central list for both the update merge path and collection adds.
 */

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
        knowledge: patch.knowledge
          ? mergeRecordWithRemovals(existing.knowledge, patch.knowledge)
          : existing.knowledge,
        activeEffects: patch.activeEffects
          ? mergeRecordWithRemovals(existing.activeEffects, patch.activeEffects)
          : existing.activeEffects,
        receipts: patch.receipts
          ? mergeRecordWithRemovals(existing.receipts, patch.receipts)
          : existing.receipts,
        payments: patch.payments
          ? mergeRecordWithRemovals(existing.payments, patch.payments)
          : existing.payments,
        readings: patch.readings
          ? mergeRecordWithRemovals(existing.readings, patch.readings)
          : existing.readings,
        scheduledActions: patch.scheduledActions
          ? mergeRecordWithRemovals(existing.scheduledActions, patch.scheduledActions)
          : existing.scheduledActions,
        cooldowns: patch.cooldowns
          ? mergeRecordWithRemovals(existing.cooldowns, patch.cooldowns)
          : existing.cooldowns,
        interactionFamiliarity: patch.interactionFamiliarity
          ? mergeRecordWithRemovals(existing.interactionFamiliarity, patch.interactionFamiliarity)
          : existing.interactionFamiliarity,
      };
    }
    result = {
      ...result,
      narrative: {
        ...result.narrative,
        culture: { version: 1 as const, ...(result.narrative.culture ?? {}), heyas },
      },
    };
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
      narrative: {
        ...(result.narrative ?? {}),
        ...impact.narrativeUpdates,
      } as import("@/engine/types/world").NarrativeState,
    };
  }

  // Apply array appends
  result = applyArrayAppends(result, impact.arrayAppends);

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
 * Measurement-only observer hook for write-volume attribution (D6 step 3).
 * When set, invoked synchronously once per impact with the exact pre-resolution
 * state, immediately before `_applyImpact` runs. Cost when unset is one null
 * check per impact. Observers must be pure inspection — never mutate the
 * impact or the pre-state, and never trigger nested resolution. Set only by
 * measurement harnesses (scripts/measure/probe-write-volume.ts); a throwing
 * observer fails the tick loudly by design, since it only ever runs in
 * measurement processes.
 */
export type ImpactObserver = (preState: WorldState, impact: StateImpact) => void;
let impactObserver: ImpactObserver | null = null;

/** Install (or clear, with null) the measurement-only impact observer. */
export function setImpactObserver(observer: ImpactObserver | null): void {
  impactObserver = observer;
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
      if (impactObserver) impactObserver(result, impact);
      result = _applyImpact(result, impact);
      result = reconcileOyakataLineage(prev, result, impact);
      if (impactAffectsRosterQueries(impact)) clearQueryCaches();
      collectRemovedIds(impact, removedPersonIds);

      // Log events (side effect isolated to coordinator)
      if (impact.events && impact.events.length > 0) {
        // logEngineEvent mutates world.narrative.events in place. The shallow copy above
        // shares that object with the caller's input, so detach it first or the
        // event log/dedupe writes would leak into the pre-resolution world.
        if (
          result.narrative?.events !== undefined &&
          result.narrative.events === world.narrative?.events
        ) {
          // dedupe keys are versioned with @dayIndex — keys from prior days
          // are unreachable dead weight, so don't pay to copy them.
          const dedupe =
            result.narrative.events.dedupeDay === result.dayIndexGlobal
              ? { ...result.narrative.events.dedupe }
              : {};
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
            description?: string;
          };
          // Presentation fallback chain: producer-supplied text wins, then
          // producer description, then the central type+status-aware
          // presentation policy, then the entity-aware generic — never the
          // bare humanized type when the policy or entities can speak.
          // Envelope ids (eventDef.rikishiId/heyaId) are merged into the
          // context — many producers set them on the envelope, not in data.
          const policyContext = {
            ...data,
            rikishiId: (data.rikishiId as string | undefined) ?? eventDef.rikishiId,
            heyaId: (data.heyaId as string | undefined) ?? eventDef.heyaId,
          } as NarrativeContext;
          const presented = presentEvent(result, eventDef.type, policyContext);
          const title =
            data.title || presented?.title || humanizeEventType(eventDef.type);
          // The generic fallback resolves envelope ids to entity names before
          // rendering — "Record Broken: Wakamatsu." rather than the bare
          // type-only sentence the pre-policy resolver emitted.
          const enriched = enrichEventContext(result, policyContext);
          const summary =
            data.summary ||
            data.description ||
            presented?.summary ||
            summarizeEventData(eventDef.type, enriched);
          logEngineEvent(result, {
            type: eventDef.type,
            category: eventDef.category,
            heyaId: eventDef.heyaId,
            rikishiId: eventDef.rikishiId,
            data: eventDef.data,
            importance: eventDef.importance || defaultImportanceFor(result, eventDef.type, policyContext),
            causalEventId: eventDef.causalEventId,
            title,
            summary,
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
