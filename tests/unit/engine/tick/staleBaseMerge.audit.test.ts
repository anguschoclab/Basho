import { describe, it, expect } from "vitest";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";
import { generateCandidate } from "@/engine/generation/CandidateGenerator";
import { rngFromSeed } from "@/engine/core/rng";
import { assertDefined } from "@tests/helpers/assertions";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { phase05_monthly_boundary } from "@/engine/tick/phases/phase05_monthly_boundary";
import { phase01_week_candidate_pool } from "@/engine/tick/phases/phase01_week_candidate_pool";
import { phase01_week_welfare } from "@/engine/tick/phases/phase01_week_welfare";
import { phase01_week_health } from "@/engine/tick/phases/phase01_week_health";
import { buyMyoseki } from "@/engine/governance/myosekiMarket";
import { tickWeekTalentPool } from "@/engine/generation/TalentPoolMaintenance";
import { withdrawRikishi } from "@/engine/health/HealthActions";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import { TRAVEL_ALLOWANCE_YEARLY, TSUKEBITO_COSTS_MONTHLY, KOENKAI_INCOME_SPLIT } from "@/constants/engine/economic";
import {
  MONTHLY_DIVISOR,
  TRAVEL_ALLOWANCE_CASH_SPLIT,
  ENDORSEMENT_ANNUAL_BY_RANK,
  outsideIncomeStarFactor,
} from "@/constants/engine/economyExtended";
import type { WorldState } from "@/engine/types/world";
import type { TalentCandidate } from "@/engine/types/talent";

function baseEconomics(cash: number) {
  return {
    cash,
    retirementFund: 0,
    careerKenshoWon: 0,
    kinboshiCount: 0,
    totalEarnings: 0,
    currentBashoEarnings: 0,
    popularity: 50,
  };
}

