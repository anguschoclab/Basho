/**
 * Engine test utilities.
 * Use for engine tests needing flat stat overrides. Functions: mockRikishi, makeMockWorld, makeMockBasho.
 * Do not mix with `MockFactory.ts` in the same file. Pick one and stick with it.
 */
import type { Rikishi, RikishiStats } from "@/engine/types/rikishi";
import type { CombatArchetype } from "@/engine/types/combat";

type Style = "oshi" | "yotsu" | "hybrid";
import type { WorldState } from "@/engine/types/world";
import type { BashoResult, BashoState, BoutResult } from "@/engine/types/basho";
import type { Heya } from "@/engine/types/heya";
import type { RetiredRikishiSummary,  CareerSnapshot } from "@/engine/types/history";
import type { EngineEvent } from "@/engine/types/events";
import type { Oyakata } from "@/engine/types/oyakata";
import type { EngineStateV2, PhysicalBody, PushBattleState, BeltBattleState, EdgeCrisisState, HandGrip } from "@/engine/types/combat-spatial";
import type { PerceptionSnapshot, RikishiPerception } from "@/engine/npc/perception";
import type { TalentCandidate, TalentPoolType, TalentPoolWorldState } from "@/engine/types/talent";
import type { HeyaBrandIdentity, KeshoMawashi, YokozunaTsuna } from "@/engine/types/keshoMawashi";
import { SeededRNG } from "@/engine/core/rng";
import type { Id } from "@/engine/types/common";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";
import { mergeFixture, type FixtureOverrides } from "@tests/helpers/utils/fixtureOverrides";

// ── Engine events ──────────────────────────────────────────────────────────

export function mockEngineEvent(
  overrides: FixtureOverrides<EngineEvent> = {}
): EngineEvent {
  const base: EngineEvent = {
    id: "event-1",
    type: "BASHO_STATUS",
    year: 2025,
    week: 1,
    phase: "weekly",
    category: "discipline",
    importance: "minor",
    scope: "heya",
    title: "Mock event",
    summary: "Mock event summary",
    data: {},
  };
  return mergeFixture<EngineEvent>(base, overrides);
}

// ── Basho results ──────────────────────────────────────────────────────────

export function mockBashoResult(
  overrides: FixtureOverrides<BashoResult> = {}
): BashoResult {
  const base: BashoResult = {
    id: "basho-result-2025-1",
    year: 2025,
    bashoNumber: 1,
    bashoName: "hatsu",
    yusho: "none",
    junYusho: [],
    prizes: { yushoAmount: 0, specialPrizes: 0 },
  };
  return mergeFixture<BashoResult>(base, overrides);
}

// ── Bout results ───────────────────────────────────────────────────────────

export function mockBoutResult(
  overrides: FixtureOverrides<BoutResult> = {}
): BoutResult {
  const winner = overrides.winner ?? "east";
  const base: BoutResult = {
    boutId: "bout-1",
    day: 1,
    winner,
    winnerRikishiId: winner === "east" ? "east-1" : "west-1",
    loserRikishiId: winner === "east" ? "west-1" : "east-1",
    kimarite: "yorikiri",
    kimariteName: "yorikiri",
    stance: "no-grip",
    tachiaiWinner: winner,
    duration: 12,
    upset: false,
    kenshoEnvelopes: 0,
    momentumScore: 0,
    inBoutInjury: null,
    isTimeout: false,
    log: [],
  };
  return mergeFixture<BoutResult>(base, overrides);
}

// ── Career history ─────────────────────────────────────────────────────────

export function mockCareerSnapshot(
  overrides: FixtureOverrides<CareerSnapshot> = {}
): CareerSnapshot {
  const base: CareerSnapshot = {
    id: "snapshot-1",
    bashoId: "basho-2025-1",
    year: 2025,
    month: 1,
    bashoName: "hatsu",
    rank: "jonidan",
    division: "jonidan",
    rankNumber: 1,
    side: "east",
    wins: 3,
    losses: 4,
    absences: 0,
    isYusho: false,
    isJunYusho: false,
    specialPrizes: { shukunsho: false, kantosho: false, ginosho: false },
    weight: 140,
    momentum: 0,
  };
  return mergeFixture<CareerSnapshot>(base, overrides);
}

// ── Rikishi ────────────────────────────────────────────────────────────────

type FlatStatOverrides = {
  power?: number;
  speed?: number;
  balance?: number;
  technique?: number;
  aggression?: number;
  mental?: number;
  experience?: number;
  stamina?: number;
  adaptability?: number;
};

type MockRikishiOverrides = FixtureOverrides<Rikishi> & FlatStatOverrides;

