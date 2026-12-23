import type { WorldState } from "@/engine/types/world";
import { BASHO_DAYS } from "@/constants/engine/calendar";
import type {
  BashoName,
  BoutResult,
  BashoSimResult,
  BanzukeUpdateHook,
  MatchSchedule,
  BashoState,
} from "@/engine/types/basho";
import type { PromotionEvent, DemotionEvent } from "@/engine/types/banzuke";
import { resolveAndApplyBout } from "@/engine/bout/boutPipeline";
import { buildBoutDayContext } from "@/engine/bout/narrative/dayContext";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import { initializeBasho } from "@/engine/generation/WorldFactory";
import { scheduleAllDivisionsDay } from "@/engine/calendar/schedule";
import { stableTieBreak, sortStandings } from "@/engine/utils/sort";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import {
  createRivalryAccumulator,
  ensureRivalriesState,
} from "@/engine/narrative/rivalry/state";
import { appendAttendanceDay } from "@/engine/attendance/AttendanceService";
import { announceConditionalSansho } from "@/engine/basho/conditionalSansho";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { evaluateNpcMorningKyujo } from "@/engine/tick/phases/phase01_basho_npc_tactics";
import { autonomouslyResolveDecisions } from "@/engine/npc/decision/LoopDecisionEngine";
import { isSekitoriDivision } from "@/constants/engine/rankDisplay";
import { getRikishi } from "@/engine/core/queries";
import {
  resolvePlayoffs,
  calculateDivisionStandings,
  resolveDivisionPlayoffs,
} from "@/engine/lifecycle/PlayoffResolver";

interface StandingEntry {
  id: string;
  rikishi: ReturnType<typeof getRikishi>;
  wins: number;
  losses: number;
}

/**
 * Crown the headline yusho winner. The yusho race is makuuchi-only
 * (standings include juryo) — mirrors concludeBashoCompetition. A shared
 * top record resolves via canonical kettei-sen (resolvePlayoffs), not an
 * arbitrary stable tie-break (V10-B15).
 */
/**
 * Batch-path lower-division ketteisen (torikumi-realism audit Fix 3).
 * crownYushoWinner historically filtered division === "makuuchi" only, so
 * playoff resolution in the headless sim structurally could never happen
 * for the lower divisions — while real-life 7-0 ties in 100–200-man
 * divisions produce ketteisen nearly every basho. Reuses the canonical
 * lifecycle machinery (calculateDivisionStandings + resolveDivisionPlayoffs)
 * so the batch path and the interactive path crown the same way.
 */
export function resolveBatchDivisionPlayoffs(
  world: WorldState,
  basho: BashoState
): {
  divisionYushoMap: Record<string, string>;
  playoffMatches: MatchSchedule[];
  divisionHadPlayoff: Set<string>;
} {
  const divisionYushoMap: Record<string, string> = {};
  const playoffMatches: MatchSchedule[] = [];
  const divisionHadPlayoff = new Set<string>();

  for (const division of ["juryo", "makushita", "sandanme", "jonidan", "jonokuchi"]) {
    const divStandings = calculateDivisionStandings(basho, world, division);
    if (divStandings.topCandidates.length === 0) continue;
    if (divStandings.topCandidates.length === 1) {
      divisionYushoMap[division] = divStandings.topCandidates[0];
      continue;
    }
    divisionHadPlayoff.add(division);
    const result = resolveDivisionPlayoffs(world, basho, divStandings.topCandidates, division);
    playoffMatches.push(...result.matches);
    divisionYushoMap[division] = result.winner;
  }

  return { divisionYushoMap, playoffMatches, divisionHadPlayoff };
}