describe("audit: stale-base snapshot merges", () => {
  it("phase05: sekitori keeps salary + travel allowance − tsukebito cost in one tick", () => {
    const rank = "maegashira";
    const salary = RANK_HIERARCHY[rank]?.salary ?? 0;
    const travelCash =
      ((TRAVEL_ALLOWANCE_YEARLY[rank as keyof typeof TRAVEL_ALLOWANCE_YEARLY] ?? 0) /
        MONTHLY_DIVISOR) *
      TRAVEL_ALLOWANCE_CASH_SPLIT;
    const tsukebitoCost =
      TSUKEBITO_COSTS_MONTHLY[rank as keyof typeof TSUKEBITO_COSTS_MONTHLY] ?? 0;
    expect(salary).toBeGreaterThan(0);
    expect(travelCash).toBeGreaterThan(0);

    const r = createRikishiFixture("r1", {
      heyaId: "h1",
      rank,
      division: "makuuchi",
      economics: baseEconomics(1_000_000),
    });
    const heya = createHeyaFixture("h1", { rikishiIds: ["r1"] });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r]]),
      heyas: new Map([["h1", heya]]),
      playerHeyaId: "h1",
      calendar: { month: 1, currentWeek: 5 },
      transientContext: { boundaries: { monthBoundary: true, yearBoundary: false } },
    });

    const resolved = resolveImpacts(world, [phase05_monthly_boundary(world)]);
    const cash = resolved.rikishi.get("r1")!.economics!.cash;
    // Outside income — maegashira endorsements at default marketability 50.
    const endorsement =
      (ENDORSEMENT_ANNUAL_BY_RANK[rank as keyof typeof ENDORSEMENT_ANNUAL_BY_RANK] /
        MONTHLY_DIVISOR) *
      outsideIncomeStarFactor(50);
    // Sekitori koenkai share: the mock heya is band "moderate" (¥1.5M/mo),
    // and 30% of band income distributes to sekitori — one sekitori here.
    const koenkaiShare = 1_500_000 * KOENKAI_INCOME_SPLIT.sekitoriPortion;
    const expected = 1_000_000 + salary + travelCash - tsukebitoCost + endorsement + koenkaiShare;
    // Before the fix: only the last stale snapshot survives (e.g. base + 0 − tsukebitoCost).
    expect(cash).toBeCloseTo(expected, 2);
  });

  it("phase05: NPC myoseki purchase does not wipe the heya's monthly burn", () => {
    // A regular NPC heya with a marketplace stock it can afford.
    const heya = createHeyaFixture("npc", { funds: 10_000_000, rikishiIds: [] });
    const world = createWorldFixture({
      heyas: new Map([["npc", heya]]),
      economy: {
        myosekiMarket: {
          stocks: {
            m1: {
              id: "m1",
              name: "Test Share",
              status: "available",
              askingPrice: 3_000_000,
              prestigeTier: "modest",
              ownerId: "old",
              holderId: "old",
            },
          },
          history: [],
        },
      },
    });
    const impact = buyMyoseki(world, "npc", "npc", "m1");
    const resolved = resolveImpacts(world, [impact]);
    // Stock transfers AND the buyer is debited — before the fix, NPCs paid nothing.
    expect(resolved.economy.myosekiMarket!.stocks["m1"].ownerId).toBe("npc");
    expect(resolved.heyas.get("npc")!.funds).toBe(10_000_000 - 3_000_000);
  });

  it("phase01_week_candidate_pool preserves NPC interest suitors after the weekly tick", () => {
    const candidate: TalentCandidate = {
      ...generateCandidate({
        id: "c1",
        rng: rngFromSeed("stale-base-c1", "test", "candidate"),
        currentYear: 2024,
        poolType: "high_school",
      }),
      availabilityState: "available",
      talentSeed: 95,
    };
    const world = createWorldFixture({
      playerHeyaId: "player",
      heyas: new Map([
        ["player", createHeyaFixture("player", { reputation: 50 })],
        ["npc", createHeyaFixture("npc", { reputation: 100 })],
      ]),
      week: 3,
      recruitment: {
        talentPool: {
          version: "1.0.0",
          lastYearlyRefreshYear: 2024,
          candidates: { c1: candidate },
          pools: {
            high_school: {
              poolId: "high_school",
              poolType: "high_school",
              refreshCadence: "yearly",
              populationCap: 50,
              hiddenReserveCap: 20,
              lastRefreshWeek: 0,
              scarcityBand: "normal",
              qualityBand: "normal",
              candidatesVisible: ["c1"],
              candidatesHidden: [],
            },
            university: {
              poolId: "university",
              poolType: "university",
              refreshCadence: "yearly",
              populationCap: 50,
              hiddenReserveCap: 20,
              lastRefreshWeek: 0,
              scarcityBand: "normal",
              qualityBand: "normal",
              candidatesVisible: [],
              candidatesHidden: [],
            },
            foreign: {
              poolId: "foreign",
              poolType: "foreign",
              refreshCadence: "yearly",
              populationCap: 50,
              hiddenReserveCap: 20,
              lastRefreshWeek: 0,
              scarcityBand: "normal",
              qualityBand: "normal",
              candidatesVisible: [],
              candidatesHidden: [],
            },
          },
        },
        candidatePool: {
          version: "1.0.0",
          lastYearlyRefreshYear: 2024,
          candidates: {},
          pools: {
            high_school: {
              poolId: "high_school",
              poolType: "high_school",
              refreshCadence: "yearly",
              populationCap: 50,
              hiddenReserveCap: 20,
              lastRefreshWeek: 0,
              scarcityBand: "normal",
              qualityBand: "normal",
              candidatesVisible: [],
              candidatesHidden: [],
            },
            university: {
              poolId: "university",
              poolType: "university",
              refreshCadence: "yearly",
              populationCap: 50,
              hiddenReserveCap: 20,
              lastRefreshWeek: 0,
              scarcityBand: "normal",
              qualityBand: "normal",
              candidatesVisible: [],
              candidatesHidden: [],
            },
            foreign: {
              poolId: "foreign",
              poolType: "foreign",
              refreshCadence: "yearly",
              populationCap: 50,
              hiddenReserveCap: 20,
              lastRefreshWeek: 0,
              scarcityBand: "normal",
              qualityBand: "normal",
              candidatesVisible: [],
              candidatesHidden: [],
            },
          },
        },
      },
      economy: {},
    });

    const resolved = resolveImpacts(world, [phase01_week_candidate_pool(world)]);
    const c = resolved.recruitment.candidatePool!.candidates["c1"];
    // talentSeed 95 + rep 100 → probability >1 → guaranteed suitor.
    // Before the fix, tickWeekCandidatePool's stale snapshot erased them.
    expect(c?.competingSuitors?.length).toBeGreaterThan(0);
    expect(c?.competingSuitors?.[0]?.heyaId).toBe("npc");
  });

  it("phase01_week_welfare keeps generated headlines when media pressure is applied", () => {
    const heya = createHeyaFixture("h1", {
      welfareState: {
        welfareRisk: 90,
        activeDiet: "maintenance",
        complianceState: "watch",
        weeksInState: 99,
        morale: 50,
      },
    });
    const world = createWorldFixture({
      heyas: new Map([["h1", heya]]),
      calendar: { currentWeek: 2 },
      week: 2,
      economy: { mediaState: {
        version: "1.0.0",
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
      } },
    });

    const resolved = resolveImpacts(world, [phase01_week_welfare(world)]);
    const ms = resolved.economy.mediaState!;
    // Before the fix, the final mediaState write rebuilt from input and
    // dropped the headline merged inside the transition handlers.
    expect(ms.headlines.length).toBeGreaterThan(0);
    expect(ms.heyaPressure["h1"]).toBeGreaterThan(0);
  });

  it("phase01_week_welfare does not mutate the input world's nested investigation", () => {
    const heya = createHeyaFixture("h1", {
      welfareState: {
        welfareRisk: 10,
        activeDiet: "maintenance",
        complianceState: "investigation",
        weeksInState: 1,
        morale: 50,
        investigation: { openedWeek: 1, severity: "low", triggers: [], progress: 40 },
      },
    });
    const world = createWorldFixture({
      heyas: new Map([["h1", heya]]),
      calendar: { currentWeek: 2 },
      week: 2,
      economy: { mediaState: {
        version: "1.0.0",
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
      } },
    });
    phase01_week_welfare(world);
    // The phase must not write into the live nested object.
    expect(heya.welfareState!.investigation!.progress).toBe(40);
  });

  it("phase01_week_health does not mutate the input world's injuryStatus on partial recovery", () => {
    const r = createRikishiFixture("r1", {
      heyaId: "h1",
      injured: true,
      injuryWeeksRemaining: 3,
      injuryStatus: {
        type: "sprain",
        severity: "minor",
        weeksRemaining: 3,
        isInjured: true,
      },
    });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r]]),
      heyas: new Map([["h1", createHeyaFixture("h1", { rikishiIds: ["r1"] })]]),
      week: 4,
      calendar: { currentWeek: 4 },
    });
    phase01_week_health(world);
    // Partial recovery ticks must not decrement the live nested object.
    expect(r.injuryStatus!.weeksRemaining).toBe(3);
    expect(r.injuryWeeksRemaining).toBe(3);
  });

  it("tickWeekTalentPool does not mutate the input world's pool arrays", () => {
    const world = createWorldFixture({
      week: 2,
      recruitment: {
        talentPool: {
          version: "1.0.0",
          lastYearlyRefreshYear: 2024,
          candidates: {},
          pools: {
            high_school: {
              poolId: "high_school",
              poolType: "high_school",
              refreshCadence: "yearly",
              populationCap: 50,
              hiddenReserveCap: 20,
              lastRefreshWeek: 0,
              scarcityBand: "normal",
              qualityBand: "normal",
              candidatesVisible: [],
              candidatesHidden: ["a", "b", "c"],
            },
            university: {
              poolId: "university",
              poolType: "university",
              refreshCadence: "yearly",
              populationCap: 50,
              hiddenReserveCap: 20,
              lastRefreshWeek: 0,
              scarcityBand: "normal",
              qualityBand: "normal",
              candidatesVisible: [],
              candidatesHidden: [],
            },
            foreign: {
              poolId: "foreign",
              poolType: "foreign",
              refreshCadence: "yearly",
              populationCap: 50,
              hiddenReserveCap: 20,
              lastRefreshWeek: 0,
              scarcityBand: "normal",
              qualityBand: "normal",
              candidatesVisible: [],
              candidatesHidden: [],
            },
          },
        },
      },
      economy: {},
    });
    tickWeekTalentPool(world);
    expect(world.recruitment.talentPool!.pools.high_school.candidatesHidden).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(world.recruitment.talentPool!.pools.high_school.candidatesVisible).toEqual([]);
  });

  it("withdrawRikishi detects in-bout injuries via the week the injury occurred", () => {
    const r = createRikishiFixture("r1", {
      heyaId: "h1",
      injured: true,
      injuryWeeksRemaining: 2,
      currentInjury: { id: "inj-1", severity: "moderate", type: "sprain", weeksOut: 2, weekOccurred: 7, area: "knee" },
    });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r]]),
      week: 7,
      cyclePhase: "active_basho",
    });
    world.competition.basho = createBashoFixture({ day: 9 });
    const impact = withdrawRikishi(world, "r1");
    const ev = impact.events?.find((e) => e.type === "LIFECYCLE_EVENT");
    // weekOccurred 7 === world.week 7 → in-bout injury. The old code compared
    // weekOccurred against currentBasho.day (9) and reported false.
    expect((ev?.data as Record<string, unknown>)?.isInBoutInjury).toBe(true);
  });
});