export function mockRikishi(
  id: string,
  overrides: MockRikishiOverrides = {}
): Rikishi {
  const {
    stats: statsOverride,
    power,
    speed,
    balance,
    technique,
    aggression,
    mental,
    experience,
    stamina,
    adaptability,
    ...rikishiOverrides
  } = overrides;

  const statOverrides: FixtureOverrides<RikishiStats> = { ...(statsOverride ?? {}) };
  if (power !== undefined) statOverrides.power = power;
  if (speed !== undefined) statOverrides.speed = speed;
  if (balance !== undefined) statOverrides.balance = balance;
  if (technique !== undefined) statOverrides.technique = technique;
  if (aggression !== undefined) statOverrides.aggression = aggression;
  if (mental !== undefined) statOverrides.mental = mental;
  if (experience !== undefined) statOverrides.experience = experience;
  if (stamina !== undefined) statOverrides.stamina = stamina;
  if (adaptability !== undefined) statOverrides.adaptability = adaptability;

  const baseStats = {
    power: 50,
    speed: 50,
    technique: 50,
    balance: 50,
    weight: 140,
    stamina: 100,
    mental: 50,
    adaptability: 50,
    experience: 50,
    aggression: 50,
    achievements: {
      kinboshiEarned: 0,
      ginboshiEarned: 0,
      kinboshiConceded: 0,
      ginboshiConceded: 0,
      mochikyukinPoints: 0,
      specialPrizes: { shukunSho: 0, kantoSho: 0, ginoSho: 0 },
    },
  } as RikishiStats;

  type RikishiPotential = NonNullable<Rikishi["potential"]>;
  const basePotential: RikishiPotential = {
    stats: baseStats,
    heightCm: 180,
    weightKg: 140,
    developmentSpeed: 1,
    peakAgeOffset: 0,
    ceilingFraction: 1,
    profile: "standard",
  };
  const withPotentialOverrides =
    rikishiOverrides.potential === undefined
      ? rikishiOverrides
      : {
          ...rikishiOverrides,
          potential: mergeFixture<RikishiPotential>(basePotential, rikishiOverrides.potential),
        };
  type RikishiEconomicsShape = NonNullable<Rikishi["economics"]>;
  const baseEconomics: RikishiEconomicsShape = {
    cash: 0,
    retirementFund: 0,
    careerKenshoWon: 0,
    kinboshiCount: 0,
    totalEarnings: 0,
    currentBashoEarnings: 0,
    popularity: 50,
  };
  const mergedRikishiOverrides =
    withPotentialOverrides.economics === undefined
      ? withPotentialOverrides
      : {
          ...withPotentialOverrides,
          economics: mergeFixture<RikishiEconomicsShape>(
            baseEconomics,
            withPotentialOverrides.economics
          ),
        };

  const base = {
    id,
    shikona: `Wrestler-${id}`,
    heyaId: `heya-${id}`,
    nationality: "JP",
    rank: "maegashira",
    rankNumber: 5,
    division: "makuuchi",
    currentBashoWins: 3,
    currentBashoLosses: 1,
    side: "east",
    weight: 140,
    height: 180,
    style: "oshi" as Style,
    momentum: 0,
    fatigue: 0,
    injured: false,
    injuryWeeksRemaining: 0,
    isKyujo: false,
    birthYear: 1995,
    h2h: {},
    personalityTraits: [],
    condition: 90,
    motivation: 50,
    stats: mergeFixture<RikishiStats>(baseStats, statOverrides),
    careerWins: 20,
    careerLosses: 10,
    careerAbsences: 0,
    makuuchiWins: 0,
    divisionRecords: {
      makuuchi: { wins: 0, losses: 0 },
      juryo: { wins: 0, losses: 0 },
      makushita: { wins: 0, losses: 0 },
      sandanme: { wins: 0, losses: 0 },
      jonidan: { wins: 0, losses: 0 },
      jonokuchi: { wins: 0, losses: 0 },
    },
    consecutiveYusho: 0,
    careerHistory: [],
    heyaHistory: [],
    lineage: {},
    history: [],
    behavior: { discipline: 50, mediaSavvy: 50, stress: 0 },
    archetypeEvidence: {
      push: { success: 0, fail: 0 },
      grapple: { success: 0, fail: 0 },
      evade: { success: 0, fail: 0 },
    },
    favoredKimarite: [],
    weakAgainstStyles: [],
    combatProfile: {
      archetype: "hybrid" as CombatArchetype,
      familyPreferences: { push: 25, belt: 25, trick: 25, speed: 25 },
      preferredGrip: "none",
      preferredGripDepth: "standard",
      statModifiers: {},
      counterFamily: "push",
      archetypeBehavior: {
        tachiaiSpeedBonus: 0,
        lateralMovementBonus: 0,
        edgeEscapeBonus: 0,
        beltTorqueBonus: 0,
        pushVelocityBonus: 0,
      },
    },
  } as Rikishi;

  return mergeFixture<Rikishi>(base, mergedRikishiOverrides);
}

// ── Heya ───────────────────────────────────────────────────────────────────

