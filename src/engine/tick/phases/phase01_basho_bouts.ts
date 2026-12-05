/**
 * phase01_basho_bouts.ts
 * =======================
 * Pipeline Phase 1 (Daily during active_basho) — Bout resolution.
 *
 * Simulates all unplayed bouts for the current basho day in batch.
 * This replaces the bashoSlice mutable bout-simulation path with a
 * pipeline-integrated phase that runs inside advanceOneDay.
 *
 * Key properties:
 *   - Only runs during `active_basho` cycle phase.
 *   - Resolves all unplayed matches for `currentBasho.day` in one pass.
 *   - Does NOT re-simulate bouts that already have results.
 *   - Advances the basho day after all bouts are resolved.
 */

import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { StateImpact } from "@/engine/core/StateImpact";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { simulateBoutsForDay, advanceBashoDay } from "@/engine/core/world";
import {
  generateNakabiSummary,
  logNakabiCheckpoint,
  isNakabiDay,
} from "@/engine/basho/NakabiService";
import { applyImpact, resolveImpacts } from "@/engine/core/ImpactResolver";
import { mergeImpacts } from "@/engine/core/impactMerge";
import { applyOyakataIntervention } from "@/engine/npc/OyakataIntervention";
import { announceConditionalSansho } from "@/engine/basho/conditionalSansho";

/**
 * simulateBoutForToday / advanceBashoDay resolve their sub-impacts into
 * currentWorld, but this phase only returns a delta impact — any world field
 * they touched must be re-exported or it is silently dropped. Previously
 * events survived via input-world mutation (removed by the V5-B11
 * immutability fix); mediaState/rivalriesState/etc. were already being lost.
 */
const PASSTHROUGH_FIELDS = [
  "transientContext",
  // Written by resolveBout / applyBoutResult into currentWorld; would be
  // dropped without re-export (kimarite era stats, official pool updates).
  // activeRikishiIds: ensureDaySchedule (inside advanceBashoDay) adds
  // minted maezumo/callup entrants via collections — the rikishi map entry
  // re-exports through reexportEntityDiffs, but the index Set is a world
  // field and drops without this passthrough (map-present, index-absent
  // integrity violation).
  "activeRikishiIds",
  "shimpanPool",
  "gyojiPool",
  // boutResultApplier appends kinboshi/award entries via arrayAppends — a
  // new awardLog array on currentWorld that must be re-exported.
  // resolveMorningOfDay (inside advanceBashoDay) surfaces kyujo_decisions
  // + pendingCrisis for injured player entrants on the next day's card —
  // without re-export they'd be silently dropped from the phase delta.
  // Autonomous decision resolution (morning-of under _autonomousSim) writes
  // suppression ids + request queues; dropping resolvedDecisionIds caused a
  // duplicate DECISION_AUTO_RESOLVED per day (V20-E19).
] as const;

/**
 * Re-export segment writes that advanceBashoDay's working copy accumulated —
 * reference-diffed against the pre-phase world so unchanged sibling keys are
 * never touched. Each segment uses its granular channel.
 *
 * Competition: boutTactics entries are consumed and the day-1-scoped
 * matchmaking favor expires inside advanceBashoDay's working copy; without
 * re-export both writes vanish on the tick path (V22-47).
 * Decisions: morning-of decision resolution and kyujo crisis surfacing write
 * decision queues inside the working copy.
 * Economy: officiating (hansoku/yaocho → reportScandal) appends rulings to
 * governanceLog — previously dropped silently along with the heya
 * scandalScore writes.
 */