function crownYushoWinner(
  world: WorldState,
  basho: BashoState,
  sortedStandings: StandingEntry[]
): {
  yushoEntry: StandingEntry | undefined;
  finalStandings: StandingEntry[];
  playoffMatches: MatchSchedule[];
} {
  const makuuchi = sortedStandings.filter((s) => s.rikishi?.division === "makuuchi");
  const finalStandings = sortStandings(makuuchi.length > 0 ? makuuchi : sortedStandings, (a, b) =>
    stableTieBreak(a.id, b.id)
  );

  const topWins = finalStandings[0]?.wins ?? -1;
  const tied: string[] = [];
  for (let i = 0; i < finalStandings.length; i++) {
    if (finalStandings[i].wins === topWins) {
      tied.push(finalStandings[i].id);
    }
  }
  const playoffMatches: MatchSchedule[] = [];
  let yushoEntry = finalStandings[0];
  if (tied.length > 1) {
    const playoff = resolvePlayoffs(world, basho, tied);
    playoffMatches.push(...playoff.matches);
    yushoEntry = finalStandings.find((s) => s.id === playoff.winner) ?? yushoEntry;
  }
  return { yushoEntry, finalStandings, playoffMatches };
}

type StandingsMap = Map<string, { wins: number; losses: number; absences?: number }>;

/**
 * Simulate one day: schedule against current standings, then resolve each
 * unplayed match through the SHARED bout pipeline (resolveAndApplyBout —
 * the same path the interactive and batch resolvers take). Absence,
 * fusensho, standings, career records, h2h, injury application, and media
 * all come from the canonical applier — no sim-local bookkeeping.
 * Returns the (possibly replaced) basho state.
 */
/**
 * D12 flush — one merged copy per day replaces the per-bout full copies.
 * Applies accumulated key-level rivalry deltas as a single narrative impact.
 */
function flushRivalryAccumulator(
  world: WorldState,
  accumulator: ReturnType<typeof createRivalryAccumulator>
): WorldState {
  if (
    Object.keys(accumulator.pairs).length === 0 &&
    Object.keys(accumulator.heyaPairs).length === 0
  ) {
    return world;
  }
  const base = ensureRivalriesState(world);
  const flushBuilder = createImpactBuilder("rivalryDayFlush");
  flushBuilder.updateNarrative({
    rivalriesState: {
      version: base.version,
      pairs: { ...base.pairs, ...accumulator.pairs },
      heyaRivalryPairs: {
        ...(base.heyaRivalryPairs || {}),
        ...accumulator.heyaPairs,
      },
    },
  });
  return resolveImpacts(world, [flushBuilder.build()]);
}

/**
 * Sanshō committee's morning-of-senshuraku session — provisional table on
 * days 1–14 plus "needs a win today" conditionals (WS-12 residual). Same
 * announcement the interactive path emits in phase01_basho_bouts.
 */
function applySenshurakuSanshoAnnouncement(
  workingWorld: WorldState,
  activeBasho: BashoState,
  day: number
): WorldState {
  if (day !== BASHO_DAYS) return workingWorld;
  return resolveImpacts(workingWorld, [
    announceConditionalSansho(workingWorld, activeBasho),
  ]);
}


