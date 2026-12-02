/**
 * dailyTick.ts
 * ============
 * Canon Daily Tick Orchestrator
 *
 * Orchestrates the daily tick sequence using the Strict Pipeline Architecture.
 * This file sets up transient context boundaries and delegates execution
 * to either the `bashoPipeline` or `offSeasonPipeline` based on the
 * current calendar state, rather than handling a monolithic execution sequence.
 *
 * Phase transitions are checked at the start of each day tick.
 * Daily micro-phases (e.g., small economic changes, welfare drops) run daily,
 * while heavy processing (training, governance, NPC AI) is batched into weekly
 * or monthly boundary runs.
 * ============
 */

import type { WorldState, CyclePhase } from "@/engine/types/world";
import {
  WEEKLY_TICK_THRESHOLD,
  MAX_DAYS_ADVANCE,
  POST_BASHO_DAYS,
} from "@/constants/engine/npcStrategy";
import { daysInMonth } from "@/engine/calendar/calendar";
import {
  MAX_MONTH,
  INTERIM_WARNING_THRESHOLD,
} from "@/constants/engine/calendarExtended";
import { DEFAULT_START_YEAR, INTERIM_DAYS, BASHO_FINAL_DAY } from "@/constants/engine/calendar";
import { warn } from "@/engine/utils/Logger";
import { shouldBlockTick, shouldHaltAdvance } from "@/engine/npc/decision/shouldHaltAdvance";
import { clearQueryCaches } from "@/engine/core/queries";

// ====
// TYPES
// ====

/** Defines the structure for daily tick report. */
export interface DailyTickReport {
  dayIndexGlobal: number;
  phase: CyclePhase;
  bashoDay?: number;
  phaseTransition?: { from: CyclePhase; to: CyclePhase };
  subsystemsRun: string[];
  monthBoundary?: boolean;
  yearBoundary?: boolean;
  [key: string]: unknown;
}

/**
 * P3.2: Unified advance options shared by all advance entry points.\n * All advance functions delegate to `advanceOneDay(world, opts)` or
 * `advanceDays(world, days, opts)`.
 */
export interface AdvanceOptions {
  /** Skip daily micro-phases (economy, welfare, sponsors, drama) for performance. */
  skipDailyMicroPhases?: boolean;
  /** If true, sets `_autonomousSim` before advancing (suppresses interactive halts). */
  autonomous?: boolean;
  /** If true, checks `shouldHaltAdvance` after each tick and stops if true. */
  haltOnPendingDecision?: boolean;
  /** If true, `checkPhaseTransition` cannot fire during this day's tick —
   *  the world advances calendar/weekly phases but never changes cyclePhase.
   *  Used by the AutoSim kyushu-tail so the deferred yearly boundary can't
   *  land inside the upcoming basho's active window (V14-R04). */
  suppressPhaseTransition?: boolean;
  /** Chunk size for progress reporting (used by multi-day advance). */
  chunkSize?: number;
  /** Optional progress callback invoked after each day. */
  onProgress?: (daysAdvanced: number, world: WorldState) => void;
}

// Migration complete: daily micro-logic moved to phases/phase01_daily_*.ts

// ====
// MAIN PIPELINE: AdvanceOneDay()
// ====

import { runPipeline } from "@/engine/tick/pipelineRunner";
import * as phases from "@/engine/tick/phases/index";
import { bashoPipeline } from "@/engine/tick/pipelines/bashoPipeline";
import { offSeasonPipeline } from "@/engine/tick/pipelines/offSeasonPipeline";

/**
 * AdvanceOneDay — the authoritative daily tick per Constitution A3.1.
 * Fully migrated to the Strict Pipeline Architecture.
 *
 * Execution flow:
 *   1. Preflight check: advances calendar, sets up transientContext boundaries.
 *   2. Daily Micro-Phases: conditionally runs economy, welfare, sponsors, and drama.
 *   3. Basho Bouts: if in `active_basho`, injects `phase01_basho_bouts` to run combat resolution.
 *   4. Weekly Gate: if 7 days passed, pushes `bashoPipeline` or `offSeasonPipeline`.
 *      Also consumes deferred boundaries to inject monthly (`phase05_monthly_boundary`, `phase01_monthly_market`)
 *      and yearly boundary phases.
 *
 * @param {WorldState} world - The current world state.
 * @param {Object} [opts] - Options to modify tick behavior.
 * @param {boolean} [opts.skipDailyMicroPhases] - Fast-forwards by skipping daily micro effects.
 * @returns {WorldState} The updated world state after one day tick.
 *
 * @example
 * ```ts
 * const nextWorld = advanceOneDay(world);
 * console.log(nextWorld.dayIndexGlobal);
 * ```
 */