export function makeMockHeya(id: string, overrides: Partial<Heya> = {}): Heya {
  return {
    id,
    name: `Heya-${id}`,
    rikishiIds: [],
    staffIds: [],
    funds: 5_000_000,
    reputation: 50,
    scandalScore: 0,
    governanceStatus: "good_standing",
    politicalCapital: 50,
    koenkaiBand: "moderate",
    facilities: { training: 50, recovery: 50, nutrition: 50 },
    riskIndicators: { financial: false, welfare: false, governance: false, rivalry: false },
    ...overrides,
  } as Heya;
}

// ── Oyakata ────────────────────────────────────────────────────────────────

export function mockOyakata(
  id: string,
  overrides: FixtureOverrides<Oyakata> = {}
): Oyakata {
  const base = {
    id,
    heyaId: `heya-${id}`,
    name: `Oyakata ${id}`,
    shikona: `Ex-Rikishi ${id}`,
    age: 50,
    archetype: "traditionalist",
    traits: { ambition: 50, patience: 50, risk: 50, tradition: 50, compassion: 50 },
    yearsInCharge: 5,
    successionReadiness: "stable",
  } as Oyakata;

  return mergeFixture<Oyakata>(base, overrides);
}

/** Canonical compact retired-rikishi archive entry — the full honest shape
 * production writes at archival time. Sparse-literal probes that omitted the
 * career aggregates were testing states production never produces. */
export function mockRetiredSummary(
  id: string,
  overrides: FixtureOverrides<RetiredRikishiSummary> = {}
): RetiredRikishiSummary {
  const base = {
    id,
    shikona: `Retired ${id}`,
    birthYear: 1970,
    heyaId: "h1",
    careerWins: 300,
    careerLosses: 200,
    yushoCount: 1,
    junYushoCount: 2,
    sanshoCount: 3,
    kinboshiCount: 1,
    totalEarnings: 1000000,
    peakRank: "maegashira",
    peakRankYear: 2000,
    peakDivision: "makuuchi",
    retirementYear: 2010,
    retirementReason: "age",
    isRetired: true,
    isSummary: true,
    yearlyAggregates: [],
  } as RetiredRikishiSummary;
  return mergeFixture<RetiredRikishiSummary>(base, overrides);
}

// ── WorldState ─────────────────────────────────────────────────────────────

/**
 * Test-only override surface. Production WorldState exposes only the nested
 * history segment; the extra flat keys here are migration conveniences for
 * older test literals and are folded into world.history by this chokepoint —
 * they never exist on the returned world.
 */
export type MockWorldOverrides = Omit<Partial<WorldState>, "history" | "training"> & {
  history?: Partial<WorldState["history"]> | BashoResult[];
  historyIndex?: WorldState["history"]["historyIndex"];
  hallOfFame?: WorldState["history"]["hallOfFame"];
  awardLog?: WorldState["history"]["awardLog"];
  almanacSnapshots?: WorldState["history"]["almanacSnapshots"];
  records?: WorldState["history"]["records"];
  globalKimariteStats?: WorldState["history"]["globalKimariteStats"];
  allTimeKimariteStats?: WorldState["history"]["allTimeKimariteStats"];
  objectivesState?: WorldState["history"]["objectivesState"];
  achievements?: WorldState["history"]["achievements"];
  training?: Partial<WorldState["training"]>;
  trainingState?: WorldState["training"]["heyaStates"];
  sparringPairs?: WorldState["training"]["sparringPairs"];
  bashoNpcPosture?: WorldState["training"]["bashoNpcPosture"];
  customKeshoConfigs?: WorldState["training"]["customKeshoConfigs"];
  currentBasho?: WorldState["competition"]["basho"];
  yokozunaVacancyStreak?: WorldState["competition"]["yokozunaVacancyStreak"];
  ozekiKadoban?: WorldState["competition"]["ozekiKadoban"];
  lastBoutResult?: WorldState["competition"]["lastBoutResult"];
  boutTactics?: WorldState["competition"]["boutTactics"];
  matchmakingOverride?: WorldState["competition"]["matchmakingOverride"];
  globalCup?: WorldState["competition"]["globalCup"];
  attendanceState?: WorldState["competition"]["attendanceState"];
  pendingExhibitions?: WorldState["competition"]["pendingExhibitions"];
  pendingCrisis?: WorldState["decisions"]["pendingCrisis"];
  pendingDecisions?: WorldState["decisions"]["pendingDecisions"];
  resolvedDecisionIds?: WorldState["decisions"]["resolvedDecisionIds"];
  pendingRikishiRequests?: WorldState["decisions"]["pendingRikishiRequests"];
  pendingDegeikoInvites?: WorldState["decisions"]["pendingDegeikoInvites"];
  events?: WorldState["narrative"]["events"];
  activeChains?: WorldState["narrative"]["activeChains"];
  chainCooldowns?: WorldState["narrative"]["chainCooldowns"];
  chronicle?: WorldState["narrative"]["chronicle"];
  rivalriesState?: WorldState["narrative"]["rivalriesState"];
  culture?: WorldState["narrative"]["culture"];
  currentBashoName?: WorldState["competition"]["bashoName"];
  currentBanzuke?: WorldState["competition"]["banzuke"];
};