function simulateDay(
  workingWorld: WorldState,
  activeBasho: BashoState,
  day: number,
  seed: string,
  standings: StandingsMap,
  keyBouts: BoutResult[],
  injuries: string[]
): { world: WorldState; basho: BashoState } {
  activeBasho.day = day;
  const { impact } = scheduleAllDivisionsDay({
    world: workingWorld,
    basho: activeBasho,
    day,
    seed,
  });
  workingWorld = resolveImpacts(workingWorld, [impact]);
  activeBasho = workingWorld.competition.basho ?? activeBasho;

  // NPC day-of kyujo evaluation (W A parity): injured NPCs on the new
  // card withdraw per the same matrix the tick + interactive paths use —
  // their bouts become fusensho through the canonical absence gate.
  const morningBuilder = createImpactBuilder("simMorningKyujo");
  evaluateNpcMorningKyujo(workingWorld, morningBuilder);
  workingWorld = resolveImpacts(workingWorld, [morningBuilder.build()]);

  // Player-side parity (E20): tick-mode surfaces kyujo_decisions for
  // injured player entrants and autonomous runs resolve them by policy —
  // the autosim applied the NPC matrix only, so player entrants competed
  // injured with no withdraw path.
  workingWorld = resolveImpacts(workingWorld, [
    autonomouslyResolveDecisions(workingWorld, workingWorld.runtime.autonomousPolicy ?? "balanced"),
  ]);

  // Attendance: finalize today's crowd after scheduling + morning kyujo and
  // before bout resolution — same inputs as the tick/interactive paths.
  {
    const bashoNow = workingWorld.competition.basho ?? activeBasho;
    const withCrowd = appendAttendanceDay(workingWorld, bashoNow);
    if (withCrowd !== bashoNow) {
      activeBasho = withCrowd;
      workingWorld = {
        ...workingWorld,
        competition: { ...workingWorld.competition, basho: withCrowd },
      };
    }
  }

  workingWorld = applySenshurakuSanshoAnnouncement(workingWorld, activeBasho, day);

  const dayMatches = activeBasho.matches.filter((m) => m.day === day && !m.result);

  // D12 — rivalry delta accumulation: key-level deltas per bout, one merged
  // copy flushed at day end. Byte-equivalence rests on the same guarantee as
  // the interactive batch path: a rikishi pair fights at most once per day,
  // so the deferral is invisible to every mid-day reader.
  const rivalryAccumulator = createRivalryAccumulator();

  // Per-day narrative scan context — built after the sansho committee's
  // morning announcement (the sole writer of the indexed events) and shared
  // across the day's bouts; fields derive from the immutable day-start
  // snapshot so lazy evaluation cannot observe mid-day drift.
  const boutDayContext = buildBoutDayContext(workingWorld);

  for (let boutIndex = 0; boutIndex < dayMatches.length; boutIndex++) {
    const match = dayMatches[boutIndex];
    const east = getRikishi(workingWorld, match.eastRikishiId);
    const west = getRikishi(workingWorld, match.westRikishiId);

    if (!east || !west) continue;
    const eastWasInjured = !!east.injured;
    const westWasInjured = !!west.injured;

    const {
      world: nextWorld,
      result,
      updatedStandings,
    } = resolveAndApplyBout(
      workingWorld,
      activeBasho,
      match,
      undefined,
      `${seed}-d${day}-b${boutIndex}`,
      rivalryAccumulator,
      boutDayContext
    );
    workingWorld = nextWorld;
    activeBasho = workingWorld.competition.basho ?? activeBasho;
    if (!result) continue;

    match.result = result;

    // Persist authoritative standings back onto the basho so the next day's
    // Swiss pairing sees real records (W0: replaces the sim-local rebuild,
    // which diverged, and the final day's results were never synced).
    if (updatedStandings) {
      activeBasho = { ...activeBasho, standings: updatedStandings };
      workingWorld = {
        ...workingWorld,
        competition: { ...workingWorld.competition, basho: activeBasho },
      };
    }

    // Track key bouts (upsets, high-rank, senshuraku)
    const eastTier = RANK_HIERARCHY[east.rank]?.tier ?? 999;
    const westTier = RANK_HIERARCHY[west.rank]?.tier ?? 999;

    if (result.upset || day === BASHO_DAYS || eastTier <= 2 || westTier <= 2) {
      keyBouts.push(result);
    }

    // Injury channel (W0/V18-T2): previously dead code — the absent-check
    // filtered injured rikishi before this read. Now fed by the real
    // in-bout injury payload plus post-bout injury rolls applied through
    // applyBoutResult → InjuryService.
    if (result.inBoutInjury) {
      const hurt =
        workingWorld.rikishi.get(result.inBoutInjury.rikishiId) ??
        (result.inBoutInjury.rikishiId === east.id ? east : west);
      injuries.push(hurt.shikona);
    }
    for (const [wasInjured, r] of [
      [eastWasInjured, east],
      [westWasInjured, west],
    ] as const) {
      if (!wasInjured && workingWorld.rikishi.get(r.id)?.injured) {
        injuries.push(r.shikona);
      }
    }
  }

  workingWorld = flushRivalryAccumulator(workingWorld, rivalryAccumulator);

  // Sync the sekitori-only return map from the authoritative basho
  // standings at day end. A fusenshō sits in the losses column (fusenpai
  // convention); the days missed after withdrawal are the absence count.
  for (const [id, entry] of standings) {
    const rec = activeBasho.standings.get(id);
    if (rec) {
      entry.wins = rec.wins;
      entry.losses = rec.losses;
      entry.absences = Math.max(0, day - rec.wins - rec.losses - (rec.draws ?? 0));
    }
  }

  return { world: workingWorld, basho: activeBasho };
}