export function advanceOneDay(world: WorldState, opts?: AdvanceOptions): WorldState {
  // Ironman end state: the career is over — the world freezes in place so
  // the player can review it. The day is not consumed.
  if (world.gameOver) return world;

  // P3.2: Apply autonomous flag if specified
  if (opts?.autonomous && !world._autonomousSim) {
    world = { ...world, _autonomousSim: true };
  }

  // V7-B14: Tournament end is a hard lifecycle boundary — basho termination
  // happens through the interactive "End Basho" action, not the pipeline.
  // Return the world unchanged so a tick past senshuraku consumes no day.
  // (This runs before preflight, unlike the pending-decision halt below,
  // because no promotion step is needed and the day must not be consumed.)
  if (
    !world._autonomousSim &&
    world.cyclePhase === "active_basho" &&
    (world.currentBasho?.day ?? 0) > BASHO_FINAL_DAY
  ) {
    return world;
  }

  // Transient suppression flag — lives only for this tick's pipeline and is
  // stripped from every returned world below.
  if (opts?.suppressPhaseTransition && !world._suppressPhaseTransition) {
    world = { ...world, _suppressPhaseTransition: true };
  }

  // 1. Run Preflight to advance calendar and determine boundaries
  let nextWorld = runPipeline(world, [phases.phase00_preflight]);

  // Halt pipeline if a blocking crisis or required decision was set during preflight.
  // Skip in autonomous runs (AutoSim, holiday) — there is no interactive player to
  // resolve it, so halting would freeze the whole world indefinitely.
  // The calendar day was still consumed by preflight, so advance the weekly
  // counter too — otherwise a run of halted days starves the weekly tick
  // forever while days elapse.
  if (!nextWorld._autonomousSim && shouldBlockTick(nextWorld)) {
    return haltBlockedTick(nextWorld);
  }

  const boundaries = nextWorld.transientContext?.boundaries || {
    monthBoundary: false,
    yearBoundary: false,
  };

  const daysSinceTick = (nextWorld._daysSinceLastWeeklyTick ?? 0) + 1;
  const isWeeklyTick = daysSinceTick >= WEEKLY_TICK_THRESHOLD;

  // 2. Determine which phases to run
  const activePhases: import("@/engine/tick/pipelineRunner").PipelinePhase[] = [];

  if (!opts?.skipDailyMicroPhases) {
    activePhases.push(phases.phase01_daily_micro);
  }

  // P1.2: Bout resolution runs daily during active_basho (not just weekly).
  // This replaces the bashoSlice mutable bout-simulation path.
  // WS3: NPC day-of kyujo + basho posture run FIRST — withdrawals must land
  // before today's bouts resolve (fusensho), and both must run under
  // advanceDaysFast (this block is not behind skipDailyMicroPhases).
  if (nextWorld.cyclePhase === "active_basho") {
    activePhases.push(phases.phase01_basho_npc_tactics);
    activePhases.push(phases.phase01_basho_bouts);
  }

  if (isWeeklyTick) {
    // Clear query caches on weekly boundary (B1.2 — was daily in preflight, now weekly only)
    clearQueryCaches();

    if (nextWorld.cyclePhase === "active_basho") {
      activePhases.push(...bashoPipeline);
    } else {
      activePhases.push(...offSeasonPipeline);
    }

    // Consume deferred boundaries from previous non-weekly days in this cycle
    const {
      world: boundaryWorld,
      effectiveMonthBoundary,
      effectiveYearBoundary,
    } = applyDeferredBoundaries(nextWorld, boundaries);
    nextWorld = boundaryWorld;

    // P3.7: Monthly market runs on month-boundary weekly ticks (not daily micro-phases)
    if (effectiveMonthBoundary) {
      activePhases.push(phases.phase05_monthly_boundary);
      activePhases.push(phases.phase01_monthly_market);
    }
    if (effectiveYearBoundary) {
      // Oyakata aging + heir loans resolve a step early — the succession
      // check reads the phase-input world, so age+1 and the transferred
      // heir's membership must already be in currentWorld when it runs.
      activePhases.push(phases.phase06_oyakata_prep);
      activePhases.push(phases.phase06_yearly_boundary);
    }
  }

  nextWorld = runPipeline(nextWorld, activePhases);

  // Clear deferred boundary flags after boundary phases have executed
  if (isWeeklyTick) {
    nextWorld = {
      ...nextWorld,
      transientContext: {
        ...nextWorld.transientContext,
        pendingMonthBoundary: false,
        pendingYearBoundary: false,
      },
    };
  }

  // 5. Update Weekly Tick Counter purely
  nextWorld = {
    ...nextWorld,
    _daysSinceLastWeeklyTick: isWeeklyTick ? 0 : daysSinceTick,
  };

  // 6. Finalize report in transient context (skip for fast advance)
  if (!opts?.skipDailyMicroPhases) {
    nextWorld = {
      ...nextWorld,
      transientContext: {
        ...nextWorld.transientContext,
        lastReport: buildDailyReport(nextWorld, isWeeklyTick),
      },
    };
  }

  return opts?.suppressPhaseTransition
    ? { ...nextWorld, _suppressPhaseTransition: undefined }
    : nextWorld;
}