function historyFromOverrides(overrides: MockWorldOverrides): WorldState["history"] {
  const {
    history: historyOverride,
    historyIndex,
    hallOfFame,
    awardLog,
    almanacSnapshots,
    records,
    globalKimariteStats,
    allTimeKimariteStats,
    objectivesState,
    achievements,
  } = overrides;
  const nested: Partial<WorldState["history"]> = Array.isArray(historyOverride)
    ? { ledger: historyOverride }
    : { ...(historyOverride ?? {}) };
  if (historyIndex !== undefined) nested.historyIndex = historyIndex;
  if (hallOfFame !== undefined) nested.hallOfFame = hallOfFame;
  if (awardLog !== undefined) nested.awardLog = awardLog;
  if (almanacSnapshots !== undefined) nested.almanacSnapshots = almanacSnapshots;
  if (records !== undefined) nested.records = records;
  if (globalKimariteStats !== undefined) nested.globalKimariteStats = globalKimariteStats;
  if (allTimeKimariteStats !== undefined) nested.allTimeKimariteStats = allTimeKimariteStats;
  if (objectivesState !== undefined) nested.objectivesState = objectivesState;
  if (achievements !== undefined) nested.achievements = achievements;
  return {
    ledger: [],
    records: {
      allTime: {
        careerWins: [],
        makuuchiWins: [],
        yusho: [],
        consecutiveYusho: [],
        kinboshi: [],
        careerBouts: [],
        makuuchiBouts: [],
        consecutiveAppearances: [],
        kinboshiConceded: [],
        oldestMakuuchiKachiKoshi: [],
        mostWinsInYear: [],
      },
      active: {
        careerWins: [],
        makuuchiWins: [],
        yusho: [],
        consecutiveYusho: [],
        kinboshi: [],
        careerBouts: [],
        makuuchiBouts: [],
        consecutiveAppearances: [],
        kinboshiConceded: [],
        oldestMakuuchiKachiKoshi: [],
        mostWinsInYear: [],
      },
    },
    globalKimariteStats: {},
    ...nested,
  };
}

function trainingFromOverrides(overrides: MockWorldOverrides): WorldState["training"] {
  const nested: Partial<WorldState["training"]> = { ...(overrides.training ?? {}) };
  if (overrides.trainingState !== undefined) nested.heyaStates = overrides.trainingState;
  if (overrides.sparringPairs !== undefined) nested.sparringPairs = overrides.sparringPairs;
  if (overrides.bashoNpcPosture !== undefined) nested.bashoNpcPosture = overrides.bashoNpcPosture;
  if (overrides.customKeshoConfigs !== undefined)
    nested.customKeshoConfigs = overrides.customKeshoConfigs;
  return {
    heyaStates: new Map(),
    ...nested,
  };
}

function competitionFromOverrides(overrides: MockWorldOverrides): WorldState["competition"] {
  const nested: Partial<WorldState["competition"]> = { ...(overrides.competition ?? {}) };
  if (overrides.currentBasho !== undefined) nested.basho = overrides.currentBasho;
  if (overrides.yokozunaVacancyStreak !== undefined)
    nested.yokozunaVacancyStreak = overrides.yokozunaVacancyStreak;
  if (overrides.ozekiKadoban !== undefined) nested.ozekiKadoban = overrides.ozekiKadoban;
  if (overrides.lastBoutResult !== undefined) nested.lastBoutResult = overrides.lastBoutResult;
  if (overrides.boutTactics !== undefined) nested.boutTactics = overrides.boutTactics;
  if (overrides.matchmakingOverride !== undefined)
    nested.matchmakingOverride = overrides.matchmakingOverride;
  if (overrides.globalCup !== undefined) nested.globalCup = overrides.globalCup;
  if (overrides.attendanceState !== undefined) nested.attendanceState = overrides.attendanceState;
  if (overrides.pendingExhibitions !== undefined)
    nested.pendingExhibitions = overrides.pendingExhibitions;
  if (overrides.currentBashoName !== undefined) nested.bashoName = overrides.currentBashoName;
  if (overrides.currentBanzuke !== undefined) nested.banzuke = overrides.currentBanzuke;
  return nested;
}

function narrativeFromOverrides(overrides: MockWorldOverrides): WorldState["narrative"] {
  const nested = {
    events: { version: "1.0.0" as const, log: [], dedupe: {} },
    ...(overrides.narrative ?? {}),
  } as WorldState["narrative"];
  if (overrides.events !== undefined) nested.events = overrides.events;
  if (overrides.activeChains !== undefined) nested.activeChains = overrides.activeChains;
  if (overrides.chainCooldowns !== undefined) nested.chainCooldowns = overrides.chainCooldowns;
  if (overrides.chronicle !== undefined) nested.chronicle = overrides.chronicle;
  if (overrides.rivalriesState !== undefined) nested.rivalriesState = overrides.rivalriesState;
  if (overrides.culture !== undefined) nested.culture = overrides.culture;
  return nested;
}

