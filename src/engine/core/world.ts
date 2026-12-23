/**
 * File Name: src/engine/core/world.ts
 * Notes:
 * - Orchestrates the game simulation using high-fidelity types.
 * - 'advanceDay' runs bouts for the current day using 'resolveBout' (which handles H2H).
 * - 'endBasho' handles rankings, prizes, and crucially, the LIFECYCLE check (retirements/new recruits).
 * - 'advanceInterim' handles between-basho ticks (AI, scouting, economics).
 * - All lifecycle transitions emit canonical EventBus events.
 * - Almanac snapshots are written at basho end (Constitution A5.1).
 * - FTUE state is updated after first basho completion.
 */

import type { WorldState } from "@/engine/types/world";
import type { BashoName, BoutResult, BashoState } from "@/engine/types/basho";
import type { Id } from "@/engine/types/common";
import { resetBashoMediaTracking, handleMediaEvent } from "@/engine/media/MediaService";
import { generateDayRecapHeadline } from "@/engine/media/MediaBoutService";
import { applyBoutResult } from "@/engine/bout/boutResultApplier";
import { resolveAndApplyBout } from "@/engine/bout/boutPipeline";
import { buildBoutDayContext } from "@/engine/bout/narrative/dayContext";
import {
  createRivalryAccumulator,
  ensureRivalriesState,
} from "@/engine/narrative/rivalry/state";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { finalizeDayAttendanceWithNarrative } from "@/engine/attendance/attendanceNarrative";
import { getActiveRikishi, getHeyaRoster } from "@/engine/core/queries";

// New Lifecycle Services
import * as bashoManager from "@/engine/lifecycle/BashoManager";
import * as competition from "@/engine/lifecycle/CompetitionService";
import { ensureDaySchedule, ensureRollingTorikumi } from "@/engine/calendar/schedule";
import { resolveMorningOfDay } from "@/engine/basho/morningOfDay";
import { runPostBashoResolution } from "@/engine/core/SimulationRunner";

export { getActiveRikishi, getHeyaRoster, applyBoutResult, handleMediaEvent };

// Type guard or helper to access current basho
/**
 * Retrieves the current basho state from the world.
 *
 * @param {WorldState} world - The current world state.
 * @returns {BashoState | undefined} The current basho state, or undefined if none is active.
 */
function getCurrentBasho(world: WorldState): BashoState | undefined {
  return world.competition.basho;
}

export { issueGovernanceRuling } from "@/engine/governance/services/ScandalService";

/**
 * Initializes and starts a new basho (tournament).
 *
 * @param {WorldState} world - The current world state.
 * @param {BashoName} [bashoName] - The optional name of the basho to start.
 * @returns {WorldState} The updated world state with the new basho started.
 */
export function startBasho(world: WorldState, bashoName?: BashoName): WorldState {
  const impact = bashoManager.buildStartBashoImpact(world, bashoName);
  const updated = resolveImpacts(world, [impact]);

  // Reset basho-scoped media tracking (streaks, promo watch) — immutably
  if (updated.economy.mediaState) {
    return {
      ...updated,
      economy: {
        ...updated.economy,
        mediaState: resetBashoMediaTracking(updated.economy.mediaState),
      },
    };
  }
  return updated;
}

/**
 * Advances the current basho by one day.
 * Handles day increments, schedule validation, and status event logging.
 *
 * @param {WorldState} world - The current world state.
 * @returns {WorldState} The updated world state after advancing the day.
 */