/**
 * Build the world returned when a tick is swallowed by a blocking crisis or
 * required decision. The calendar day was already consumed by preflight.
 *
 * A blocked gate day must hold the gate OPEN, not close it: weekly
 * decisions mint on the gate day itself (the week rolls in preflight), so a
 * chronic required crisis (e.g. insolvency) blocks the very tick that mints
 * it. Resetting the counter to 0 would defer the weekly pipeline another 7
 * days — and the next gate day mints a fresh crisis and blocks again —
 * starving every weekly phase (incl. phase06's year roll, which a
 * pendingYearBoundary needs) forever. Holding the counter at the threshold
 * keeps isWeeklyTick true so the first UNBLOCKED tick runs the weekly
 * pipeline, while preflight's === crossing keeps the week from re-rolling
 * each blocked day (the original runaway: week free-ran ~1/day, minting a
 * fresh -w{week} crisis id per tick that resolvedDecisionIds could not
 * suppress — observed e2e: bashoDay frozen at 1 for 20+ days, then
 * world.year frozen at 2026 through the new-year basho).
 */
function haltBlockedTick(nextWorld: WorldState): WorldState {
  const daysSinceTick = (nextWorld._daysSinceLastWeeklyTick ?? 0) + 1;
  return {
    ...nextWorld,
    // A halted tick produced no daily report — drop the one carried in
    // transientContext from the previous tick so consumers don't read a
    // stale report as today's (V18-B01).
    transientContext: nextWorld.transientContext
      ? { ...nextWorld.transientContext, lastReport: undefined }
      : nextWorld.transientContext,
    _daysSinceLastWeeklyTick: Math.min(daysSinceTick, WEEKLY_TICK_THRESHOLD),
    _suppressPhaseTransition: undefined,
  };
}

/**
 * Fold deferred month/year boundary flags from prior non-weekly days into
 * `transientContext.boundaries` so weekly phases can detect them.
 */
function applyDeferredBoundaries(
  nextWorld: WorldState,
  boundaries: { monthBoundary: boolean; yearBoundary: boolean }
): { world: WorldState; effectiveMonthBoundary: boolean; effectiveYearBoundary: boolean } {
  const pendingMonth = nextWorld.transientContext?.pendingMonthBoundary ?? false;
  const pendingYear = nextWorld.transientContext?.pendingYearBoundary ?? false;
  const effectiveMonthBoundary = boundaries.monthBoundary || pendingMonth;
  const effectiveYearBoundary = boundaries.yearBoundary || pendingYear;

  const setBoundary = (w: WorldState, key: "monthBoundary" | "yearBoundary"): WorldState => ({
    ...w,
    transientContext: {
      ...w.transientContext,
      boundaries: {
        ...(w.transientContext?.boundaries ?? { monthBoundary: false, yearBoundary: false }),
        [key]: true,
      },
    },
  });

  if (effectiveMonthBoundary && !boundaries.monthBoundary) {
    nextWorld = setBoundary(nextWorld, "monthBoundary");
  }
  if (effectiveYearBoundary && !boundaries.yearBoundary) {
    nextWorld = setBoundary(nextWorld, "yearBoundary");
  }
  return { world: nextWorld, effectiveMonthBoundary, effectiveYearBoundary };
}