function decisionsFromOverrides(overrides: MockWorldOverrides): WorldState["decisions"] {
  const nested: Record<string, unknown> = { ...(overrides.decisions ?? {}) };
  if (overrides.pendingCrisis !== undefined) nested.pendingCrisis = overrides.pendingCrisis;
  if (overrides.pendingDecisions !== undefined)
    nested.pendingDecisions = overrides.pendingDecisions;
  if (overrides.resolvedDecisionIds !== undefined)
    nested.resolvedDecisionIds = overrides.resolvedDecisionIds;
  if (overrides.pendingRikishiRequests !== undefined)
    nested.pendingRikishiRequests = overrides.pendingRikishiRequests;
  if (overrides.pendingDegeikoInvites !== undefined)
    nested.pendingDegeikoInvites = overrides.pendingDegeikoInvites;
  return nested as WorldState["decisions"];
}

export function makeMockWorld(overrides: MockWorldOverrides = {}): WorldState {
  const {
    history: _historyOverride,
    historyIndex: _historyIndex,
    hallOfFame: _hallOfFame,
    awardLog: _awardLog,
    almanacSnapshots: _almanacSnapshots,
    records: _records,
    globalKimariteStats: _globalKimariteStats,
    allTimeKimariteStats: _allTimeKimariteStats,
    objectivesState: _objectivesState,
    achievements: _achievements,
    training: _trainingOverride,
    trainingState: _trainingState,
    sparringPairs: _sparringPairs,
    bashoNpcPosture: _bashoNpcPosture,
    customKeshoConfigs: _customKeshoConfigs,
    competition: _competitionOverride,
    currentBashoName: _currentBashoName,
    currentBanzuke: _currentBanzuke,
    currentBasho: _currentBasho,
    yokozunaVacancyStreak: _yokozunaVacancyStreak,
    ozekiKadoban: _ozekiKadoban,
    lastBoutResult: _lastBoutResult,
    boutTactics: _boutTactics,
    matchmakingOverride: _matchmakingOverride,
    globalCup: _globalCup,
    attendanceState: _attendanceState,
    pendingExhibitions: _pendingExhibitions,
    pendingCrisis: _pendingCrisis,
    pendingDecisions: _pendingDecisions,
    resolvedDecisionIds: _resolvedDecisionIds,
    pendingRikishiRequests: _pendingRikishiRequests,
    pendingDegeikoInvites: _pendingDegeikoInvites,
    decisions: _decisionsOverride,
    narrative: _narrativeOverride,
    events: _events,
    activeChains: _activeChains,
    chainCooldowns: _chainCooldowns,
    chronicle: _chronicle,
    rivalriesState: _rivalriesState,
    culture: _culture,
    ...worldOverrides
  } = overrides;
  const seed = overrides.seed || "test-seed";
  const rikishiMap = overrides.rikishi || new Map();
  // The engine derives the active roster from `activeRikishiIds` (a perf optimization),
  // so keep it in sync — including for rikishi added via `world.rikishi.set(...)` after
  // construction. Retired rikishi are excluded, matching production's "active = not retired".
  const activeRikishiIds =
    overrides.activeRikishiIds ||
    new Set(
      Array.from(rikishiMap.entries())
        .filter(([, r]) => !(r as Rikishi | undefined)?.isRetired)
        .map(([k]) => k)
    );
  if (!(rikishiMap as { __activeSyncPatched?: boolean }).__activeSyncPatched) {
    const baseSet = rikishiMap.set.bind(rikishiMap);
    rikishiMap.set = (k: string, v: Rikishi) => {
      if (v && !v.isRetired) activeRikishiIds.add(k);
      else activeRikishiIds.delete(k);
      return baseSet(k, v);
    };
    (rikishiMap as { __activeSyncPatched?: boolean }).__activeSyncPatched = true;
  }
  return {
    rikishi: rikishiMap,
    historicalRikishi: new Map(),
    activeRikishiIds,
    heyas: new Map(),
    staff: new Map(),
    oyakata: new Map(),
    year: DEFAULT_START_YEAR,
    week: 1,
    dayIndexGlobal: 0,
    id: "world-test",
    seed,
    cyclePhase: "interim",
    runtime: {},
    recruitment: {},
    economy: {},
    settings: { archiveMode: "standard" },
    rng: new SeededRNG(seed),
    meta: { tone: "classic", drift: {} },
    ...worldOverrides,
    history: historyFromOverrides(overrides),
    training: trainingFromOverrides(overrides),
    competition: competitionFromOverrides(overrides),
    narrative: narrativeFromOverrides(overrides),
    decisions: decisionsFromOverrides(overrides),
  } as WorldState;
}