export function advanceBashoDay(world: WorldState): WorldState {
  let currentWorld = world;
  const basho = getCurrentBasho(currentWorld);
  if (!basho) return currentWorld;

  const nextDay = basho.day + 1;

  // W K: day-recap headline scans the resolved day's results — must run while
  // basho.day still points at today (before the day++ impact).
  const recapImpact = generateDayRecapHeadline(currentWorld);
  if (recapImpact) currentWorld = resolveImpacts(currentWorld, [recapImpact]);

  // Update basho day immutably via impacts.
  // Preserve boutTactics queued for already-posted future bouts (day >= nextDay),
  // while clearing stale tactics from resolved/past days (V5-B09 + §3 rolling torikumi).
  const futureBoutIds = new Set(
    basho.matches.filter((m) => m.day >= nextDay && !m.result).map((m) => m.boutId)
  );
  const preservedTactics = Object.fromEntries(
    Object.entries(currentWorld.competition.boutTactics ?? {}).filter(([id]) =>
      futureBoutIds.has(id)
    )
  );
  const dayUpdateBuilder = createImpactBuilder("advanceBashoDay")
    .updateCompetition({
      basho: {
        ...basho,
        day: nextDay,
        currentDay: nextDay,
      },
    })
    .updateCompetition({ boutTactics: preservedTactics });
  // The matchmaking favor is scoped to the day-1 torikumi: anything not
  // consumed when day 1's card was built expires as day 1 ends. Cleared here
  // — before the day-2 schedule is generated below — so an unconsumed favor
  // (all-kyujo/maezumo requester, or a late purchase) never leaks into a
  // later day's pairings or the next basho (V22-47).
  if (currentWorld.competition.matchmakingOverride) {
    dayUpdateBuilder.updateCompetition({ matchmakingOverride: undefined });
  }
  const dayUpdateImpact = dayUpdateBuilder.build();
  currentWorld = resolveImpacts(currentWorld, [dayUpdateImpact]);

  if (nextDay <= 15) {
    const scheduleImpact = ensureDaySchedule(currentWorld, nextDay);
    currentWorld = resolveImpacts(currentWorld, [scheduleImpact]);

    // Morning-of-day evaluation (W A): NPC kyujo calls + player
    // kyujo_decisions for injured entrants on the freshly scheduled card.
    // Without this the interactive path never evaluates hurt rikishi.
    currentWorld = resolveImpacts(currentWorld, [resolveMorningOfDay(currentWorld)]);

    // §3 JSA rolling torikumi — post lookahead pairings (D+1 on Days 1–13;
    // holds Day 15 on Day 14 until Day 14 bouts conclude). Runs after
    // resolveMorningOfDay so morning withdrawals give a fusenshō today and
    // are excluded from tomorrow's posted card.
    currentWorld = resolveImpacts(currentWorld, [ensureRollingTorikumi(currentWorld)]);

    // Attendance: finalize the new day's crowd AFTER schedule, morning
    // kyujo, and rolling torikumi resolve — the exact card and withdrawal
    // state are inputs. The adapter re-reads the updated basho so freshly
    // posted matches/postedThroughDay are never overwritten, and mints
    // milestone/streak-end narrative for meaningful crossings only.
    currentWorld = finalizeDayAttendanceWithNarrative(currentWorld, nextDay);
  }

  const eventImpact = createImpactBuilder("advanceDay")
    .logEvent(
      "BASHO_STATUS",
      "basho",
      {
        status: "day_advanced",
        day: nextDay,
      },
      { importance: nextDay === 15 ? "headline" : "notable" }
    )
    .build();
  currentWorld = resolveImpacts(currentWorld, [eventImpact]);

  return currentWorld;
}

/** Consume a bout tactic after it has been applied (V5-B09 semantics). */
function consumeBoutTactic(world: WorldState, boutId: string | undefined): WorldState {
  if (!boutId || world.competition.boutTactics?.[boutId] === undefined) return world;
  const nextTactics = Object.fromEntries(
    Object.entries(world.competition.boutTactics).filter(([k]) => k !== boutId)
  );
  // worldFields-only update — a direct spread is identical to routing through
  // resolveImpacts but skips its per-call bookkeeping on the per-bout hot path.
  return { ...world, competition: { ...world.competition, boutTactics: nextTactics } };
}

