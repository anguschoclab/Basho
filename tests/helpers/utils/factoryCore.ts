import type { Rikishi, RikishiStats } from "@/engine/types/rikishi";
import type { Heya } from "@/engine/types/heya";
import type { WorldState } from "@/engine/types/world";
import type { MediaState } from "@/engine/types/media";
import type { BashoResult, BashoState, BoutResult, MatchSchedule } from "@/engine/types/basho";
import type { EngineEvent } from "@/engine/types/events";
import type { CareerSnapshot } from "@/engine/types/history";
import type { AcademyStaff, YouthProspect } from "@/engine/types/academy";
import type { Koenkai, Sponsor, SponsorPool, SponsorRelationship } from "@/engine/types/sponsors";
import type { Staff } from "@/engine/types/staff";
import type { TalentCandidate, TalentPoolType, TalentPoolWorldState } from "@/engine/types/talent";
import type { RetiredRikishiSummary } from "@/engine/types/history";
import type { EngineStateV2, PhysicalBody, PushBattleState, BeltBattleState, EdgeCrisisState, HandGrip } from "@/engine/types/combat-spatial";
import type { PerceptionSnapshot, RikishiPerception } from "@/engine/npc/perception";
import type { HeyaBrandIdentity, KeshoMawashi, YokozunaTsuna } from "@/engine/types/keshoMawashi";
import { SeededRNG } from "@/engine/core/rng";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Id } from "@/engine/types/common";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";
import { mergeFixture, type FixtureOverrides } from "@tests/helpers/utils/fixtureOverrides";

/**
 * Canonical unified factory core — the migration TARGET for test fixtures.
 *
 * The unified default profile is the deliberate per-field choice documented
 * in docs/audit/test-factory-architecture-decision.md: production-shaped
 * neutral values (hybrid archetype 25/25/25/25, stamina 100 un-fatigued,
 * condition 100 unimpaired, motivation 50 neutral, zeroed career record,
 * no basho state). Neither legacy facade (MockFactory.createRikishi,
 * tests/unit/engine/utils.ts mockRikishi) matches it exactly — they remain
 * behavior-preserved during the consumer-migration program with their own
 * characterization pins, and are deleted when migration completes.
 *
 * Consumer-migration rule: tests that depended on a legacy default write
 * that value explicitly as an override when moving to this core — the
 * test's actual requirement becomes visible, which is the honesty upgrade.
 */

function baseStats(): RikishiStats {
  return {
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
  };
}

/**
 * Construct a type-complete Rikishi on the unified default profile, with
 * `mergeFixture` deep-merge override algebra throughout: nested partial
 * overrides compose with sibling defaults, arrays/class instances replace,
 * explicit `undefined` clears.
 */
