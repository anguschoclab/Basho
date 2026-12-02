/**
 * phase00_preflight.ts
 * ====================
 * Pipeline Phase 0 — Calendar advancement and Phase Transitions.
 */

import type { WorldState, CyclePhase } from "@/engine/types/world";
import { createImpactBuilder, ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { StateImpact } from "@/engine/core/StateImpact";
import { info } from "@/engine/utils/Logger";
import { assertNever } from "@/engine/utils/types";
import { initializeBasho } from "@/engine/generation/WorldFactory";
import { ensureRollingTorikumi } from "@/engine/calendar/schedule";
import { pendingTsukedashiDebutants } from "@/engine/basho/maezumoPrelims";
import { resetBashoMediaTracking } from "@/engine/media/MediaService";
import { publishBanzukeUpdate } from "@/engine/banzuke/BanzukePublisher";
import { daysInMonth, getInterimWeeks, getNextBasho } from "@/engine/calendar/calendar";
import { emptyDeltas, defaultActiveModifiers } from "@/engine/tick/pipelineRunner";
import {
  MAX_MONTH,
  INTERIM_WARNING_THRESHOLD,
} from "@/constants/engine/calendarExtended";
import { WEEKLY_TICK_THRESHOLD } from "@/constants/engine/npcStrategy";
import {
  evaluatePendingDecisions,
  applyExpiredQueueDefaults,
  autonomouslyResolveDecisions,
} from "@/engine/npc/decision/LoopDecisionEngine";

export function phase00_preflight(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase00_preflight");

  // 1. Shallow clone for base properties
  const dayIndexGlobal = (world.dayIndexGlobal ?? 0) + 1;
  const _interimDaysRemaining =
    world._interimDaysRemaining != null
      ? world._interimDaysRemaining - 1
      : world._interimDaysRemaining;
  const _postBashoDays =
    world._postBashoDays != null ? world._postBashoDays - 1 : world._postBashoDays;

  // 2. Advance calendar (day) - Purely
  const { calendar, monthBoundary, yearBoundary } = advanceCalendarDay(world);
  const currentWeek = calendar.currentWeek;

  // Use ImpactBuilder for world field updates
  builder.updateWorldField("dayIndexGlobal", dayIndexGlobal);
  builder.updateWorldField("_interimDaysRemaining", _interimDaysRemaining);
  builder.updateWorldField("_postBashoDays", _postBashoDays);
  builder.updateWorldField("calendar", calendar);
  builder.updateWorldField("week", currentWeek);

  // Store boundaries and fresh working context in transient context for the pipeline
  // Accumulate pending boundaries from previous tick (for deferred boundary execution)
  const prevPendingMonth = world.transientContext?.pendingMonthBoundary ?? false;
  const prevPendingYear = world.transientContext?.pendingYearBoundary ?? false;
  builder.updateWorldField("transientContext", {
    ...world.transientContext,
    boundaries: { monthBoundary, yearBoundary },
    pendingMonthBoundary: prevPendingMonth || monthBoundary,
    pendingYearBoundary: prevPendingYear || yearBoundary,
    deltas: emptyDeltas(),
    activeModifiers: defaultActiveModifiers(),
  });

  // 4. Check Phase Transitions
  const transition = checkPhaseTransition(world, builder);
  if (transition) {
    // Transition logs are handled inside checkPhaseTransition for now to keep it consolidated
  }

  // 5/6. Loop decisions: auto-resolve in autonomous runs, otherwise surface for the player.
  if (world._autonomousSim) {
    builder.merge(autonomouslyResolveDecisions(world, world._autonomousPolicy ?? "balanced"));
  } else {
    const decisionsImpact = evaluatePendingDecisions(world);
    builder.merge(decisionsImpact);
    // applyExpiredQueueDefaults rewrites the whole pendingDecisions array —
    // running it on the pre-detection world would drop decisions enqueued a
    // moment ago while pendingCrisis keeps their id (unresolvable crisis →
    // every tick swallowed; observed e2e: bashoDay 9 frozen 10+ days).
    // Resolve the detection impact into a view first so expiry sees them.
    const worldForExpiry = resolveImpacts(world, [decisionsImpact]);
    builder.merge(applyExpiredQueueDefaults(worldForExpiry));
  }

  // Note: clearQueryCaches() moved to weekly gate in tickDaily.ts (B1.2 optimization).
  // Daily clearing was wasteful — caches are only hot during weekly phases.

  return builder.build();
}

function advanceCalendarDay(world: WorldState): {
  calendar: { currentWeek: number; month: number; currentDay: number };
  monthBoundary: boolean;
  yearBoundary: boolean;
} {
  const cal = {
    currentWeek: world.calendar?.currentWeek ?? 1,
    month: world.calendar?.month ?? 1,
    currentDay: world.calendar?.currentDay ?? 1,
  };

  let monthBoundary = false;
  let yearBoundary = false;

  // The weekly gate fires when the tick counter reaches WEEKLY_TICK_THRESHOLD;
  // the counter resets after the pipeline (tickDaily), so preflight still sees
  // the previous day's value. A new week starts on the gate day — and ONLY on
  // the exact crossing: a blocked gate holds the counter at the threshold
  // (tickDaily keeps it there so the first unblocked tick still runs the
  // weekly pipeline), so >= would re-roll the week every blocked day and
  // mint a fresh -w{week} crisis id per tick (runaway re-fire).
  const daysSinceTick = (world._daysSinceLastWeeklyTick ?? 0) + 1;
  if (daysSinceTick === WEEKLY_TICK_THRESHOLD) {
    cal.currentWeek += 1;
  }

  cal.currentDay = cal.currentDay + 1;
  // Leap-aware: February gains its 29th day in leap years (world.year is
  // correct here — the year increments at the yearly boundary, after the
  // December rollover, and February never straddles a year edge).
  const maxDay = daysInMonth(cal.month, world.year);

  if (cal.currentDay > maxDay) {
    cal.currentDay = 1;
    cal.month += 1;
    monthBoundary = true;
    if (cal.month > MAX_MONTH) {
      cal.month = 1;
      yearBoundary = true;
    }
  }

  return { calendar: cal, monthBoundary, yearBoundary };
}

function checkPhaseTransition(
  world: WorldState,
  builder: ImpactBuilder
): { from: CyclePhase; to: CyclePhase } | undefined {
  // V14-R04: advanceOneDay's suppressPhaseTransition opt pins the world in its
  // current phase for this tick — used by the AutoSim kyushu tail so the
  // deferred yearly boundary can roll without flipping into active_basho.
  if (world._suppressPhaseTransition) return undefined;

  const prev = world.cyclePhase;

  switch (world.cyclePhase) {
    case "pre_basho": {
      if ((world._interimDaysRemaining ?? 0) <= 0) {
        const bashoName = world.currentBashoName || "hatsu";
        const basho = initializeBasho(world, bashoName);

        const nextPhase: CyclePhase = "active_basho";
        builder.updateWorldField("cyclePhase", nextPhase);
        builder.updateWorldField("currentBasho", basho);

        // §3 JSA rolling torikumi — the tick path must post Days 1+2 here
        // exactly like the interactive buildStartBashoImpact does:
        // initializeBasho returns matches:[] and the rolling scheduler's
        // loop starts at currentDay, so once advanceBashoDay bumps to day 2
        // a missed day 1 can never be backfilled — every tick-driven basho
        // silently fought 14 makuuchi bout-days instead of 15 (V22-43).
        builder.merge(ensureRollingTorikumi({ ...world, currentBasho: basho }));

        // Tsukedashi debutants join the new basho's card — the debut gate
        // lifts at basho start; the publish path prints their TD slot.
        for (const r of pendingTsukedashiDebutants(world)) {
          builder.updateRikishi(r.id, { isMaezumo: false });
        }

        if (world.mediaState) {
          const resetMedia = resetBashoMediaTracking(world.mediaState);
          builder.updateWorldField("mediaState", resetMedia);
        }
        // pre_basho → active_basho is the only transition that emits a
        // PHASE_TRANSITION event; the other arms only write governanceLog via
        // logTransition. (Kept as-is — broadening coverage is a V14 note.)
        builder.logEvent(
          "PHASE_TRANSITION",
          "misc",
          { from: prev, to: nextPhase, basho: bashoName },
          { importance: "minor" }
        );

        logTransition(world, prev, nextPhase, `The ${bashoName} basho begins!`);
        return { from: prev, to: nextPhase };
      }
      break;
    }
    case "post_basho": {
      if ((world._postBashoDays ?? 0) <= 0) {
        const nextPhase: CyclePhase = "interim";
        builder.updateWorldField("cyclePhase", nextPhase);
        const current = world.currentBashoName ?? "hatsu";
        const next = getNextBasho(current);
        builder.updateWorldField("_interimDaysRemaining", getInterimWeeks(current, next) * 7 - 7);
        // Publish the next banzuke at the post_basho → interim boundary —
        // the same canonical publish the interactive END_BASHO and AutoSim
        // paths run. The tick-driven drain (holiday, headless advance) is the
        // only way to reach post_basho without a publish already applied;
        // without this, interim began with a stale banzuke and the concluded
        // currentBasho still attached (V18-B03). publishBanzukeUpdate's own
        // interim fields (enterInterim) win over the fallbacks above; when it
        // no-ops (no standings) the fallbacks keep the transition working.
        builder.merge(publishBanzukeUpdate(world));
        logTransition(world, prev, nextPhase, "The inter-basho period begins.");
        return { from: prev, to: nextPhase };
      }
      break;
    }
    case "interim": {
      if ((world._interimDaysRemaining ?? 0) <= INTERIM_WARNING_THRESHOLD) {
        const nextPhase: CyclePhase = "banzuke_reveal";
        builder.updateWorldField("cyclePhase", nextPhase);
        logTransition(world, prev, nextPhase, "The official banzuke has been published.");
        return { from: prev, to: nextPhase };
      }
      break;
    }
    case "banzuke_reveal": {
      if ((world._interimDaysRemaining ?? 0) <= 7) {
        const nextPhase: CyclePhase = "pre_basho";
        builder.updateWorldField("cyclePhase", nextPhase);
        logTransition(world, prev, nextPhase, "Final preparations for the upcoming basho begin.");
        return { from: prev, to: nextPhase };
      }
      break;
    }
    case "active_basho": {
      // Logic for active_basho transition if any, usually handled outside or no-op here
      break;
    }
    default:
      assertNever(world.cyclePhase);
  }
  return undefined;
}

function logTransition(world: WorldState, from: CyclePhase, to: CyclePhase, summary: string) {
  info(`Phase transition: ${from} → ${to} — ${summary}`, "Pipeline", {
    dayIndexGlobal: world.dayIndexGlobal,
    year: world.year,
    month: world.calendar?.month,
  });
}
