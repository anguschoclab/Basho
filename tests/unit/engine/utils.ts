/**
 * Engine test utilities.
 * Use for engine tests needing flat stat overrides. Functions: mockRikishi, makeMockWorld, makeMockBasho.
 * Do not mix with `MockFactory.ts` in the same file. Pick one and stick with it.
 */
import type { Rikishi, RikishiStats } from "@/engine/types/rikishi";
import type { CombatArchetype } from "@/engine/types/combat";

type Style = "oshi" | "yotsu" | "hybrid";
import type { WorldState } from "@/engine/types/world";
import type { BashoResult, BashoState } from "@/engine/types/basho";
import type { Heya } from "@/engine/types/heya";
import type { HeyaBrandIdentity, KeshoMawashi, YokozunaTsuna } from "@/engine/types/keshoMawashi";
import { SeededRNG } from "@/engine/core/rng";
import type { Id } from "@/engine/types/common";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";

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

export function mockRikishi(
  id: string,
  overrides: Partial<Rikishi> & FlatStatOverrides = {}
): Rikishi {
  const { stats: statsOverride, ...flatOverrides } = overrides;
  const power = flatOverrides.power ?? statsOverride?.power ?? 50;
  const speed = flatOverrides.speed ?? statsOverride?.speed ?? 50;
  const balance = flatOverrides.balance ?? statsOverride?.balance ?? 50;
  const technique = flatOverrides.technique ?? statsOverride?.technique ?? 50;
  const aggression = flatOverrides.aggression ?? 50;
  const mental = flatOverrides.mental ?? statsOverride?.mental ?? 50;
  const experience = flatOverrides.experience ?? 50;
  const stamina = flatOverrides.stamina ?? statsOverride?.stamina ?? 100;
  const adaptability = flatOverrides.adaptability ?? statsOverride?.adaptability ?? 50;

  return {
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
    archetype: "hybrid" as CombatArchetype,
    momentum: 0,
    fatigue: 0,
    injured: false,
    injuryWeeksRemaining: 0,
    birthYear: 1995,
    h2h: {},
    personalityTraits: [],
    condition: 90,
    motivation: 50,
    stats: {
      power,
      speed,
      technique,
      balance,
      weight: 140,
      stamina,
      mental,
      adaptability,
      experience,
      aggression,
      achievements: {
        kinboshiEarned: 0,
        ginboshiEarned: 0,
        kinboshiConceded: 0,
        ginboshiConceded: 0,
        mochikyukinPoints: 0,
        specialPrizes: { shukunSho: 0, kantoSho: 0, ginoSho: 0 },
      },
      ...statsOverride,
    } as RikishiStats,
    careerWins: 20,
    careerLosses: 10,
    favoredKimarite: [],
    weakAgainstStyles: [],
    combatProfile: {
      archetype: "all_rounder" as CombatArchetype,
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
    ...flatOverrides,
  } as Rikishi;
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
    koenkaiBand: "bronze",
    facilities: { training: 50, recovery: 50, nutrition: 50 },
    riskIndicators: { financial: false, welfare: false, governance: false },
    ...overrides,
  } as Heya;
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
    events: { version: "1.0.0", log: [], dedupe: {} },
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
  return {
    rikishiId: overrides.rikishiId || "test-rikishi",
    createdAt: overrides.createdAt || { year: DEFAULT_START_YEAR, basho: "hatsu", tier: "juryo" },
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