/**
 * Simulates a single unplayed bout for the current basho day.
 *
 * Contract details:
 * - `unplayedIndex` is the 0-based index within the array of today's *unplayed* bouts
 *   (i.e., `basho.matches.filter(m => m.day === basho.day && !m.result)`).
 *   It is NOT the absolute index of the bout in the `basho.matches` array.
 * - On success the match result is persisted into `currentBasho.matches` and the
 *   `world.competition.boutTactics` entry keyed by the resolved match's `boutId` is consumed.
 * - `result` is absent when there is no active basho, the index resolves to no
 *   unplayed match, or the resolution produced no result — callers must handle
 *   the `result?: BoutResult` absence.
 *
 * @param world - The current world state.
 * @param unplayedIndex - 0-based index of the target bout among today's remaining unplayed bouts.
 * @param playerTactic - Optional combat tactic chosen by the player for this bout.
 * @returns An object containing the evolved `world` and, when a bout resolved, its `result`.
 */
export function simulateBoutForToday(
  world: WorldState,
  unplayedIndex: number,
  playerTactic?: import("@/engine/types/combat").BoutTactic
): { world: WorldState; result?: BoutResult } {
  let currentWorld = world;
  const basho = getCurrentBasho(currentWorld);
  if (!basho) return { world: currentWorld };

  const todays = basho.matches.filter((m) => m.day === basho.day && !m.result);
  const match = todays[unplayedIndex];
  if (!match) return { world: currentWorld };

  const {
    world: appliedWorld,
    result,
    updatedStandings,
  } = resolveAndApplyBout(
    currentWorld,
    basho,
    match,
    playerTactic,
    `d${basho.day}-b${unplayedIndex}`
  );
  currentWorld = appliedWorld;
  if (!result) return { world: currentWorld };

  // Persist match.result (and standings) into the current basho
  if (currentWorld.competition.basho) {
    const updatedMatches = currentWorld.competition.basho.matches.map((m) =>
      m.boutId === match.boutId ? { ...m, result } : m
    );
    currentWorld = {
      ...currentWorld,
      competition: {
        ...currentWorld.competition,
        basho: {
          ...currentWorld.competition.basho,
          ...(updatedStandings ? { standings: updatedStandings } : {}),
          matches: updatedMatches,
        },
      },
    };
  }

  currentWorld = consumeBoutTactic(currentWorld, match.boutId);

  return { world: currentWorld, result };
}

/**
 * Simulates ALL unplayed bouts for the basho's current day in one pass.
 *
 * The per-bout `simulateBoutForToday` path scans `basho.matches` (filter) and
 * rebuilds it (map) on every call — O(matches²) per day, ~2.7M element ops for
 * a full card. This batch variant takes one mutable copy of the matches array
 * per day and writes results by index — O(matches) once — while preserving
 * per-bout world evolution (standings feed each subsequent bout).
 */