// ── BashoState ─────────────────────────────────────────────────────────────

export function makeMockBasho(overrides: Partial<BashoState> = {}): BashoState {
  return {
    id: "test-basho",
    year: DEFAULT_START_YEAR,
    bashoNumber: 1,
    bashoName: "hatsu",
    day: 1,
    matches: [],
    standings: new Map(),
    isActive: true,
    ...overrides,
  } as BashoState;
}

// ── Kesho-Mawashi / Heya Brand Identity ────────────────────────────────────

export function mockHeyaBrandIdentity(
  id: string,
  overrides: Partial<HeyaBrandIdentity> = {}
): HeyaBrandIdentity {
  const rng = new SeededRNG(id);

  return {
    id: `brand-${id}`,
    heyaId: id,
    primaryColor: rng.pick(["#1a365d", "#744210", "#276749", "#742a2a", "#2d3748"]),
    secondaryColor: rng.pick(["#2c5282", "#975a16", "#2f855a", "#9b2c2c", "#4a5568"]),
    accentColor: rng.pick(["#d69e2e", "#ecc94b", "#f6ad55", "#fc8181", "#90cdf4"]),
    crestMotif: rng.pick([
      "sakura",
      "pine",
      "waves",
      "mountain",
      "rising_sun",
    ]) as HeyaBrandIdentity["crestMotif"],
    crestStyle: rng.pick([
      "circular",
      "shield",
      "diamond",
      "oval",
      "square",
    ]) as HeyaBrandIdentity["crestStyle"],
    traditionLevel: 0.5 + rng.next() * 0.5, // 0.5-1.0
    createdAt: { year: DEFAULT_START_YEAR, basho: "hatsu" },
    ...overrides,
  };
}

export function mockHeyaWithBrand(
  id: string,
  overrides: Partial<Heya> = {}
): { heya: Heya; brand: HeyaBrandIdentity } {
  const brand = mockHeyaBrandIdentity(id);
  const heya = makeMockHeya(id, {
    brandIdentityId: brand.id,
    ...overrides,
  });

  return { heya, brand };
}

export function mockKeshoMawashi(overrides: Partial<KeshoMawashi> = {}): KeshoMawashi {
  const rikishiId = overrides.rikishiId || "test-rikishi";
  return {
    id: `mawashi-${rikishiId}`,
    rikishiId,
    heyaBrandId: "brand-test",
    createdAt: overrides.createdAt || { year: DEFAULT_START_YEAR, basho: "hatsu" },
    tier: (overrides.tier as KeshoMawashi["tier"]) || "juryo",
    origin: (overrides.origin as KeshoMawashi["origin"]) || "traditional",
    basePattern: (overrides.basePattern as KeshoMawashi["basePattern"]) || "striped",
    primaryColor: overrides.primaryColor || "#1a365d",
    secondaryColor: overrides.secondaryColor || "#2c5282",
    accentColor: overrides.accentColor || "#d69e2e",
    goldThreadDensity: overrides.goldThreadDensity ?? 0.3,
    borderStyle: "simple",
    embroideryStyle: "satin",
    mainSymbol: overrides.mainSymbol || {
      type: "motif",
      value: "dragon",
      position: "center",
      size: "large",
      prominence: 0.8,
    },
    description: overrides.description || "An elegant ceremonial apron",
    ...overrides,
  } as KeshoMawashi;
}

export function mockYokozunaTsuna(overrides: Partial<YokozunaTsuna> = {}): YokozunaTsuna {
  return {
    rikishiId: overrides.rikishiId || "test-rikishi",
    conferredAt: overrides.conferredAt || { year: DEFAULT_START_YEAR, basho: "hatsu" },
    style: (overrides.style as YokozunaTsuna["style"]) || "traditional",
    ropeColor: (overrides.ropeColor as YokozunaTsuna["ropeColor"]) || "gold_accented",
    paperTassels: overrides.paperTassels ?? 5,
    displayedOnProfile: overrides.displayedOnProfile ?? true,
    isRetired: overrides.isRetired ?? false,
    ...overrides,
  } as YokozunaTsuna;
}

export function mockRikishiWithKesho(
  id: string,
  tier: KeshoMawashi["tier"] = "juryo",
  overrides: Partial<Rikishi> = {}
): Rikishi {
  const rikishi = mockRikishi(id, {
    rank:
      tier === "yokozuna"
        ? "yokozuna"
        : tier === "sanyaku"
          ? "sekiwake"
          : tier === "makuuchi"
            ? "maegashira"
            : "juryo",
    rankNumber: 1,
    division: tier === "juryo" ? "juryo" : "makuuchi",
    ...overrides,
  });

  (rikishi as Rikishi & { keshoMawashi: KeshoMawashi }).keshoMawashi = mockKeshoMawashi({
    rikishiId: id,
    tier,
  });

  return rikishi as Rikishi & { keshoMawashi: KeshoMawashi };
}