export function createRikishiFixture(
  id: string,
  overrides: FixtureOverrides<Rikishi> = {}
): Rikishi {
  const stats = baseStats();

  const base = {
    id,
    shikona: `Rikishi ${id}`,
    heyaId: `heya_${id}`,
    nationality: "Japan",
    birthYear: 2000,
    height: 180,
    weight: 140,
    momentum: 0,
    fatigue: 0,
    injured: false,
    injuryWeeksRemaining: 0,
    isKyujo: false,
    style: "oshi",
    combatProfile: {
      archetype: "hybrid",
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
    archetypeEvidence: {
      push: { success: 0, fail: 0 },
      grapple: { success: 0, fail: 0 },
      evade: { success: 0, fail: 0 },
    },
    division: "makuuchi",
    rank: "maegashira",
    rankNumber: 1,
    side: "east",
    careerWins: 0,
    careerLosses: 0,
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
    milestones: [],
    heyaHistory: [],
    lineage: {},
    h2h: {},
    history: [],
    favoredKimarite: [],
    weakAgainstStyles: [],
    stats,
    personalityTraits: [],
    condition: 100,
    motivation: 50,
    behavior: { discipline: 50, mediaSavvy: 50, stress: 0 },
  } as Rikishi;

  // Potential ceiling embeds the PRE-OVERRIDE base stats — user stat
  // overrides never reach it (current behavior in both legacy facades,
  // preserved deliberately: the ceiling is a property of the body, not
  // of the test's current-stat scenario).
  type RikishiPotentialShape = NonNullable<Rikishi["potential"]>;
  const basePotential: RikishiPotentialShape = {
    stats,
    heightCm: 180,
    weightKg: 140,
    developmentSpeed: 1,
    peakAgeOffset: 0,
    ceilingFraction: 1,
    profile: "standard",
  };
  const withPotential =
    overrides.potential === undefined
      ? overrides
      : {
          ...overrides,
          potential: mergeFixture<RikishiPotentialShape>(basePotential, overrides.potential),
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
  const mergedOverrides =
    withPotential.economics === undefined
      ? withPotential
      : {
          ...withPotential,
          economics: mergeFixture<RikishiEconomicsShape>(baseEconomics, withPotential.economics),
        };

  return mergeFixture<Rikishi>(base, mergedOverrides);
}

/**
 * Construct a type-complete Heya on the unified neutral profile.
 *
 * Unified-default choices, evidence-grounded:
 * - facilities 50/50/50: production genesis stables land in the 25-50 range
 *   (genesisFacilityLevel scales 18+rosterTarget capped at HEYA_FACILITIES_DEFAULT),
 *   so mid-scale is the representative neutral. MockFactory's 10/10/10 is a
 *   low-end outlier; utils happened to match but for no principled reason.
 * - riskIndicators omits the optional welfare key, matching production
 *   (HeyaFactory writes exactly financial/governance/rivalry).
 * - All five band fields + oyakataId + prestige present — the type-incomplete
 *   dishonesty of utils.makeMockHeya (hidden by `as Heya`) is extinguished.
 *
 * mergeFixture deep-merge algebra throughout: nested partial overrides compose
 * with sibling defaults — the shallow-spread destruction behavior of
 * utils.makeMockHeya does NOT exist here.
 */
export function createHeyaFixture(
  id: string,
  overrides: FixtureOverrides<Heya> = {}
): Heya {
  const base = {
    id,
    name: `Heya ${id}`,
    oyakataId: `oyakata_${id}`,
    rikishiIds: [],
    staffIds: [],
    statureBand: "established",
    prestigeBand: "respected",
    facilitiesBand: "adequate",
    koenkaiBand: "moderate",
    runwayBand: "comfortable",
    reputation: 50,
    prestige: 50,
    funds: 5_000_000,
    scandalScore: 0,
    governanceStatus: "good_standing",
    politicalCapital: 50,
    facilities: { training: 50, recovery: 50, nutrition: 50 },
    riskIndicators: { financial: false, governance: false, rivalry: false },
    lineage: [],
    historicalYusho: 0,
  } as Heya;
  return mergeFixture<Heya>(base, overrides);
}

/**
 * The empty-but-present mediaState segment — the canonical restoration input
 * for tests whose subject requires headline/media machinery. Production
 * genesis does NOT initialize mediaState (it is lazy-built downstream), so
 * createWorldFixture omits it — but several engine paths no-op without it
 * (generateGovernanceHeadline, handleMediaEvent). MF-legacy carried it as a
 * convenience default; tests migrating off that facade write it explicitly:
 * `economy: { mediaState: emptyMediaState() }`.
 */
export function emptyMediaState(): MediaState {
  return {
    version: "1.0.0",
    heyaPressure: {},
    mediaHeat: {},
    headlines: [],
    bashoStreaks: {},
    streakHeadlinesFired: {},
    promoWatchFired: {},
    retirementWatchFired: {},
    titleRaceDayFired: {},
    injuryWithdrawalFired: {},
    mediaHeatHistory: {},
    absenceAnnouncements: [],
  };
}

// ── Oyakata builder ────────────────────────────────────────────────────────

/**
 * Construct a type-complete Oyakata on the neutral profile both legacy
 * facades shared. The pair diverged in two ways: heyaId derivation
 * (utils `heya-${id}` hyphenated vs MF `heya_${id}` underscored) and merge
 * algebra (utils already mergeFixture; MF shallow spread — a partial traits
 * override destroyed sibling defaults). The core adopts the utils shape on
 * both axes: mergeFixture is the established core algebra everywhere, and
 * utils-format heyaId makes the algebra-matching population fully
 * transparent. MF-side tests relying on the underscored derivation or on
 * shallow-spread traits replacement write those requirements explicitly.
 * Production generation (HeyaFactory/generateOyakata) is rng-driven with
 * generated names — neither legacy default is production-truthful, so the
 * neutral profile stands.
 */
export function createOyakataFixture(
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
    // Canonical 16-trait schema (C1) — plan-mandated neutral fixture default:
    // every trait 0.50, rivalrySensitivity 0.50, single typed quirk.
    traits: {
      riskTolerance: 0.5,
      patience: 0.5,
      pipelineBias: 0.5,
      starBias: 0.5,
      recoveryBias: 0.5,
      identityRigidity: 0.5,
      financeDiscipline: 0.5,
      facilityAmbition: 0.5,
      scoutingConfidence: 0.5,
      upsideChasing: 0.5,
      varianceAversion: 0.5,
      loyalty: 0.5,
      foreignSlotAggression: 0.5,
      dualCitizenPreference: 0.5,
      governanceDeference: 0.5,
      welfareSensitivity: 0.5,
    },
    rivalrySensitivity: 0.5,
    quirks: ["old_school_stickler"],
    mood: "content",
    yearsInCharge: 5,
    successionReadiness: "stable",
  } as Oyakata;
  return mergeFixture<Oyakata>(base, overrides);
}

// ── Basho builder ──────────────────────────────────────────────────────────

/**
 * Construct a type-complete BashoState on the production-aligned profile
 * (initializeBasho in generation/WorldFactory.ts): day AND currentDay both
 * set, kinboshiThisBasho ledger present. World-dependent production fields
 * (dohyoCondition, attendance, maezumo) are genuinely contextual — they stay
 * caller-supplied via overrides rather than invented here. The id is a fixed
 * deterministic string (production draws rng.uuid("BS"), which tests cannot
 * and should not replicate); tests correlating basho ids write them
 * explicitly. `mergeFixture` deep-merge algebra throughout, consistent with
 * the other core builders — nested plain objects compose, arrays/Maps/class
 * instances replace wholesale, explicit `undefined` clears.
 *
 * Legacy divergence being converged: utils.makeMockBasho defaulted id to
 * "test-basho", MockFactory.createBasho to "basho_default"; both omitted
 * currentDay and kinboshiThisBasho. The unified default adopts the utils
 * legacy id: production is agnostic (random uuid) and the utils-side
 * population is both larger (106 vs 72 files) and far heavier in
 * bout-physics consumers, whose rng stream is seeded from basho.id
 * (boutPhaseLoop.ts:314) — majority-legacy continuity minimizes the
 * restoration surface. MF-side tests depending on "basho_default" write
 * the id explicitly when migrating.
 */
export function createBashoFixture(overrides: FixtureOverrides<BashoState> = {}): BashoState {
  const base: BashoState = {
    id: "test-basho",
    year: DEFAULT_START_YEAR,
    bashoNumber: 1,
    bashoName: "hatsu",
    day: 1,
    currentDay: 1,
    matches: [],
    standings: new Map(),
    isActive: true,
    kinboshiThisBasho: {},
  };
  return mergeFixture<BashoState>(base, overrides);
}

// ── World builder ──────────────────────────────────────────────────────────

/**
 * Segmented world-overrides type — byte-identical to the type both legacy
 * facades export, so consumer migration is type-transparent. Flat convenience
 * keys (currentBasho, trainingState, events, …) are synthesized into the
 * nested competition/training/narrative/decisions/history segments.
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
  // Both legacies seed these defaults — ledger/records/globalKimariteStats
  // must EXIST even with no overrides (engine code reads ledger.length
  // unguarded). Hand-enumerated here rather than importing production's
  // createDefaultRecords: that module is vi.mock-ed by consumers, and a
  // mockable import makes fixture construction mock-dependent (the
  // SimulationRunner failure class). Verified deep-equal to the production
  // shape — if WorldRecords grows a board, grow it here too.
  const emptyBoards = () => ({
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
    fewestBashoToMakuuchi: [],
  });
  return {
    ledger: [],
    records: { allTime: emptyBoards(), active: emptyBoards() },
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
  };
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
  return nested;
}

/**
 * Construct a type-complete WorldState on the production-shaped structural
 * profile, measured against src/engine/generation/WorldFactory.ts:
 *
 * - cyclePhase "interim" — production genesis value (preflight walks
 *   interim → banzuke_reveal → pre_basho → active_basho). MockFactory's
 *   "pre_basho" is the legacy divergence, dropped.
 * - calendar present — production initializes it; utils' omission is the
 *   legacy divergence, dropped.
 * - NO live world.rng — production derives rng from world.seed everywhere
 *   (rngForWorld), and TrainingNarrative documents draining a mutable
 *   world.rng as a defect class. utils' inclusion is the divergence, dropped.
 *   Consumers that need one write it explicitly as an override.
 * - meta without a history key — production shape. MockFactory's
 *   meta.history convenience is the divergence, dropped.
 * - economy without the mediaState convenience — production genesis does not
 *   initialize mediaState (it is lazy-built downstream). MockFactory's
 *   inclusion is the divergence, dropped.
 *
 * Override algebra is the legacy shallow spread for top-level keys — both
 * facades agree on it, so convergence preserves it exactly — plus the shared
 * segmented channel synthesis and the activeRikishiIds sync patching.
 */
export function createWorldFixture(overrides: MockWorldOverrides = {}): WorldState {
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
    currentBasho: _currentBasho,
    currentBashoName: _currentBashoName,
    currentBanzuke: _currentBanzuke,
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
  const rikishi = overrides.rikishi ?? new Map<Id, Rikishi>();
  // The engine derives the active roster from `activeRikishiIds`; keep it
  // defined and in sync with the rikishi map (excluding retired), including
  // post-construction `.set(...)`.
  const activeRikishiIds =
    overrides.activeRikishiIds ??
    new Set(
      Array.from(rikishi.entries())
        .filter(([, r]) => !(r as Rikishi | undefined)?.isRetired)
        .map(([k]) => k)
    );
  if (!(rikishi as { __activeSyncPatched?: boolean }).__activeSyncPatched) {
    const baseSet = rikishi.set.bind(rikishi);
    rikishi.set = (k: Id, v: Rikishi) => {
      if (v && !v.isRetired) activeRikishiIds.add(k);
      else activeRikishiIds.delete(k);
      return baseSet(k, v);
    };
    (rikishi as { __activeSyncPatched?: boolean }).__activeSyncPatched = true;
  }
  // Production keeps the flat year/week fields and the calendar segment in
  // sync — a world at week 5 has calendar.currentWeek 5. Deriving both from
  // the same resolved values reproduces that consistency AND preserves the
  // utils-legacy behavior of flat week/year overrides (utils had no calendar,
  // so engine `calendar?.x ?? world.x` fallbacks read the flat fields; with
  // the production-shaped calendar present, only derivation keeps those
  // overrides effective). An explicit `calendar` override still wins
  // wholesale via the shallow spread below.
  const resolvedYear = overrides.year ?? DEFAULT_START_YEAR;
  const resolvedWeek = overrides.week ?? 1;
  return {
    id: "world-test",
    seed,
    year: resolvedYear,
    week: resolvedWeek,
    dayIndexGlobal: 0,
    cyclePhase: "interim",
    rikishi,
    activeRikishiIds,
    heyas: new Map(),
    oyakata: new Map(),
    staff: new Map(),
    runtime: {},
    recruitment: {},
    calendar: { year: resolvedYear, month: 1, currentDay: 1, currentWeek: resolvedWeek },
    historicalRikishi: new Map(),
    meta: { tone: "classic", drift: {} },
    settings: { archiveMode: "standard" },
    economy: {},
    ...worldOverrides,
    history: historyFromOverrides(overrides),
    training: trainingFromOverrides(overrides),
    competition: competitionFromOverrides(overrides),
    narrative: narrativeFromOverrides(overrides),
    decisions: decisionsFromOverrides(overrides),
  };
}



// ── Talent pool builder ────────────────────────────────────────────────────

/**
 * Construct a production-shaped TalentPoolWorldState — the unified
 * convergence of the hidden dual pair (MockFactory.createTalentPool /
 * utils.mockTalentPoolState), BOTH of which diverged from production in
 * every structural field. Production truth (createDefaultPoolState in
 * generation/TalentPoolStateService.ts): refreshCadence "yearly" (MF said
 * "basho", utils "monthly"), poolId identical to poolType, and the large
 * TALENT_POOL_CAPS capacities. lastRefreshWeek defaults 0 (production reads
 * world.week — tests with a live week write it explicitly). The utils
 * positional (candidates, pools) channel converges into the overrides
 * channel: candidates inject via `candidates: {...}`, pool membership via
 * nested pool overrides. mergeFixture algebra throughout.
 */
export function createTalentPoolFixture(
  overrides: FixtureOverrides<TalentPoolWorldState> = {}
): TalentPoolWorldState {
  const mkPool = (
    poolType: TalentPoolType,
    populationCap: number,
    hiddenReserveCap: number
  ): TalentPoolWorldState["pools"][TalentPoolType] => ({
    poolId: poolType,
    poolType,
    refreshCadence: "yearly",
    populationCap,
    hiddenReserveCap,
    candidatesVisible: [],
    candidatesHidden: [],
    lastRefreshWeek: 0,
    scarcityBand: "normal",
    qualityBand: "normal",
  });
  const base: TalentPoolWorldState = {
    version: "1.0.0",
    lastYearlyRefreshYear: DEFAULT_START_YEAR,
    candidates: {},
    pools: {
      high_school: mkPool("high_school", 450, 400),
      university: mkPool("university", 300, 250),
      foreign: mkPool("foreign", 200, 150),
    },
  };
  return mergeFixture<TalentPoolWorldState>(base, overrides);
}

// ── Verbatim-relocated MockFactory singles ──────────────────────────────

export function createSponsor(
  idOrOverrides: Id | Partial<Sponsor>,
  overridesOpt: Partial<Sponsor> = {}
): Sponsor {
  let id: Id;
  let overrides: Partial<Sponsor>;
  if (typeof idOrOverrides === "string") {
    id = idOrOverrides;
    overrides = overridesOpt;
  } else {
    overrides = idOrOverrides || {};
    id = overrides.sponsorId || "default_sponsor";
  }
  return {
    sponsorId: id,
    displayName: `Sponsor ${id}`,
    category: "local_business",
    tier: "T2",
    originRegionId: "kanto",
    industryTag: "food",
    toneTag: "traditional",
    prestigeAffinity: 50,
    loyalty: 50,
    scandalTolerance: 50,
    riskAppetite: 50,
    visibilityPreference: 1,
    active: true,
    satisfaction: 60,
    createdAtTick: 0,
    lastSeenTick: 0,
    relationships: [],
    ...overrides,
  };
}

export function createSponsorRelationship(
  id: Id,
  overrides: FixtureOverrides<SponsorRelationship> = {}
): SponsorRelationship {
  const base: SponsorRelationship = {
    relId: id,
    sponsorId: `sponsor_${id}`,
    targetType: "heya",
    targetId: `heya_${id}`,
    role: "koenkai_member",
    strength: 3,
    startedAtTick: 0,
  };
  return mergeFixture<SponsorRelationship>(base, overrides);
}

export function createKoenkai(id: Id, overrides: FixtureOverrides<Koenkai> = {}): Koenkai {
  const base: Koenkai = {
    koenkaiId: id,
    heyaId: `heya_${id}`,
    strengthBand: "moderate",
    members: [],
    createdAtTick: 0,
    lastChangedTick: 0,
  };
  return mergeFixture<Koenkai>(base, overrides);
}

export function createSponsorPool(overrides: FixtureOverrides<SponsorPool> = {}): SponsorPool {
  const base: SponsorPool = {
    sponsors: new Map(),
    koenkais: new Map(),
  };
  return mergeFixture<SponsorPool>(base, overrides);
}

export function createProspect(id: Id, overrides: FixtureOverrides<YouthProspect> = {}): YouthProspect {
  const base: YouthProspect = {
    id,
    shikona: `Prospect ${id}`,
    age: 16,
    region: "Japan",
    potential: 60,
    currentAbility: 30,
    developmentPoints: 0,
    enrolledAtYear: 2026,
    enrolledAtWeek: 1,
    developmentHistory: [],
  };
  return mergeFixture<YouthProspect>(base, overrides);
}

export function createAcademyStaff(id: Id, overrides: FixtureOverrides<AcademyStaff> = {}): AcademyStaff {
  const base: AcademyStaff = {
    id,
    role: "head_coach",
    name: `Coach ${id}`,
    quality: 50,
    hiredAtYear: 2026,
  };
  return mergeFixture<AcademyStaff>(base, overrides);
}

export function createMatchSchedule(
  day: number,
  eastRikishiId: Id,
  westRikishiId: Id,
  overrides: FixtureOverrides<MatchSchedule> = {}
): MatchSchedule {
  const base: MatchSchedule = {
    boutId: `bout-d${day}-${eastRikishiId}-${westRikishiId}`,
    day,
    eastRikishiId,
    westRikishiId,
    result: null,
  };
  return mergeFixture<MatchSchedule>(base, overrides);
}

export function createStaff(
  id: Id,
  overrides: Partial<Staff> = {}
): Staff {
  return {
    id,
    name: `Staff ${id}`,
    role: "technique_coach",
    age: 38,
    careerPhase: "established",
    reputationBand: "respected",
    loyaltyBand: "stable",
    fatigue: 0,
    morale: 60,
    scandalExposure: 0,
    yearsAtBeya: 3,
    priorAffiliations: [],
    successorEligible: false,
    competenceBands: { primary: "strong" },
    heyaId: "heya_default",
    ...overrides,
  };
}

export function createCandidate(
  id: Id,
  overrides: Partial<TalentCandidate> = {}
): TalentCandidate {
  return {
    candidateId: id,
    personId: `person-${id}`,
    poolType: "high_school",
    name: `Candidate ${id}`,
    birthYear: 2006,
    originRegion: "Tokyo",
    nationality: "Japan",
    visibilityBand: "public",
    reputationSeed: 50,
    tags: [],
    combatProfile: {
      archetype: "oshi",
      familyPreferences: { push: 10, belt: 0, trick: 0, speed: 0 },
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
    availabilityState: "available",
    competingSuitors: [],
    archetype: "oshi",
    style: "oshi",
    heightPotentialCm: 180,
    weightPotentialKg: 130,
    talentSeed: 50,
    temperament: { discipline: 50, volatility: 30 },
    ...overrides,
  };
}

// ── Verbatim-relocated utils singles ────────────────────────────────────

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



// ── Verbatim-relocated utils family ─────────────────────────────────────
// Internal legacy-factory references rebind to the unified core fixtures
// (createRikishiFixture/createHeyaFixture/createWorldFixture) — the legacy
// facades must not become core dependencies. Behavioral continuity verified
// by the consumer-migration runs.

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
    ]),
    crestStyle: rng.pick([
      "circular",
      "shield",
      "diamond",
      "oval",
      "square",
    ]),
    traditionLevel: 0.5 + rng.next() * 0.5, // 0.5-1.0
    createdAt: { year: DEFAULT_START_YEAR, basho: "hatsu" },
    ...overrides,
  };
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
  };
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
  };
}

