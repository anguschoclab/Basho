import type { WorldState } from "@/engine/types/world";
import { DEFAULT_START_YEAR, BASHO_DAYS } from "@/constants/engine/calendar";
import { POST_BASHO_DAYS } from "@/constants/engine/npcStrategy";
import type { Rikishi } from "@/engine/types/rikishi";
import type { AwardLogEntry, BashoSimResult, BanzukeUpdateHook, BashoName } from "@/engine/types/basho";
import { getBashoNumber } from "@/engine/calendar/calendar";
import { enterPostBasho, enterInterim } from "@/engine/tick/phaseTransitions";
import { advanceWithGates } from "@/engine/tick/advanceWithGates";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { runPostBashoInstitutionalSteps } from "@/engine/core/SimulationRunner";
import { INTERIM_DURATION_DAYS } from "@/constants/engine/recruitmentExtended";
import { simulateEntireBasho } from "@/engine/simulation/TournamentSimulator";
import {
  buildAttendanceSummary,
  computeConcludedLeagueAttendance,
} from "@/engine/attendance/AttendanceService";
import { ChronicleService } from "@/engine/simulation/ChronicleService";
import { SimTuningService, type TuningMetrics } from "@/engine/simulation/SimTuningService";
import type { ChronicleReport } from "@/engine/types/records";
import { type DemotionEvent, type PromotionEvent, type Rank } from "@/engine/types/banzuke";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import { publishBanzukeUpdate } from "@/engine/banzuke/BanzukePublisher";
import { getHeya, getRikishi, isRetiredRikishiSummaryEntry } from "@/engine/core/queries";
import { jsaYushoPrize, jsaSanshoPrize } from "@/constants/engine/jsaEra";
import { distributePrizes } from "@/engine/lifecycle/PrizeDistribution";

// === AUTO-SIM CONFIGURATION ===

/** Recovery weeks at/above which an injury counts as "major" for auto-sim stop conditions. */
const MAJOR_INJURY_WEEKS_THRESHOLD = 8;

export type StopCondition =
  | "yokozunaPromotion"
  | "ozekiPromotion"
  | "yusho"
  | "stableInsolvency"
  | "majorInjury"
  | "scandal"
  | "retirementOfStar"
  | "never";

export type SimDuration =
  | { type: "days"; count: number }
  | { type: "weeks"; count: number }
  | { type: "months"; count: number }
  | { type: "basho"; count: number }
  | { type: "years"; count: number }
  | { type: "untilEvent"; eventType: StopCondition };

export type VerbosityLevel = "minimal" | "standard" | "detailed";

export interface AutoSimConfig {
  duration: SimDuration;
  stopConditions: StopCondition[];
  verbosity: VerbosityLevel;
  delegationPolicy: "conservative" | "balanced" | "aggressive";
  observerMode: boolean;
  playerHeyaId?: string;
}

export interface AutoSimResult {
  startYear: number;
  endYear: number;
  bashoSimulated: number;
  daysSimulated: number;
  stoppedBy: StopCondition | "completed";
  chronicle: ChronicleReport;
  finalWorld: WorldState;
  tuningMetrics: TuningMetrics;
}

/**
 * Main Auto-Sim Coordination Service.
 * Runs the simulation for a specified duration or until a stop condition is met.
 *
 * @param world - The starting world state. NOT mutated: the sim runs on an
 *   internal copy, so callers must read the outcome from `result.finalWorld`
 *   rather than expecting this argument to reflect post-sim state.
 * @param config - Configuration for the auto-simulation
 * @param opts - Optional hooks and extra options
 * @returns The final result of the auto-simulation including metrics and
 *   chronicles; `result.finalWorld` is the post-simulation world.
 */