function buildDailyReport(world: WorldState, isWeekly: boolean): DailyTickReport {
  const boundaries = world.transientContext?.boundaries || {
    monthBoundary: false,
    yearBoundary: false,
  };
  return {
    dayIndexGlobal: world.dayIndexGlobal,
    phase: world.cyclePhase,
    subsystemsRun: isWeekly ? ["weekly_pipeline"] : ["daily_micro"],
    monthBoundary: boundaries.monthBoundary,
    yearBoundary: boundaries.yearBoundary,
  };
}

// ====
// CONVENIENCE: Advance multiple days
// ====

/**
 * Advance multiple days.
 * Convenience function to advance the world state by N days.
 *
 * @param {WorldState} world - The current world state.
 * @param {number} days - Number of days to advance. **Contract:** Input is strictly capped at `MAX_DAYS_ADVANCE` (365) to prevent unbounded loops and ensure annual state boundaries (e.g., prestige decay, history aggregation) process predictably. For multi-year sims, callers must chunk advances (e.g., a while loop calling `advanceDays(world, 365)`).
 * @returns {WorldState} The updated world state after N day ticks.
 *
 * @example
 * ```ts
 * const nextWorld = advanceDays(world, 7);
 * console.log(nextWorld.dayIndexGlobal);
 * ```
 */
export function advanceDays(world: WorldState, days: number, opts?: AdvanceOptions): WorldState {
  let currentWorld = opts?.autonomous ? { ...world, _autonomousSim: true } : world;
  if (days > MAX_DAYS_ADVANCE) {
    warn(`Input ${days} exceeds MAX_DAYS_ADVANCE (${MAX_DAYS_ADVANCE}); capping.`, "advanceDays");
  }
  const n = Math.max(1, Math.min(days, MAX_DAYS_ADVANCE));
  for (let i = 0; i < n; i++) {
    currentWorld = advanceOneDay(currentWorld, opts);
    if (opts?.haltOnPendingDecision && shouldHaltAdvance(currentWorld)) break;
    opts?.onProgress?.(i + 1, currentWorld);
  }
  return currentWorld;
}

/**
 * Advance multiple days, skipping daily micro-phases for performance.
 * Used for bulk advances (interim, auto-sim) where per-day micro-effects
 * are not material. Still runs preflight, weekly/monthly/yearly gates,
 * calendar advancement, and RNG deterministically.
 *
 * @param {WorldState} world - The current world state.
 * @param {number} days - Number of days to advance. **Contract:** Input is strictly capped at `MAX_DAYS_ADVANCE` (365) to prevent unbounded loops and ensure annual state boundaries (e.g., prestige decay, history aggregation) process predictably. For multi-year sims, callers must chunk advances (e.g., a while loop calling `advanceDaysFast(world, 365)`).
 * @returns {WorldState} The updated world state after N day ticks.
 */