/**
 * Persist basho outcomes back into a final WorldState snapshot: career
 * records, yusho/heya honors, and global kimarite tallies.
 */
function persistBashoState(
  workingWorld: WorldState,
  yushoWinnerId: string
): {
  rikishi: Map<string, NonNullable<ReturnType<typeof getRikishi>>>;
  heyas: WorldState["heyas"];
  globalKimariteStats: Record<string, number>;
  allTimeKimariteStats: Record<string, number>;
  allTimeKimariteByDivision: NonNullable<WorldState["history"]["allTimeKimariteByDivision"]>;
} {
  const nextRikishiMap = new Map(workingWorld.rikishi);
  const nextHeyaMap = new Map(workingWorld.heyas);
  // NOTE: career W/L + divisionRecords were previously accumulated here from
  // the local standings map; applyBoutResult now writes them per-bout (W0).

  // 2. Update Yusho Winner and their stable
  if (yushoWinnerId) {
    const winner = nextRikishiMap.get(yushoWinnerId);
    if (winner) {
      nextRikishiMap.set(yushoWinnerId, {
        ...winner,
        consecutiveYusho: (winner.consecutiveYusho || 0) + 1,
      });

      const heya = nextHeyaMap.get(winner.heyaId);
      if (heya) {
        nextHeyaMap.set(winner.heyaId, {
          ...heya,
          historicalYusho: (heya.historicalYusho || 0) + 1,
        });
      }
    }

    // Every other rikishi's title streak ends when the basho concludes —
    // including kyujo / non-participants, so the sweep covers the full map.
    for (const [id, r] of nextRikishiMap) {
      if (id !== yushoWinnerId && r.consecutiveYusho) {
        nextRikishiMap.set(id, { ...r, consecutiveYusho: 0 });
      }
    }
  }

  // 3. Kimarite accumulators are maintained per-bout by the shared resolution
  // pipeline (resolution/stakes.ts — the W0 canonical path, which deliberately
  // excludes fusensho) and pass through unchanged. A second accumulation here
  // formerly double-counted every match exactly once extra per basho and
  // re-included fusensho against the documented exclusion.

  return {
    rikishi: nextRikishiMap,
    heyas: nextHeyaMap,
    globalKimariteStats: workingWorld.history.globalKimariteStats ?? {},
    allTimeKimariteStats: workingWorld.history.allTimeKimariteStats ?? {},
    allTimeKimariteByDivision: workingWorld.history.allTimeKimariteByDivision ?? {},
  };
}

/**
 * High-speed Tournament Simulation.
 * Resolves an entire basho deterministically without real-time delays.
 */