export function runAutoSim(
  world: WorldState,
  config: AutoSimConfig,
  opts?: {
    banzukeUpdateHook?: BanzukeUpdateHook;
  }
): AutoSimResult {
  const startYear = world.year;
  let bashoSimulated = 0;
  let daysSimulated = 0;
  let stoppedBy: StopCondition | "completed" = "completed";

  const chronicle = ChronicleService.createEmptyReport();
  // Capture the champion's identity at crown time — finalizeReport resolves
  // names from the world at year-end, and a champion whose record leaves both
  // maps (whatever the path) would otherwise print as "Unknown" forever.
  const championCounts = new Map<string, { yusho: number; shikona: string; bestRank: string }>();
  const cumulativeKimarite: Record<string, number> = {};
  let prevKimariteStats: Record<string, number> = {};
  let yokozunaVacantBashoCount = 0;

  const targetBasho = computeTargetBasho(config.duration);

  // Mark this as an autonomous run so player-facing loop decisions are suppressed
  // and the within-tick crisis halt is disabled (otherwise the sim freezes waiting
  // for an interactive choice that never comes).
  let currentWorld: WorldState = {
    ...world,
    runtime: { ...world.runtime, autonomousPolicy: config.delegationPolicy, autonomousSim: true },
  };
  while (bashoSimulated < targetBasho) {
    const bashoName = currentWorld.competition.bashoName || "hatsu";
    // `bashoSimulated` serial guarantees uniqueness: same-named basho can
    // legitimately repeat inside one world.year (mid-hatsu year roll —
    // see nextBashoRecordId), and year+name alone would re-mint the
    // identical seed and replay a byte-identical tournament (S5-4).
    const bashoSeed = `${currentWorld.seed}-basho-${currentWorld.year}-${bashoName}-${bashoSimulated}`;

    const bashoResult = simulateEntireBasho(currentWorld, bashoName, bashoSeed, {
      banzukeUpdateHook: opts?.banzukeUpdateHook,
    });

    currentWorld = bashoResult.finalWorld;
    bashoSimulated++;
    // Full cycle: 15 basho days + 7 post-basho + 42 interim days
    daysSimulated += BASHO_DAYS + POST_BASHO_DAYS + INTERIM_DURATION_DAYS;

    // Accumulate kimarite stats before year-boundary reset wipes them
    const bashoKimarite = currentWorld.history.globalKimariteStats ?? {};
    for (const [k, v] of Object.entries(bashoKimarite)) {
      const prev = prevKimariteStats[k] ?? 0;
      const delta = v - prev;
      if (delta > 0) cumulativeKimarite[k] = (cumulativeKimarite[k] ?? 0) + delta;
    }
    prevKimariteStats = { ...bashoKimarite };

    if (bashoResult.yushoWinner.id) {
      recordChampion(championCounts, bashoResult, currentWorld);
    }

    if (config.verbosity !== "minimal") {
      ChronicleService.addHighlight(
        chronicle,
        `${titleCase(bashoName)} ${currentWorld.year ?? DEFAULT_START_YEAR}: ${bashoResult.yushoWinner.shikona} wins (${bashoResult.yushoWinner.wins}-${bashoResult.yushoWinner.losses})`
      );
    }

    // Rank snapshot before banzuke publish — promotions are diffed below.
    const prePublishRanks = new Map<string, string>();
    for (const id of currentWorld.activeRikishiIds) {
      const r = getRikishi(currentWorld, id);
      if (r) prePublishRanks.set(id, r.rank);
    }

    // Run the banzuke update on a world carrying standings + the history record.
    // Stop conditions run AFTER publish: real promotions land inside the
    // impact as rikishiUpdates, and bashoResult.promotions is only populated
    // when callers pass banzukeUpdateHook (the sim path never does) — so a
    // pre-publish check could never observe a yokozuna/ozeki promotion.
    currentWorld = publishBanzukeForSim(currentWorld, bashoResult, bashoName);

    diffPublishedRanks(currentWorld, prePublishRanks, bashoResult);

    // Post-basho institutional review — the headless loop bypasses endBasho,
    // so prestige decay, the insolvency/merger ladder, AI meta drift, and
    // sponsor/koenkai churn would otherwise never fire (the 25-yr
    // diagnostic's zombie stables + 30x fund inflation). Placed after the
    // banzuke publish so runAIMetaDrift sees this basho's history record,
    // matching the interactive order (concludeBashoCompetition → resolution).
    currentWorld = runPostBashoInstitutionalSteps(currentWorld);

    for (const condition of config.stopConditions) {
      if (checkStopCondition(condition, bashoResult, currentWorld, config)) {
        stoppedBy = condition;
        break;
      }
    }
    if (stoppedBy !== "completed") break;

    // Count yokozuna vacancy per basho (after banzuke update so freshly-promoted yokozuna aren't falsely counted vacant)
    if (!hasActiveYokozuna(currentWorld)) yokozunaVacantBashoCount++;

    // Advance through off-season phases (post-basho → interim → year boundary).
    currentWorld = advanceOffSeason(currentWorld, bashoName);

    // Preparation for next basho
    // bashoName is reassigned at the top of the loop from currentWorld

    if (
      config.duration.type === "untilEvent" &&
      checkStopCondition(config.duration.eventType, bashoResult, currentWorld, config)
    ) {
      stoppedBy = config.duration.eventType;
      break;
    }
  }

  // Final Metrics Calculation
  const successions = (currentWorld.economy.governanceLog || []).filter(
    (l) => l.incident === "oyakata_promotion" || l.data?.status === "oyakata_promotion"
  ).length;

  const tuningMetrics = SimTuningService.calculateMetrics(currentWorld, {
    yokozunaVacancy: yokozunaVacantBashoCount,
    uniqueWinners: championCounts.size,
    successions,
    cumulativeKimarite,
  });

  collectAutoDecisionHighlights(currentWorld, chronicle);

  return {
    startYear,
    endYear: currentWorld.year,
    bashoSimulated,
    daysSimulated,
    stoppedBy,
    chronicle: ChronicleService.finalizeReport(currentWorld, chronicle, championCounts, startYear),
    finalWorld: currentWorld,
    tuningMetrics,
  };
}