function reexportSegmentPassthroughs(
  builder: ReturnType<typeof createImpactBuilder>,
  currentWorld: WorldState,
  world: WorldState
): void {
  // Events — logEngineEvent mutates the live log in place, but resolveImpacts
  // inside advanceBashoDay can produce a fresh events object on the working
  // copy; reference-diff re-export covers exactly that case (the in-place
  // mutation path reaches the output through the resolver's detach logic).
  if (currentWorld.narrative?.events !== world.narrative?.events) {
    builder.updateNarrative({ events: currentWorld.narrative?.events });
  }
  for (const field of ["activeChains", "chainCooldowns", "rivalriesState"] as const) {
    if (currentWorld.narrative?.[field] !== world.narrative?.[field]) {
      builder.updateNarrative({ [field]: currentWorld.narrative?.[field] });
    }
  }

  for (const field of ["boutTactics", "matchmakingOverride"] as const) {
    if (currentWorld.competition[field] !== world.competition[field]) {
      builder.updateCompetition({ [field]: currentWorld.competition[field] });
    }
  }

  for (const field of [
    "pendingDecisions",
    "pendingCrisis",
    "resolvedDecisionIds",
    "pendingRikishiRequests",
    "pendingDegeikoInvites",
  ] as const) {
    if (currentWorld.decisions?.[field] !== world.decisions?.[field]) {
      builder.updateDecisions({ [field]: currentWorld.decisions?.[field] });
    }
  }

  // Training — bout resolution and NPC tactical selection can update basho
  // NPC posture while advancing the day.
  if (currentWorld.training?.bashoNpcPosture !== world.training?.bashoNpcPosture) {
    builder.updateTraining({ bashoNpcPosture: currentWorld.training?.bashoNpcPosture });
  }

  // History — bout-side kimarite counters and award entries use the granular
  // channel so sibling records/index state survives.
  for (const field of ["globalKimariteStats", "allTimeKimariteStats", "awardLog"] as const) {
    if (currentWorld.history[field] !== world.history[field]) {
      builder.updateHistory({ [field]: currentWorld.history[field] });
    }
  }

  if (currentWorld.recruitment.playerKnowledge !== world.recruitment.playerKnowledge) {
    builder.updateRecruitment({ playerKnowledge: currentWorld.recruitment.playerKnowledge });
  }

  for (const field of ["mediaState", "governanceLog"] as const) {
    if (currentWorld.economy[field] !== world.economy[field]) {
      builder.updateEconomy({ [field]: currentWorld.economy[field] });
    }
  }
}