export function simulateEntireBasho(
  world: WorldState,
  bashoName: BashoName,
  seed: string,
  opts?: {
    banzukeUpdateHook?: BanzukeUpdateHook;
  }
): BashoSimResult {
  const bashoBase = initializeBasho(world, bashoName);
  // Fold the caller's seed into basho.id once — physics seeds derive from
  // basho.id + year + day + sorted rikishi ids, so this keeps the production
  // seed *shape* while preserving per-sim seed variance (W0).
  const basho: BashoState = { ...bashoBase, id: `${bashoBase.id}-sim-${seed}` };

  // Work on a shallow clone to avoid mutating the caller's world
  let workingWorld: WorldState = {
    ...world,
    rikishi: new Map(world.rikishi),
    heyas: new Map(world.heyas),
    // The simulator is the basho runtime even when the caller enters from
    // pre_basho: morning-of-day kyujo detection and scheduling gates key off
    // active_basho. AutoSimService explicitly restores post_basho afterwards.
    cyclePhase: "active_basho",
    competition: { ...world.competition, basho },
  };

  const standings: StandingsMap = new Map();
  const keyBouts: BoutResult[] = [];
  const injuries: string[] = [];

  // Initialize standings (sekitori only) and clone EVERY participant into
  // the working map — not just sekitori. Bout resolution routes through
  // resolveAndApplyBout → applyBoutResult, which writes career/basho records
  // via impacts; uncloned lower-division entries are the caller's own objects
  // and would leak sim state back (V18-T1).
  for (const id of workingWorld.activeRikishiIds) {
    const rikishi = getRikishi(workingWorld, id);
    if (!rikishi) continue;
    workingWorld.rikishi.set(id, {
      ...rikishi,
      // Tsukedashi debutants join the new basho's card — the debut gate
      // (isMaezumo + maezumoCompleted) lifts at basho start, same as the
      // interactive path in BashoManager/phase00_preflight.
      ...(rikishi.isMaezumo && rikishi.maezumoCompleted ? { isMaezumo: false } : {}),
      currentBashoWins: 0,
      currentBashoLosses: 0,
    });
    if (isSekitoriDivision(rikishi.division)) {
      standings.set(id, { wins: 0, losses: 0 });
    }
  }

  // Adaptive per-day torikumi (V10-R11): schedule each day against the
  // current standings so Swiss pairing reacts to results — mirrors the
  // interactive path (ensureDaySchedule). A fully pre-generated schedule
  // let multiple rikishi finish undefeated without meeting.
  let activeBasho = workingWorld.competition.basho ?? basho;

  // Simulate all 15 days
  for (let day = 1; day <= BASHO_DAYS; day++) {
    const out = simulateDay(workingWorld, activeBasho, day, seed, standings, keyBouts, injuries);
    workingWorld = out.world;
    activeBasho = out.basho;
  }

  // Determine yusho winner with canonical tie-breaking
  const sortedStandings: Array<{
    id: string;
    rikishi: ReturnType<typeof getRikishi>;
    wins: number;
    losses: number;
  }> = [];
  for (const [id, stats] of standings.entries()) {
    sortedStandings.push({
      id,
      rikishi: getRikishi(workingWorld, id),
      wins: stats.wins,
      losses: stats.losses,
    });
  }
  const { yushoEntry, finalStandings, playoffMatches } = crownYushoWinner(
    workingWorld,
    activeBasho,
    sortedStandings
  );

  // Lower-division ketteisen — structurally absent before the realism
  // audit; real 7-0 ties in 100–200-man divisions demand them.
  const divisionPlayoffs = resolveBatchDivisionPlayoffs(workingWorld, activeBasho);
  playoffMatches.push(...divisionPlayoffs.playoffMatches);

  const yushoWinner = {
    id: yushoEntry?.id || "",
    shikona: yushoEntry?.rikishi?.shikona || "Unknown",
    wins: yushoEntry?.wins ?? 0,
    losses: yushoEntry?.losses ?? 0,
  };

  const second = finalStandings[1];
  const junYushoTargetWins = second ? second.wins : -1;
  const junYusho: string[] = [];
  for (const s of finalStandings) {
    if (s.id !== yushoEntry?.id && s.wins === junYushoTargetWins) {
      junYusho.push(s.id);
    }
  }

  let promotions: PromotionEvent[] = [];
  let demotions: DemotionEvent[] = [];

  if (opts?.banzukeUpdateHook) {
    const hookResult = opts.banzukeUpdateHook({
      world: workingWorld,
      bashoName,
      year: workingWorld.year,
      standings,
      seed: `${seed}-banzuke`,
    });
    promotions = hookResult.promotions;
    demotions = hookResult.demotions;
  }

  // --- STATE PERSISTENCE ---
  const persisted = persistBashoState(workingWorld, yushoWinner.id);

  return {
    bashoName,
    year: world.year,
    yushoWinner,
    junYusho,
    divisionYushoMap: divisionPlayoffs.divisionYushoMap,
    standings,
    keyBouts,
    playoffMatches,
    injuries: Array.from(new Set(injuries)),
    promotions,
    demotions,
    finalWorld: {
      ...workingWorld,
      rikishi: persisted.rikishi,
      heyas: persisted.heyas,
      history: {
        ...workingWorld.history,
        globalKimariteStats: persisted.globalKimariteStats,
        allTimeKimariteStats: persisted.allTimeKimariteStats,
        allTimeKimariteByDivision: persisted.allTimeKimariteByDivision,
      },
    },
  };
}