/**
 * Inject the simulated standings + a history record into the world, run
 * publishBanzukeUpdate (handles yokozuna promotion, careerHistory, council
 * warnings), and return the resolved world.
 */
/**
 * Unique id for an injected basho history record. The `${bashoName}-${year}`
 * namespace is not unique-period-scoped: the calendar rolls `world.year` at
 * the January boundary which lands mid-hatsu, so two same-named basho can
 * legitimately run inside one world.year (observed live: hatsu ran twice in
 * world.year 2026). Deterministically suffix `-r${n}` on collision.
 */
export function nextBashoRecordId(
  history: ReadonlyArray<{ id?: string }>,
  bashoName: BashoName,
  year: number
): string {
  const base = `${bashoName}-${year}`;
  if (!history.some((h) => h.id === base)) return base;
  let n = 2;
  while (history.some((h) => h.id === `${base}-r${n}`)) n++;
  return `${base}-r${n}`;
}

function publishBanzukeForSim(
  currentWorld: WorldState,
  bashoResult: BashoSimResult,
  bashoName: BashoName
): WorldState {
  // 0. Prize pass — the headless path has no concludeBashoCompetition, so
  // sansho committees, award counters, and rikishi economics credits never
  // ran and the result's sansho fields went unset (the history record wrote
  // `shukunsho: undefined` for 150 basho). Interactive credits these at
  // endBasho via distributePrizes; this is the parity call.
  const bashoForPrizes = currentWorld.competition.basho;
  if (bashoForPrizes?.matches?.length && bashoResult.yushoWinner.id) {
    const { prizes, impact } = distributePrizes(
      currentWorld,
      bashoForPrizes,
      bashoResult.yushoWinner.id
    );
    currentWorld = resolveImpacts(currentWorld, [impact]);
    bashoResult.ginoSho = prizes.ginoSho;
    bashoResult.kantosho = prizes.kantosho;
    bashoResult.shukunsho = prizes.shukunsho;
  }

  // 1. Build standings map in the format publishBanzukeUpdate expects.
  // The authoritative source is `finalWorld.competition.basho.standings` — the
  // sim's own `result.standings` is deliberately sekitori-only (it feeds the
  // yusho table), so publishing from it synthesized 0-0-divisionDays absence
  // rows for every lower-division rikishi, wiped their records, and starved
  // the Ms→J promotion feed. Use the full map; fall back to the result map
  // only when the basho standings are missing.
  const authoritativeStandings = currentWorld.competition.basho?.standings;
  const source =
    authoritativeStandings && authoritativeStandings.size > 0
      ? authoritativeStandings
      : bashoResult.standings;
  const standingsForPublish = new Map<
    string,
    { wins: number; losses: number; absences: number; draws?: number }
  >();
  source.forEach((stats, id) => {
    const draws = (stats as { draws?: number }).draws;
    standingsForPublish.set(id, {
      wins: stats.wins,
      losses: stats.losses,
      absences: stats.absences ?? 0,
      ...(draws ? { draws } : {}),
    });
  });

  // 2. Inject standings + history record into world before calling publishBanzukeUpdate
  const concludingBasho = currentWorld.competition.basho
    ? { ...currentWorld.competition.basho, standings: standingsForPublish }
    : {
        bashoName: bashoName,
        year: currentWorld.year,
        bashoNumber: getBashoNumber(bashoName),
        day: BASHO_DAYS,
        matches: [],
        standings: standingsForPublish,
        isActive: false,
      };
  // Attendance — the headless loop bypasses concludeBashoCompetition, so the
  // history record + league-state update must be applied here: day entries
  // were finalized inside simulateEntireBasho and are immutable facts.
  const attendanceSummary = buildAttendanceSummary(
    concludingBasho,
    currentWorld.competition.attendanceState?.consecutiveSelloutBasho ?? 0
  );
  const worldWithStandings: WorldState = {
    ...currentWorld,
    cyclePhase: "post_basho",
    runtime: { ...currentWorld.runtime, postBashoDays: POST_BASHO_DAYS },
    competition: {
      ...currentWorld.competition,
      basho: concludingBasho,
      attendanceState: computeConcludedLeagueAttendance(
        currentWorld,
        concludingBasho
      ),
    },
    history: {
      ...currentWorld.history,
      ledger: [
        ...(currentWorld.history.ledger || []),
        {
          id: nextBashoRecordId(currentWorld.history.ledger ?? [], bashoName, currentWorld.year),
          bashoName,
          year: currentWorld.year,
          bashoNumber: getBashoNumber(bashoName),
          yusho: bashoResult.yushoWinner.id,
          junYusho: bashoResult.junYusho ?? [],
          ginoSho: bashoResult.ginoSho,
          shukunsho: bashoResult.shukunsho,
          kantosho: bashoResult.kantosho,
          prizes: {
            yushoAmount: jsaYushoPrize("makuuchi", currentWorld.year ?? DEFAULT_START_YEAR),
            specialPrizes: jsaSanshoPrize(currentWorld.year ?? DEFAULT_START_YEAR),
          },
          ...(attendanceSummary ? { attendance: attendanceSummary } : {}),
        },
      ],
      // awardLog parity — interactive writes these in recordBashoHistory at
      // endBasho, which the headless loop bypasses; without them the log only
      // ever carries bout-level kinboshi entries and every award-reading
      // system (sansho-sweep board, press-corps awards, trophy presentation)
      // is dark in measurement lanes. Kinboshi entries already flow from the
      // per-bout write in both paths, so only basho-end types append here.
      awardLog: [
        ...(currentWorld.history.awardLog ?? []),
        { bashoName, year: currentWorld.year, type: "yusho" as const, winnerId: bashoResult.yushoWinner.id },
        ...(bashoResult.junYusho ?? []).map((id) => ({
          bashoName,
          year: currentWorld.year,
          type: "junYusho" as const,
          winnerId: id,
        })),
        ...(bashoResult.shukunsho ?? []).map((id) => ({
          bashoName,
          year: currentWorld.year,
          type: "shukunsho" as const,
          winnerId: id,
        })),
        ...(bashoResult.kantosho ?? []).map((id) => ({
          bashoName,
          year: currentWorld.year,
          type: "kantosho" as const,
          winnerId: id,
        })),
        ...(bashoResult.ginoSho ?? []).map((id) => ({
          bashoName,
          year: currentWorld.year,
          type: "ginoSho" as const,
          winnerId: id,
        })),
      ] as AwardLogEntry[],
    },
  };

  // 3. Run publishBanzukeUpdate — handles yokozuna promotion, careerHistory, council warnings
  const banzukeImpact = publishBanzukeUpdate(worldWithStandings);
  return resolveImpacts(worldWithStandings, [banzukeImpact]);
}