export function advanceDaysFast(
  world: WorldState,
  days: number,
  opts?: AdvanceOptions
): WorldState {
  let currentWorld = opts?.autonomous ? { ...world, _autonomousSim: true } : world;
  if (days > MAX_DAYS_ADVANCE) {
    warn(
      `Input ${days} exceeds MAX_DAYS_ADVANCE (${MAX_DAYS_ADVANCE}); capping.`,
      "advanceDaysFast"
    );
  }
  const n = Math.max(1, Math.min(days, MAX_DAYS_ADVANCE));

  let daysRemaining = n;
  let daysAdvanced = 0;

  while (daysRemaining > 0) {
    // B1.1: Compute how many days we can safely batch-advance without
    // hitting a weekly gate, month/year boundary, or phase transition.
    // On those days we must run the full advanceOneDay pipeline.
    const daysToWeekly = WEEKLY_TICK_THRESHOLD - ((currentWorld._daysSinceLastWeeklyTick ?? 0) + 1);
    const daysToMonthBoundary = daysUntilMonthBoundary(currentWorld);
    const daysToYearBoundary = daysUntilYearBoundary(currentWorld);
    const daysToPhaseTransition = daysUntilPhaseTransition(currentWorld);

    // The safe batch is the minimum of all breakpoints, at least 1
    const safeBatch = Math.max(
      1,
      Math.min(
        daysRemaining,
        daysToWeekly,
        daysToMonthBoundary,
        daysToYearBoundary,
        daysToPhaseTransition
      )
    );

    if (safeBatch > 1) {
      // Batch-advance calendar and counters for (safeBatch - 1) days.
      // The last day of the batch will be handled by advanceOneDay
      // to run the full pipeline (weekly gate, boundary, or transition).
      const batchDays = safeBatch - 1;
      currentWorld = batchAdvanceCalendar(currentWorld, batchDays);
      for (let b = 1; b <= batchDays; b++) {
        daysAdvanced++;
        daysRemaining--;
        opts?.onProgress?.(daysAdvanced, currentWorld);
      }
    }

    // Run one full advanceOneDay for the boundary/transition day. During
    // active_basho every day is already a boundary (safeBatch is always 1),
    // so skipping daily micro buys no performance and permanently drops
    // condition/fatigue maintenance that bout physics consumes.
    currentWorld = advanceOneDay(currentWorld, {
      ...opts,
      skipDailyMicroPhases: currentWorld.cyclePhase !== "active_basho",
    });
    daysAdvanced++;
    daysRemaining--;
    opts?.onProgress?.(daysAdvanced, currentWorld);

    // Tournament end is a hard boundary for interactive worlds — basho
    // termination happens through the "End Basho" UI action, not the tick
    // pipeline, so never spin past senshuraku. Autonomous runs (headless
    // playthroughs, tuning sims) keep their existing semantics.
    if (
      !currentWorld._autonomousSim &&
      currentWorld.cyclePhase === "active_basho" &&
      (currentWorld.currentBasho?.day ?? 0) > BASHO_FINAL_DAY
    )
      break;

    if (opts?.haltOnPendingDecision && shouldHaltAdvance(currentWorld)) break;
  }

  return currentWorld;
}

/**
 * B1.1: Batch-advance calendar and counters for N days without running
 * the full preflight pipeline. Replicates the exact logic from
 * phase00_preflight's advanceCalendarDay + counter decrements.
 */
function batchAdvanceCalendar(world: WorldState, days: number): WorldState {
  if (days <= 0) return world;

  const dayIndexGlobal = (world.dayIndexGlobal ?? 0) + days;
  let _interimDaysRemaining = world._interimDaysRemaining;
  let _postBashoDays = world._postBashoDays;

  // Decrement counters by N days (matching phase00_preflight logic)
  if (_interimDaysRemaining != null) {
    _interimDaysRemaining = _interimDaysRemaining - days;
  }
  if (_postBashoDays != null) {
    _postBashoDays = _postBashoDays - days;
  }

  // Advance calendar by N days (replicating advanceCalendarDay logic)
  let currentDay = world.calendar?.currentDay ?? 1;
  let month = world.calendar?.month ?? 1;
  let year = world.year ?? DEFAULT_START_YEAR;
  const currentWeek = world.calendar?.currentWeek ?? 1;

  // NOTE: currentWeek intentionally untouched — the batch path is capped
  // before the weekly gate (safeBatch ≤ daysToWeekly − 1), so no week
  // boundary is ever crossed here. Week increments happen in
  // phase00_preflight's advanceCalendarDay on gate days.
  for (let i = 0; i < days; i++) {
    currentDay += 1;
    // Leap-aware — `year` is the projection year, already rolled forward
    // past any December crossing inside this loop.
    const maxDay = daysInMonth(month, year);
    if (currentDay > maxDay) {
      currentDay = 1;
      month += 1;
      if (month > MAX_MONTH) {
        month = 1;
        year += 1;
      }
    }
  }

  // Update _daysSinceLastWeeklyTick (will be < 7 since we stop before weekly gate)
  const daysSinceTick = (world._daysSinceLastWeeklyTick ?? 0) + days;

  return {
    ...world,
    dayIndexGlobal,
    _interimDaysRemaining,
    _postBashoDays,
    _daysSinceLastWeeklyTick: daysSinceTick,
    year,
    calendar: {
      ...world.calendar,
      currentDay,
      month,
      currentWeek,
    },
    week: currentWeek,
  };
}

/**
 * Compute days until the next month boundary (inclusive — returns 1 if today is the boundary).
 */