export function mockHeyaWithBrand(
  id: string,
  overrides: Partial<Heya> = {}
): { heya: Heya; brand: HeyaBrandIdentity } {
  const brand = mockHeyaBrandIdentity(id);
  const heya = createHeyaFixture(id, {
    brandIdentityId: brand.id,
    ...overrides,
  });

  return { heya, brand };
}

export function mockRikishiWithKesho(
  id: string,
  tier: KeshoMawashi["tier"] = "juryo",
  overrides: Partial<Rikishi> = {}
): Rikishi {
  const rikishi = createRikishiFixture(id, {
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

  return rikishi;
}

export function makeMockWorldWithBrands(
  heyaCount: number = 5,
  overrides: Partial<WorldState> = {}
): WorldState & { heyaBrandIdentities: Map<Id, HeyaBrandIdentity> } {
  const world = createWorldFixture(overrides);
  const heyaBrandIdentities = new Map<Id, HeyaBrandIdentity>();

  for (let i = 0; i < heyaCount; i++) {
    const { heya, brand } = mockHeyaWithBrand(`heya-${i + 1}`);
    world.heyas.set(heya.id, heya);
    heyaBrandIdentities.set(brand.id, brand);
  }

  return {
    ...world,
    heyaBrandIdentities,
  };
}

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
    eastArmLock: 0,
    westArmLock: 0,
    ...overrides,
  };
}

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