/**
 * Record the champion's identity at crown time — finalizeReport resolves
 * names from the world at year-end, and a champion whose record leaves both
 * maps (whatever the path) would otherwise print as "Unknown" forever.
 */
function recordChampion(
  championCounts: Map<string, { yusho: number; shikona: string; bestRank: string }>,
  bashoResult: BashoSimResult,
  currentWorld: WorldState
): void {
  const winner = bashoResult.yushoWinner;
  const prev = championCounts.get(winner.id);
  const winnerRank = getRikishi(currentWorld, winner.id)?.rank ?? "";
  const prevTier = RANK_HIERARCHY[prev?.bestRank as Rank]?.tier ?? 999;
  const winnerTier = RANK_HIERARCHY[winnerRank as Rank]?.tier ?? 999;
  championCounts.set(winner.id, {
    yusho: (prev?.yusho ?? 0) + 1,
    // Keep the best name we've ever captured — a basho whose winner
    // resolved as "Unknown" must not clobber a real earlier name.
    shikona:
      winner.shikona && winner.shikona !== "Unknown"
        ? winner.shikona
        : prev?.shikona || winner.shikona,
    bestRank: winnerTier < prevTier ? winnerRank : prev?.bestRank || winnerRank,
  });
}

/**
 * Diff pre/post-publish ranks into promotion/demotion events on the basho
 * result — real promotions land inside the publish impact as rikishiUpdates,
 * and bashoResult.promotions only carries hook output (the sim path never
 * passes one), so the diff is the authoritative promotion feed for stop
 * conditions and chronicles.
 */