function daysUntilMonthBoundary(world: WorldState): number {
  const currentDay = world.calendar?.currentDay ?? 1;
  const month = world.calendar?.month ?? 1;
  const maxDay = daysInMonth(month, world.year ?? DEFAULT_START_YEAR);
  return maxDay - currentDay + 1;
}

/**
 * Compute days until the next year boundary (inclusive).
 */
function daysUntilYearBoundary(world: WorldState): number {
  const currentDay = world.calendar?.currentDay ?? 1;
  const month = world.calendar?.month ?? 1;
  let days = 0;
  let m = month;
  let d = currentDay;
  const yearForBoundary = world.year ?? DEFAULT_START_YEAR;
  while (true) {
    // Every month in this sum belongs to the current year — the loop
    // returns at December before any year crossing.
    const maxDay = daysInMonth(m, yearForBoundary);
    const remaining = maxDay - d + 1;
    days += remaining;
    if (m === MAX_MONTH) return days;
    m++;
    d = 1;
  }
}

/**
 * Compute days until a phase transition might occur.
 * Phase transitions fire when counters (_interimDaysRemaining, _postBashoDays) hit thresholds.
 * Returns a large number if no transition is possible within the advance window.
 */
function daysUntilPhaseTransition(world: WorldState): number {
  // Every tournament day is a pipeline boundary — `phase01_basho_bouts`
  // resolves that day's bouts and advances `currentBasho.day`. Batching past
  // a basho day desyncs the calendar from the bout schedule and can overrun
  // senshuraku before the interactive "End Basho" gate engages.
  if (world.cyclePhase === "active_basho") return 1;

  let minDays = MAX_DAYS_ADVANCE;

  // Transition thresholds per phase00_preflight.checkPhaseTransition:
  //   interim        → banzuke_reveal at _interimDaysRemaining <= 14
  //   banzuke_reveal → pre_basho      at _interimDaysRemaining <= 7
  //   pre_basho      → active_basho   at _interimDaysRemaining <= 0
  //   post_basho     → interim        at _postBashoDays <= 0
  // The transition check reads the pre-decrement counter, so the boundary
  // tick is (counter - threshold + 1) days out.
  const interim = world._interimDaysRemaining;
  if (interim != null) {
    const threshold =
      world.cyclePhase === "interim"
        ? INTERIM_WARNING_THRESHOLD
        : world.cyclePhase === "banzuke_reveal"
          ? 7
          : 0;
    minDays = Math.min(minDays, Math.max(1, interim - threshold + 1));
  } else if (
    world.cyclePhase === "interim" ||
    world.cyclePhase === "banzuke_reveal" ||
    world.cyclePhase === "pre_basho"
  ) {
    // When _interimDaysRemaining is null/undefined, preflight uses (val ?? 0)
    // which triggers transitions immediately. Must run full pipeline on day 1.
    minDays = 1;
  }

  const postBasho = world._postBashoDays;
  if (postBasho != null) {
    minDays = Math.min(minDays, Math.max(1, postBasho + 1));
  } else if (world.cyclePhase === "post_basho") {
    minDays = 1;
  }

  return minDays;
}

// ====
// PHASE INITIALIZERS (called by world.ts on phase entry)
// ====

/**
 * Enter post-basho phase.
 * Transitions the world state to the post-basho phase with 7 wrap-up days.
 *
 * @param {WorldState} world - The current world state.
 * @returns {WorldState} The updated world state in post_basho phase.
 *
 * @example
 * ```ts
 * const nextWorld = enterPostBasho(world);
 * console.log(nextWorld.cyclePhase); // "post_basho"
 * ```
 */
export function enterPostBasho(world: WorldState): WorldState {
  return {
    ...world,
    cyclePhase: "post_basho",
    _postBashoDays: POST_BASHO_DAYS,
  };
}

/**
 * Enter interim phase.
 * Transitions the world state to the interim phase with 42 days (6 weeks).
 *
 * @param {WorldState} world - The current world state.
 * @returns {WorldState} The updated world state in interim phase.
 *
 * @example
 * ```ts
 * const nextWorld = enterInterim(world);
 * console.log(nextWorld.cyclePhase); // "interim"
 * console.log(nextWorld._interimDaysRemaining); // 42
 * ```
 */
export function enterInterim(world: WorldState): WorldState {
  return {
    ...world,
    cyclePhase: "interim",
    _interimDaysRemaining: INTERIM_DAYS, // Standard 6-week interim
  };
}