export function makeMockWorldWithBrands(
  heyaCount: number = 5,
  overrides: Partial<WorldState> = {}
): WorldState & { heyaBrandIdentities: Map<Id, HeyaBrandIdentity> } {
  const world = makeMockWorld(overrides);
  const heyaBrandIdentities = new Map<Id, HeyaBrandIdentity>();

  for (let i = 0; i < heyaCount; i++) {
    const { heya, brand } = mockHeyaWithBrand(`heya-${i + 1}`);
    world.heyas.set(heya.id, heya);
    heyaBrandIdentities.set(brand.id, brand);
  }

  return {
    ...world,
    heyaBrandIdentities,
  } as WorldState & { heyaBrandIdentities: Map<Id, HeyaBrandIdentity> };
}

/**
 * Canonical NPC perception snapshot — complete banded fixture mirroring the
 * shape the weekly NPC AI consumes. Lifted from npcAIWorkers' local factory
 * during the honest-fixture consolidation.
 */
export function mockPerceptionSnapshot(
  overrides: Partial<PerceptionSnapshot> = {}
): PerceptionSnapshot {
  return {
    heyaId: "h1",
    heyaName: "Test Heya",
    generatedAtWeek: 1,
    generatedAtYear: 2025,
    statureBand: "established",
    prestigeBand: "respected",
    runwayBand: "comfortable",
    koenkaiBand: "moderate",
    welfareRiskBand: "safe",
    complianceState: "compliant",
    governancePressureBand: "none",
    stableMediaHeatBand: "cold",
    rivalryPressureBand: "dormant",
    rosterStrengthBand: "competitive",
    rosterSize: 5,
    moraleBand: "neutral",
    rikishiPerceptions: [],
    alignmentScore: 100,
    styleBias: "neutral",
    ...overrides,
  };
}

export function mockRikishiPerception(
  overrides: Partial<RikishiPerception> = {}
): RikishiPerception {
  return {
    rikishiId: "r1",
    shikona: "Test Rikishi",
    rank: "maegashira",
    style: "oshi",
    healthBand: "good",
    mediaHeatBand: "cold",
    momentum: "steady",
    ageBand: "prime",
    experienceBand: "veteran",
    weightBand: "solid",
    heightBand: "average",
    ...overrides,
  };
}

/**
 * Canonical talent-pool world state — complete versioned fixture with all
 * three pools populated. Lifted from the duplicated local factories in
 * talentPoolScouting/phase5Depth during the honest-fixture consolidation.
 */
export function mockTalentPoolState(
  candidates: Record<string, TalentCandidate> = {},
  pools: Partial<
    Record<TalentPoolType, { candidatesVisible: string[]; candidatesHidden: string[] }>
  > = {}
): TalentPoolWorldState {
  const makePool = (
    poolId: string,
    poolType: TalentPoolType
  ): TalentPoolWorldState["pools"][TalentPoolType] => ({
    poolId,
    poolType,
    refreshCadence: "monthly",
    populationCap: 20,
    hiddenReserveCap: 50,
    candidatesVisible: pools[poolType]?.candidatesVisible ?? [],
    candidatesHidden: pools[poolType]?.candidatesHidden ?? [],
    lastRefreshWeek: 1,
    scarcityBand: "normal",
    qualityBand: "normal",
  });
  return {
    version: "1.0.0",
    lastYearlyRefreshYear: 2025,
    candidates,
    pools: {
      high_school: makePool("hs", "high_school"),
      university: makePool("uni", "university"),
      foreign: makePool("foreign", "foreign"),
    },
  };
}

/**
 * scriptedRng — a SeededRNG test double whose `next()` returns the given
 * values in order, then repeats the final value. Use when a test must force
 * a specific branch of rng-driven logic (injury severity tiers, weighted
 * picks) rather than merely needing determinism — prefer a real
 * `new SeededRNG(seed)` whenever any sequence will do.
 *
 * SEAM-CAST DOCUMENTATION: the single `as unknown as SeededRNG` below is the
 * sanctioned seam — the double implements only the surface the system under
 * test consumes (`next`, plus `nextInt`/`fork` derived from it), not the full
 * class. Centralized here so individual tests never carry the cast.
 */