function diffPublishedRanks(
  currentWorld: WorldState,
  prePublishRanks: Map<string, string>,
  bashoResult: BashoSimResult
): void {
  const publishedPromotions: PromotionEvent[] = [];
  const publishedDemotions: DemotionEvent[] = [];
  for (const [id, from] of prePublishRanks) {
    const to = getRikishi(currentWorld, id)?.rank;
    if (!to || to === from) continue;
    const evt = { rikishiId: id, from, to, description: `${from} → ${to}` };
    const toTier = RANK_HIERARCHY[to]?.tier ?? 999;
    const fromTier = RANK_HIERARCHY[from as Rank]?.tier ?? 999;
    if (toTier < fromTier) publishedPromotions.push(evt);
    else publishedDemotions.push(evt);
  }
  if (publishedPromotions.length || publishedDemotions.length) {
    bashoResult.promotions = [...bashoResult.promotions, ...publishedPromotions];
    bashoResult.demotions = [...(bashoResult.demotions ?? []), ...publishedDemotions];
  }
}

/** True when the world has at least one non-retired yokozuna. */
function hasActiveYokozuna(world: WorldState): boolean {
  for (const r of world.rikishi.values()) {
    if (r.rank === "yokozuna" && !r.isRetired) {
      return true;
    }
  }
  return false;
}

/**
 * Advance through off-season phases to trigger yearly boundary & training.
 * P3.6: advanceWithGates for post-basho + interim + year-boundary crossing.
 */
export function advanceOffSeason(currentWorld: WorldState, bashoName: string): WorldState {
  currentWorld = enterPostBasho(currentWorld);
  currentWorld = advanceWithGates(currentWorld, {
    maxDays: 7,
    autonomous: true,
  }).world;

  currentWorld = enterInterim(currentWorld);
  currentWorld = advanceWithGates(currentWorld, {
    maxDays: 42,
    autonomous: true,
  }).world;

  // After kyushu (last basho of the year), ensure the year boundary fires.
  // Gate on world.year actually rolling — calendar.month hits 1 mid-week,
  // but the yearly-boundary phase only runs on the weekly tick, so stopping
  // at month===1 can leave world.year stale and stamp the next hatsu basho's
  // history record with last year's id (`hatsu-2026` twice).
  if (bashoName === "kyushu") {
    const startYear = currentWorld.year;
    // The boundary lands inside the upcoming basho's active window (calendar
    // drift — observed rolling mid-hatsu). Ticking those days as active_basho
    // resolves real pipeline bout days whose rikishi-level effects (injuries,
    // fatigue, kimarite, awards) survive into simulateEntireBasho, which
    // replays the basho from scratch — phantom stat bleed. suppressPhaseTransition
    // holds cyclePhase steady so checkPhaseTransition can never flip into
    // active_basho; the deferred yearly boundary still rolls world.year on its
    // weekly tick.
    currentWorld = advanceWithGates(currentWorld, {
      maxDays: 45,
      autonomous: true,
      suppressPhaseTransition: true,
      shouldStop: (w) => w.year > startYear,
    }).world;
  }
  return currentWorld;
}

/** Collect auto-resolved decision events into chronicle highlights. */
function collectAutoDecisionHighlights(currentWorld: WorldState, chronicle: ChronicleReport): void {
  const decisionEvents = (currentWorld.narrative.events?.log ?? [])
    .filter((e) => e.type === "DECISION_AUTO_RESOLVED")
    .slice(-10);
  for (const e of decisionEvents) {
    const summary =
      (e as { data?: { summary?: string } }).data?.summary ?? "Auto-decided a stable matter";
    ChronicleService.addHighlight(chronicle, `Auto-decided: ${summary}`);
  }
}