export function phase01_basho_bouts(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase01_basho_bouts");

  if (world.cyclePhase !== "active_basho") return builder.build();
  const basho = world.competition.basho;
  if (!basho) return builder.build();

  let currentWorld = world;

  // Sanshō committee's morning-of-senshuraku session — provisional table on
  // days 1–14 plus "needs a win today" conditionals (WS-12 residual). Runs
  // before the day's bouts resolve; the binding award still lands in
  // distributePrizes on the completed results.
  if (basho.day === 15) {
    // W AA — resolve (not merge) so the SANSHO_CONDITIONAL events land in
    // currentWorld.narrative.events BEFORE today's bouts simulate: the stakes beats
    // read them there mid-day. The "events" passthrough below re-exports
    // currentWorld.narrative.events into the delta — merging instead would log the
    // events twice (once in the delta's events array, once via passthrough).
    currentWorld = resolveImpacts(currentWorld, [announceConditionalSansho(currentWorld, basho)]);
  }

  // Simulate all unplayed bouts for the current day in a single pass.
  // simulateBoutsForDay owns one mutable copy of the matches array and writes
  // each bout result by index — the old per-bout loop re-scanned and re-mapped
  // the full matches array on every call (O(matches²) per day, ~2.7M element
  // ops). Player tactics are read from world.competition.boutTactics per bout (V5-B09).
  currentWorld = simulateBoutsForDay(currentWorld).world;

  // Oyakata intervention: NPC oyakata may intervene with slumping rikishi
  // Check after all bouts are resolved for the day, before advancing the day
  if (basho.day >= 5 && basho.day <= 13) {
    for (const rId of currentWorld.activeRikishiIds) {
      const r = currentWorld.rikishi.get(rId);
      if (!r) continue;
      // Skip player's heya — only NPC oyakata auto-apply interventions
      if (r.heyaId === currentWorld.playerHeyaId) continue;
      if (r.interventionUsedThisBasho) continue;
      if ((r.currentLossStreak ?? 0) < 2) continue;
      if (r.injured || r.isRetired || r.isKyujo) continue;

      const { success, impact: intImpact } = applyOyakataIntervention(currentWorld, rId);
      if (success) {
        builder.merge(intImpact);
        // Resolve the intervention into the running world WITHOUT logging its
        // events a second time (they still flow through the merged impact):
        // later interventions must see interventionUsedThisBasho, and the
        // final entity diff below must not re-export the pre-intervention
        // rikishi over the merged update.
        currentWorld = applyImpact(currentWorld, intImpact);
      }
    }
  }

  // Advance the basho day after all bouts for today are resolved
  currentWorld = advanceBashoDay(currentWorld);

  // Nakabi checkpoint — log a mid-basho summary on day 8
  let nakabiImpact: StateImpact | null = null;
  if (currentWorld.competition.basho && isNakabiDay(currentWorld.competition.basho.day)) {
    const bashoRikishi: Rikishi[] = [];
    if (currentWorld.activeRikishiIds) {
      for (const id of currentWorld.activeRikishiIds) {
        const r = currentWorld.rikishi.get(id);
        if (r !== undefined) bashoRikishi.push(r);
      }
    }
    const summary = generateNakabiSummary(
      currentWorld,
      currentWorld.competition.basho.bashoName ?? "basho",
      bashoRikishi
    );
    nakabiImpact = logNakabiCheckpoint(currentWorld, summary);
  }

  // Emit the final currentBasho as a world field update
  if (currentWorld.competition.basho) {
    builder.updateCompetition({ basho: currentWorld.competition.basho });
  }

  for (const field of PASSTHROUGH_FIELDS) {
    if (currentWorld[field] !== world[field]) {
      builder.updateWorldField(field, currentWorld[field]);
    }
  }

  reexportSegmentPassthroughs(builder, currentWorld, world);

  reexportEntityDiffs(builder, world, currentWorld);

  // Oyakata entity updates resolve into currentWorld.oyakata too (NPC
  // opponent learning from resolved bouts). oyakata is a Map, not a
  // worldField, so re-export changed entries by reference diff like rikishi.
  if (currentWorld.oyakata !== world.oyakata) {
    for (const [id, oya] of currentWorld.oyakata) {
      if (world.oyakata.get(id) !== oya) {
        builder.updateOyakata(id, oya);
      }
    }
  }

  if (nakabiImpact) {
    return mergeImpacts([builder.build(), nakabiImpact]);
  }

  return builder.build();
}

/**
 * Re-export heya/staff entity writes that resolved into `currentWorld` during
 * bout simulation (e.g. `scandalScore` from reportScandal). These are Maps, not
 * worldFields — diff by reference like the rikishi/oyakata re-exports above.
 */
function reexportEntityDiffs(
  builder: ReturnType<typeof createImpactBuilder>,
  world: WorldState,
  currentWorld: WorldState
): void {
  // Rikishi: every resolveBout/applyBoutResult/resolveMorningOfDay write
  // resolves into currentWorld.rikishi — diff the whole map by reference.
  // (Subsumes the old matchRikishiIds block, which missed morning-of-day
  // kyujo writes on next-day matches that have no result yet.)
  if (currentWorld.rikishi !== world.rikishi) {
    for (const [id, r] of currentWorld.rikishi) {
      if (world.rikishi.get(id) !== r) {
        builder.updateRikishi(id, r);
      }
    }
  }
  if (currentWorld.heyas !== world.heyas) {
    for (const [id, heya] of currentWorld.heyas) {
      if (world.heyas.get(id) !== heya) {
        builder.updateHeya(id, heya);
      }
    }
  }
  if (currentWorld.staff !== world.staff) {
    for (const [id, s] of currentWorld.staff) {
      if (world.staff.get(id) !== s) {
        builder.updateStaff(id, s);
      }
    }
  }
  // trainingState is a Map-valued collection — a world-field write can't
  // carry it, so it re-exports as an entity diff like the others (V20-E19).
  const curTs = currentWorld.training?.heyaStates;
  const baseTs = world.training?.heyaStates;
  if (curTs && curTs !== baseTs) {
    for (const [id, ts] of curTs) {
      if (baseTs?.get(id) !== ts) {
        builder.updateTrainingState(id, ts);
      }
    }
  }
}