export function scriptedRng(values: number[], opts: { intValues?: number[] } = {}): SeededRNG {
  if (values.length === 0) throw new Error("scriptedRng requires at least one value");
  let idx = 0;
  const next = (): number => {
    const v = values[Math.min(idx, values.length - 1)];
    idx += 1;
    return v;
  };
  // When intValues is supplied, int() is scripted directly on its own cursor —
  // the axis name-picker/index-selection tests script. Otherwise int() keeps
  // the faithful production derivation from next().
  let intIdx = 0;
  const intScripted = opts.intValues
    ? (): number => {
        const vals = opts.intValues as number[];
        const v = vals[Math.min(intIdx, vals.length - 1)];
        intIdx += 1;
        return v;
      }
    : undefined;
  let uuidCounter = 0;
  const double = {
    seed: "scripted",
    next,
    int: intScripted ?? ((min: number, max: number): number =>
      Math.floor(next() * (max - min + 1)) + min),
    bool: (p: number = 0.5): boolean => next() < p,
    pick: <T>(arr: T[]): T => arr[Math.floor(next() * arr.length)],
    shuffle: <T>(arr: T[]): T[] => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    },
    uuid: (prefix: string): string => {
      uuidCounter += 1;
      return `${prefix}-scripted-${uuidCounter}`;
    },
  };
  return double as unknown as SeededRNG;
}

/**
 * makePhysicalBody — canonical honest PhysicalBody with neutral sparring
 * defaults. Every key required by the physics interface is present.
 */
export function makePhysicalBody(
  overrides: Partial<PhysicalBody> = {}
): PhysicalBody {
  return {
    x: 0,
    z: 0,
    facingAngle: 0,
    mass: 130,
    cogHeight: 1.0,
    cogOffset: 0,
    forwardLean: 0,
    stepPhase: 0,
    stepParity: 0,
    stepLastX: null,
    footSpread: 0.5,
    leadingFootX: 0,
    velocityX: 0,
    velocityZ: 0,
    isFalling: false,
    boutFatigue: 0,
    ...overrides,
  };
}

/**
 * makeEngineStateV2 — canonical honest bout-physics state. Defaults to the
 * simplest real phase (`approach`) with two neutral bodies and no grips;
 * override whatever the physics step under test actually reads.
 */
export function makeEngineStateV2(
  overrides: FixtureOverrides<EngineStateV2> = {}
): EngineStateV2 {
  const base: EngineStateV2 = {
    tick: 0,
    phase: { tag: "approach" },
    east: makePhysicalBody(),
    west: makePhysicalBody(),
    grappleState: {
      east: { rightHand: "outside", leftHand: "outside", depth: "standard" },
      west: { rightHand: "outside", leftHand: "outside", depth: "standard" },
      gripAdvantage: "neutral",
    },
    tachiaiWinner: "east",
    momentumScore: 0,
    prevDominantSide: null,
    inBoutInjury: null,
  };
  return mergeFixture<EngineStateV2>(base, overrides);
}

/** makePushBattleState — canonical neutral push-battle state (all zeros). */
export function makePushBattleState(
  overrides: Partial<PushBattleState> = {}
): PushBattleState {
  return {
    contestLine: 0,
    eastForce: 0,
    westForce: 0,
    eastLeadFoot: 0,
    westLeadFoot: 0,
    eastMomentum: 0,
    westMomentum: 0,
    eastLateral: 0,
    westLateral: 0,
    eastLateralMomentum: 0,
    westLateralMomentum: 0,
    eastDriveCommitment: 0,
    westDriveCommitment: 0,
    ...overrides,
  };
}

/** makeBeltBattleState — canonical neutral belt-battle state (fresh standard grips, zero torque). */
export function makeBeltBattleState(
  overrides: Partial<BeltBattleState> = {}
): BeltBattleState {
  const freshGrip = (): HandGrip => ({
    armReach: 0.08,
    isInside: false,
    leverArm: 0.24,
    gripStrength: 1,
    isBlocked: false,
  });
  return {
    eastLeft: freshGrip(),
    eastRight: freshGrip(),
    westLeft: freshGrip(),
    westRight: freshGrip(),
    eastGripClass: "outside",
    westGripClass: "outside",
    eastDepth: "standard",
    westDepth: "standard",
    torqueEast: 0,
    torqueWest: 0,
    eastAngularAuthority: 0,
    westAngularAuthority: 0,
    ...overrides,
  };
}

/** makeEdgeCrisisState — canonical neutral edge-crisis state (west defender at the rope). */
export function makeEdgeCrisisState(
  overrides: Partial<EdgeCrisisState> = {}
): EdgeCrisisState {
  return {
    side: "west",
    tawaraToePosition: 0,
    escapeAngle: 0,
    escapeForceAvailable: 50,
    opponentPressureX: 50,
    opponentPressureZ: 0,
    ticksInCrisis: 0,
    escaped: false,
    ...overrides,
  };
}

/** Canonical MediaState factory — complete production shape, overridable. */
export function makeMediaState(
  overrides: Partial<import("@/engine/types/media").MediaState> = {}
): import("@/engine/types/media").MediaState {
  return {
    version: "1",
    headlineSeq: 0,
    headlines: [],
    mediaHeat: {},
    heyaPressure: {},
    bashoStreaks: {},
    streakHeadlinesFired: {},
    promoWatchFired: {},
    retirementWatchFired: {},
    titleRaceDayFired: {},
    injuryWithdrawalFired: {},
    mediaHeatHistory: {},
    absenceAnnouncements: [],
    ...overrides,
  };
}