/**
 * Checks if a specific stop condition has been met.
 *
 * @param condition - The stop condition to check
 * @param bashoResult - The results of the most recent basho simulation
 * @param world - The current world state
 * @param config - The active auto-sim configuration
 * @returns True if the condition is met, false otherwise
 */
export function checkStopCondition(
  condition: StopCondition,
  bashoResult: BashoSimResult,
  world: WorldState,
  config: AutoSimConfig
): boolean {
  const hasPlayer = !config.observerMode && !!config.playerHeyaId;

  const STOP_HANDLERS: Record<
    StopCondition,
    (bashoResult: BashoSimResult, world: WorldState, config: AutoSimConfig) => boolean
  > = {
    yokozunaPromotion: (bashoResult) => bashoResult.promotions.some((p) => p.to === "yokozuna"),
    ozekiPromotion: (bashoResult) => bashoResult.promotions.some((p) => p.to === "ozeki"),
    yusho: (bashoResult, world, config) =>
      hasPlayer && getRikishi(world, bashoResult.yushoWinner.id)?.heyaId === config.playerHeyaId,
    stableInsolvency: (_bashoResult, world, config) =>
      hasPlayer &&
      config.playerHeyaId !== undefined &&
      getHeya(world, config.playerHeyaId)?.runwayBand === "desperate",
    scandal: (_bashoResult, world) =>
      (world.narrative.events?.log ?? []).some(
        (e) =>
          e.year === world.year &&
          e.category === "discipline" &&
          e.data?.incident === "scandal_reported" &&
          (e.data?.status === "major" || e.data?.status === "critical")
      ),
    retirementOfStar: (_bashoResult, world) => {
      // Full Rikishi entries in historicalRikishi retired this year;
      // they are compacted to summaries at year-end.
      for (const entry of world.historicalRikishi?.values() ?? []) {
        if (isRetiredRikishiSummaryEntry(entry)) continue;
        if ((RANK_HIERARCHY[entry.rank]?.tier ?? 999) <= 4) return true;
      }
      return false;
    },
    majorInjury: (bashoResult, world, config) => {
      const isMajorInjury = (r: Rikishi): boolean => {
        if (!r.injured) return false;
        const weeks = r.injuryStatus?.weeksRemaining ?? r.injuryWeeksRemaining ?? 0;
        return r.injuryStatus?.severity === "serious" || weeks >= MAJOR_INJURY_WEEKS_THRESHOLD;
      };
      const inScope = (r: Rikishi): boolean =>
        hasPlayer ? r.heyaId === config.playerHeyaId : (RANK_HIERARCHY[r.rank]?.tier ?? 999) <= 4;

      // bashoResult.injuries holds shikona of rikishi injured during this basho.
      const injuredThisBasho = new Set(bashoResult.injuries);
      for (const r of world.rikishi.values()) {
        if (injuredThisBasho.has(r.shikona) && inScope(r) && isMajorInjury(r)) {
          return true;
        }
      }
      return false;
    },
    never: () => false,
  };

  const handler = STOP_HANDLERS[condition];
  return handler ? handler(bashoResult, world, config) : false;
}

/**
 * Computes the total number of basho to simulate based on the duration config.
 *
 * @param duration - The specified simulation duration
 * @returns The number of basho to simulate
 */
export function computeTargetBasho(duration: SimDuration): number {
  switch (duration.type) {
    case "days":
      // `days` means world-days — a basho spans ~60 world-days (6/year),
      // consistent with the sibling arms (9 weeks ≈ 63d, 2 months ≈ 60d).
      // The old /15 arm simulated ~4× the requested span (S7-23).
      return Math.max(0, Math.ceil(duration.count / 60));
    case "weeks":
      return Math.max(0, Math.ceil(duration.count / 9));
    case "months":
      return Math.max(0, Math.ceil(duration.count / 2));
    case "basho":
      return Math.max(0, Math.floor(duration.count));
    case "years":
      return Math.max(0, Math.floor(duration.count) * 6);
    case "untilEvent":
      return 600; // 100-year cap
  }
}

/**
 * Helper to convert a string to title case.
 *
 * @param name - The string to convert
 * @returns The title-cased string
 */
function titleCase(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}