export function simulateBoutsForDay(world: WorldState): {
  world: WorldState;
  results: BoutResult[];
} {
  let currentWorld = world;
  const initialBasho = getCurrentBasho(currentWorld);
  if (!initialBasho) return { world: currentWorld, results: [] };

  const day = initialBasho.day;
  // Owned mutable copy — safe to share across iterations because worldFields
  // updates shallow-spread (no clone) and nothing else mutates this array.
  const matches = (initialBasho.matches ?? []).slice();
  const results: BoutResult[] = [];

  // D12 — rivalry delta accumulation. onBoutResolved copies the entire pair
  // dictionary per bout ({ ...state.pairs }, thousands of keys at sim scale)
  // because the resolver wholesale-replaces narrative segment keys — the
  // measured 48% CPU hotspot. The accumulator collects key-level deltas
  // across the day's bouts (O(1) each) and one merged copy flushes at day
  // end. Byte-equivalence: a rikishi pair updates only when it fights and
  // fights at most once per day, so no mid-day reader can observe the
  // deferral; heya pairs read-your-writes inside the accumulator.
  const rivalryAccumulator = createRivalryAccumulator();

  // Per-day narrative scan context — built once against the day-start world
  // and shared across every bout (the scans it replaces cannot observe
  // mid-day drift: ranks are basho-frozen, sansho conditionals are written
  // before the bout loop, and the stars-align health snapshot is a
  // deliberate day-start freeze).
  const boutDayContext = buildBoutDayContext(currentWorld);

  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    if (match.day !== day || match.result) continue;

    const basho = getCurrentBasho(currentWorld);
    if (!basho || basho.day !== day) break;

    const tactic = (
      match.boutId ? currentWorld.competition.boutTactics?.[match.boutId] : undefined
    ) as import("@/engine/types/combat").BoutTactic | undefined;

    const {
      world: appliedWorld,
      result,
      updatedStandings,
    } = resolveAndApplyBout(
      currentWorld,
      basho,
      match,
      tactic,
      `d${day}-b${i}`,
      rivalryAccumulator,
      boutDayContext
    );
    currentWorld = appliedWorld;
    if (!result) continue;

    matches[i] = { ...match, result };

    if (currentWorld.competition.basho) {
      // worldFields-only update — direct spread is identical to resolveImpacts
      // here (no events, entities, or arrayAppends on this impact) and avoids
      // the resolver's per-call work on the per-bout hot path.
      currentWorld = {
        ...currentWorld,
        competition: {
          ...currentWorld.competition,
          basho: {
            ...currentWorld.competition.basho,
            ...(updatedStandings ? { standings: updatedStandings } : {}),
            matches,
          },
        },
      };
    }

    currentWorld = consumeBoutTactic(currentWorld, match.boutId);
    results.push(result);
  }

  // D12 flush — one merged copy per day replaces the per-bout full copies.
  // Insertion order is preserved: existing keys keep base positions, new
  // keys append in bout order — identical to the legacy per-bout sequence.
  if (
    Object.keys(rivalryAccumulator.pairs).length > 0 ||
    Object.keys(rivalryAccumulator.heyaPairs).length > 0
  ) {
    const base = ensureRivalriesState(currentWorld);
    const flushBuilder = createImpactBuilder("rivalryDayFlush");
    flushBuilder.updateNarrative({
      rivalriesState: {
        version: base.version,
        pairs: { ...base.pairs, ...rivalryAccumulator.pairs },
        heyaRivalryPairs: {
          ...(base.heyaRivalryPairs || {}),
          ...rivalryAccumulator.heyaPairs,
        },
      },
    });
    currentWorld = resolveImpacts(currentWorld, [flushBuilder.build()]);
  }

  return { world: currentWorld, results };
}

// applyBoutResult - removed and moved to src/engine/bout/boutResultApplier.ts

/**
 * Concludes the current basho, finalizing rankings and distributions.
 *
 * @param {WorldState} world - The current world state.
 * @returns {WorldState} The updated world state after basho conclusion.
 */
export function endBasho(world: WorldState): WorldState {
  const competitionImpact = competition.concludeBashoCompetition(world);
  const resolvedWorld = resolveImpacts(world, [competitionImpact]);
  return runPostBashoResolution(resolvedWorld);
}

// runRetirements moved to governanceReview.ts

// ─── 5. RECRUITMENT WINDOWS (Constitution A3.4) ────────────────

/**
 * Recruitment window — per Constitution, recruitment occurs at:
 *   1) Post-basho review (here)
 *   2) Mid-interim (week 3) — handled in dailyTick weekly gate
 *
 * NPC stables auto-fill from talent pool.
 * Player gets a recruitment window event with duration tracking.
 */

export { publishBanzukeUpdate } from "@/engine/banzuke/BanzukePublisher";

// --- CANONICAL SELECTORS ---

/**
 * Retrieves the basho statistics (wins, losses, absences) for a specific rikishi.
 *
 * @param {WorldState} world - The current world state.
 * @param {Id} rikishiId - The unique ID of the rikishi.
 * @returns {Object} An object containing wins, losses, and absences.
 */
export function getRikishiBashoStats(world: WorldState, rikishiId: Id) {
  const basho = world.competition.basho;
  const standings = basho?.standings;
  if (!standings) {
    return { wins: 0, losses: 0, absences: 0 };
  }

  const statsArr = standings.get(rikishiId);

  if (!statsArr) {
    return { wins: 0, losses: 0, absences: 0 };
  }
  return {
    wins: statsArr.wins ?? 0,
    losses: statsArr.losses ?? 0,
    absences: statsArr.absences ?? 0,
  };
}
