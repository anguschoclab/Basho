import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Heya } from "@/engine/types/heya";
import type { AcademyStaff, YouthProspect } from "@/engine/types/academy";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Id } from "@/engine/types/common";
import type { BashoResult, BashoState, MatchSchedule } from "@/engine/types/basho";
import type { Koenkai, Sponsor, SponsorPool, SponsorRelationship } from "@/engine/types/sponsors";
import { createDefaultRecords } from "@/engine/history/records";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";
import { mergeFixture, type FixtureOverrides } from "@tests/helpers/utils/fixtureOverrides";

/**
 * MockFactory
 * Provides type-safe generators for engine entities.
 * Use for new tests requiring type-safe mocks. Supports createWorld, createRikishi, createHeya.
 * Do not mix with `utils.ts` helpers in the same file. Pick one and stick with it.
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
  const nested = Array.isArray(overrides.history)
    ? { ledger: overrides.history }
    : { ...(overrides.history ?? {}) };
  for (const key of [
    "historyIndex",
    "hallOfFame",
    "awardLog",
    "almanacSnapshots",
    "records",
    "globalKimariteStats",
    "allTimeKimariteStats",
    "objectivesState",
    "achievements",
  ] as const) {
    if (overrides[key] !== undefined) (nested as Record<string, unknown>)[key] = overrides[key];
  }
  return {
    ledger: [],
    records: createDefaultRecords(),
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

export const MockFactory = {
  createWorld(overrides: MockWorldOverrides = {}): WorldState {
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
    // The engine derives the active roster from `activeRikishiIds`; keep it defined and in
    // sync with the rikishi map (excluding retired), including post-construction `.set(...)`.
    const rikishi = overrides.rikishi ?? new Map<Id, Rikishi>();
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
    return {
      id: "world_default",
      seed: "test-seed",
      year: DEFAULT_START_YEAR,
      week: 1,
      dayIndexGlobal: 0,
      cyclePhase: "pre_basho",
      rikishi,
      activeRikishiIds,
      heyas: new Map(),
      oyakata: new Map(),
      staff: new Map(),
      runtime: {},
      recruitment: {},
      calendar: { year: DEFAULT_START_YEAR, month: 1, currentDay: 1, currentWeek: 1 },
      historicalRikishi: new Map(),
      meta: { tone: "classic", drift: {}, history: [] },
      settings: { archiveMode: "standard" },
      ...worldOverrides,
      history: historyFromOverrides(overrides),
      training: trainingFromOverrides(overrides),
      competition: (() => {
        const nested = { ...(overrides.competition ?? {}) };
        if (overrides.currentBasho !== undefined) nested.basho = overrides.currentBasho;
        if (overrides.yokozunaVacancyStreak !== undefined)
          nested.yokozunaVacancyStreak = overrides.yokozunaVacancyStreak;
        if (overrides.ozekiKadoban !== undefined) nested.ozekiKadoban = overrides.ozekiKadoban;
        if (overrides.lastBoutResult !== undefined)
          nested.lastBoutResult = overrides.lastBoutResult;
        if (overrides.boutTactics !== undefined) nested.boutTactics = overrides.boutTactics;
        if (overrides.matchmakingOverride !== undefined)
          nested.matchmakingOverride = overrides.matchmakingOverride;
        if (overrides.globalCup !== undefined) nested.globalCup = overrides.globalCup;
        if (overrides.attendanceState !== undefined)
          nested.attendanceState = overrides.attendanceState;
        if (overrides.pendingExhibitions !== undefined)
          nested.pendingExhibitions = overrides.pendingExhibitions;
        if (overrides.currentBashoName !== undefined) nested.bashoName = overrides.currentBashoName;
        if (overrides.currentBanzuke !== undefined) nested.banzuke = overrides.currentBanzuke;
        return nested;
      })(),
      narrative: (() => {
        const nested = {
          events: { version: "1.0.0" as const, log: [], dedupe: {} },
          ...(overrides.narrative ?? {}),
        };
        if (overrides.events !== undefined) nested.events = overrides.events;
        if (overrides.activeChains !== undefined) nested.activeChains = overrides.activeChains;
        if (overrides.chainCooldowns !== undefined)
          nested.chainCooldowns = overrides.chainCooldowns;
        if (overrides.chronicle !== undefined) nested.chronicle = overrides.chronicle;
        if (overrides.rivalriesState !== undefined)
          nested.rivalriesState = overrides.rivalriesState;
        if (overrides.culture !== undefined) nested.culture = overrides.culture;
        return nested;
      })(),
      decisions: (() => {
        const nested = { ...(overrides.decisions ?? {}) };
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
      })(),
      economy: {
        mediaState: {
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
        },
        ...(overrides.economy ?? {}),
      },
    } satisfies WorldState;
  },

  createSponsor(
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
  },

  createSponsorRelationship(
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
  },

  createKoenkai(id: Id, overrides: FixtureOverrides<Koenkai> = {}): Koenkai {
    const base: Koenkai = {
      koenkaiId: id,
      heyaId: `heya_${id}`,
      strengthBand: "moderate",
      members: [],
      createdAtTick: 0,
      lastChangedTick: 0,
    };
    return mergeFixture<Koenkai>(base, overrides);
  },

  createSponsorPool(overrides: FixtureOverrides<SponsorPool> = {}): SponsorPool {
    const base: SponsorPool = {
      sponsors: new Map(),
      koenkais: new Map(),
    };
    return mergeFixture<SponsorPool>(base, overrides);
  },

  createRikishi(
    idOrOverrides: Id | FixtureOverrides<Rikishi>,
    overridesOpt: FixtureOverrides<Rikishi> = {}
  ): Rikishi {
    let id: Id;
    let overrides: FixtureOverrides<Rikishi>;

    if (typeof idOrOverrides === "string") {
      id = idOrOverrides;
      overrides = overridesOpt;
    } else {
      overrides = idOrOverrides || {};
      id = overrides.id || "default_id";
    }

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
      stats: {
        power: 50,
        speed: 50,
        technique: 50,
        weight: 140,
        stamina: 50,
        mental: 50,
        adaptability: 50,
        balance: 50,
        aggression: 50,
        experience: 10,
        achievements: {
          kinboshiEarned: 0,
          ginboshiEarned: 0,
          kinboshiConceded: 0,
          ginboshiConceded: 0,
          specialPrizes: { shukunSho: 0, kantoSho: 0, ginoSho: 0 },
          mochikyukinPoints: 0,
        },
      },
      personalityTraits: [],
      condition: 100,
      motivation: 70,
      behavior: { discipline: 50, mediaSavvy: 50, stress: 0 },
    } as Rikishi;

    type RikishiPotentialShape = NonNullable<Rikishi["potential"]>;
    const basePotential: RikishiPotentialShape = {
      stats: base.stats,
      heightCm: 180,
      weightKg: 140,
      developmentSpeed: 1,
      peakAgeOffset: 0,
      ceilingFraction: 1,
      profile: "standard",
    };
    const mergedOverrides =
      overrides.potential === undefined
        ? overrides
        : {
            ...overrides,
            potential: mergeFixture<RikishiPotentialShape>(basePotential, overrides.potential),
          };
    return mergeFixture<Rikishi>(base, mergedOverrides);
  },

  createBasho(overrides: Partial<BashoState> = {}): BashoState {
    return {
      id: "basho_default",
      year: DEFAULT_START_YEAR,
      bashoNumber: 1,
      bashoName: "hatsu",
      day: 1,
      matches: [],
      standings: new Map(),
      isActive: true,
      ...overrides,
    } as BashoState;
  },

  createProspect(id: Id, overrides: FixtureOverrides<YouthProspect> = {}): YouthProspect {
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
  },

  createAcademyStaff(id: Id, overrides: FixtureOverrides<AcademyStaff> = {}): AcademyStaff {
    const base: AcademyStaff = {
      id,
      role: "head_coach",
      name: `Coach ${id}`,
      quality: 50,
      hiredAtYear: 2026,
    };
    return mergeFixture<AcademyStaff>(base, overrides);
  },

  createMatchSchedule(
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
  },

  createHeya(id: Id, overrides: FixtureOverrides<Heya> = {}): Heya {
    const base = {
      id,
      name: `Heya ${id}`,
      oyakataId: `oyakata_${id}`,
      rikishiIds: [],
      statureBand: "established",
      prestigeBand: "respected",
      facilitiesBand: "adequate",
      koenkaiBand: "moderate",
      runwayBand: "comfortable",
      reputation: 50,
      prestige: 50,
      funds: 5000000,
      scandalScore: 0,
      governanceStatus: "good_standing",
      facilities: { training: 10, recovery: 10, nutrition: 10 },
      riskIndicators: { financial: false, governance: false, rivalry: false },
      lineage: [],
      historicalYusho: 0,
    } as Heya;
    return mergeFixture<Heya>(base, overrides);
  },
  createOyakata(id: Id, overrides: Partial<Oyakata> = {}): Oyakata {
    return {
      id,
      heyaId: `heya_${id}`,
      name: `Oyakata ${id}`,
      shikona: `Ex-Rikishi ${id}`,
      age: 50,
      archetype: "traditionalist",
      traits: { ambition: 50, patience: 50, risk: 50, tradition: 50, compassion: 50 },
      yearsInCharge: 5,
      successionReadiness: "stable",
      ...overrides,
    } as Oyakata;
  },

  createStaff(
    id: Id,
    overrides: Partial<import("@/engine/types/staff").Staff> = {}
  ): import("@/engine/types/staff").Staff {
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
    } as import("@/engine/types/staff").Staff;
  },

  createCandidate(
    id: Id,
    overrides: Partial<import("@/engine/types/talent").TalentCandidate> = {}
  ): import("@/engine/types/talent").TalentCandidate {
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
    } as import("@/engine/types/talent").TalentCandidate;
  },

  createTalentPool(
    overrides: Partial<import("@/engine/types/talent").TalentPoolWorldState> = {}
  ): import("@/engine/types/talent").TalentPoolWorldState {
    return {
      version: "1.0.0",
      lastYearlyRefreshYear: DEFAULT_START_YEAR,
      candidates: {},
      pools: {
        high_school: {
          poolId: "pool-hs",
          poolType: "high_school",
          candidatesVisible: [],
          candidatesHidden: [],
          refreshCadence: "basho",
          populationCap: 20,
          hiddenReserveCap: 50,
          lastRefreshWeek: 0,
          scarcityBand: "normal",
          qualityBand: "normal",
        },
        university: {
          poolId: "pool-uni",
          poolType: "university",
          candidatesVisible: [],
          candidatesHidden: [],
          refreshCadence: "basho",
          populationCap: 10,
          hiddenReserveCap: 20,
          lastRefreshWeek: 0,
          scarcityBand: "normal",
          qualityBand: "normal",
        },
        foreign: {
          poolId: "pool-for",
          poolType: "foreign",
          candidatesVisible: [],
          candidatesHidden: [],
          refreshCadence: "basho",
          populationCap: 5,
          hiddenReserveCap: 10,
          lastRefreshWeek: 0,
          scarcityBand: "normal",
          qualityBand: "normal",
        },
      },
      ...overrides,
    } as import("@/engine/types/talent").TalentPoolWorldState;
  },
};
