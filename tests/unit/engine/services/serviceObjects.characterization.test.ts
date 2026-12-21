/**
 * Golden-master characterization for const-object service monoliths targeted
 * by Phase-2 splits (weakest existing coverage):
 *   CrisisService (1 prior test), DynastyService (2), GlobalCupService (2),
 *   YokozunaService (3)
 *
 * Written BEFORE the splits; snapshots must match byte-for-byte after.
 * Snapshots the exact StateImpact/payload outputs on seeded fixture worlds.
 */
import { describe, it, expect } from "vitest";
import { CrisisService } from "@/engine/narrative/CrisisService";
import { DynastyService } from "@/engine/legacy/DynastyService";
import { getLegacyTierTrainingBonus } from "@/engine/legacy/legacyTiers";
import { findEligibleSuccessors } from "@/engine/legacy/successionEligibility";
import { GlobalCupService } from "@/engine/economy/GlobalCupService";
import { YokozunaService } from "@/engine/governance/services/YokozunaService";
import { toIdMap } from "@/engine/utils/index";
import { mockBashoResult, mockCareerSnapshot } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { Oyakata } from "@/engine/types/oyakata";
import type { GlobalCupMatch } from "@/engine/types/globalCup";

// Migration-explicit input restoration: these golden masters pin exact output
// for the pre-migration utils.mockRikishi defaults — restored explicitly here
// rather than retraining the snapshots onto new arbitrary input data.
function legacyRikishi(id: string, overrides: Parameters<typeof mockRikishi>[1] = {}) {
  return mockRikishi(id, {
    shikona: `Wrestler-${id}`,
    heyaId: `heya-${id}`,
    nationality: "JP",
    birthYear: 1995,
    careerWins: 20,
    careerLosses: 10,
    condition: 90,
    currentBashoWins: 3,
    currentBashoLosses: 1,
    rankNumber: 5,
    ...overrides,
  });
}

function mockOyakata(id: string, overrides: Partial<Oyakata> = {}): Oyakata {
  return {
    id,
    heyaId: "heya-1",
    name: `Oyakata-${id}`,
    shikona: `Shikona-${id}`,
    age: 55,
    archetype: "technician",
    traits: {},
    yearsInCharge: 5,
    ...overrides,
  } as Oyakata;
}

/** Deterministically serialize a StateImpact for golden-master comparison. */
function impactDigest(impact: unknown): string {
  return JSON.stringify(
    impact,
    (_k, v) => (v instanceof Map ? { __map: [...v.entries()].sort() } : v),
    2
  );
}

describe("CrisisService — golden master", () => {
  it("empty world across weeks (no-crisis vs triggered depends on seeded roll)", () => {
    for (const week of [1, 2, 3, 4, 5]) {
      const world = makeMockWorld({ week });
      const impact = CrisisService.checkForWeeklyCrisis(world);
      expect(impactDigest(impact)).toMatchSnapshot();
    }
  });

  it("_autonomousSim world always yields empty impact", () => {
    const world = makeMockWorld({ week: 3 });
    (world as { _autonomousSim?: boolean })._autonomousSim = true;
    expect(impactDigest(CrisisService.checkForWeeklyCrisis(world))).toMatchSnapshot();
  });

  it("rollEvent registry selection across seeds", () => {
    for (const week of [7, 11, 13]) {
      const world = makeMockWorld({ week });
      expect(CrisisService.rollEvent(world)).toMatchSnapshot();
    }
  });
});

describe("DynastyService — golden master", () => {
  function worldWithOyakata(age: number, successors: Array<ReturnType<typeof mockRikishi>> = []) {
    const heya = makeMockHeya("heya-1", {
      // Migration-explicit input restoration: golden master pins output for
      // the legacy utils default heya name (hyphenated).
      name: "Heya-heya-1",
      oyakataId: "oya-1",
      rikishiIds: successors.map((r) => r.id),
    });
    const world = makeMockWorld({
      heyas: new Map([[heya.id, heya]]),
      rikishi: toIdMap(successors),
      activeRikishiIds: new Set(successors.map((r) => r.id)),
    });
    world.oyakata.set("oya-1", mockOyakata("oya-1", { age }));
    return world;
  }

  const AGES = [50, 59, 60, 62, 64, 65, 70];

  for (const age of AGES) {
    it(`tickSuccessionCheck at oyakata age ${age} (no successors)`, () => {
      const world = worldWithOyakata(age);
      expect(impactDigest(DynastyService.tickSuccessionCheck(world))).toMatchSnapshot();
    });
  }

  it("age 65 with eligible sekitori successor", () => {
    // WS-6 — the inherit bar is 12 makuuchi or 20 sekitori basho of career
    // history: the fixture supplies a 13-basho makuuchi veteran.
    const careerHistory = Array.from({ length: 13 }, () =>
      mockCareerSnapshot({ division: "makuuchi", rank: "maegashira" })
    );
    const world = worldWithOyakata(65, [
      legacyRikishi("r-sec", {
        heyaId: "heya-1",
        division: "makuuchi",
        rank: "maegashira",
        careerHistory,
      }),
    ]);
    expect(impactDigest(DynastyService.tickSuccessionCheck(world))).toMatchSnapshot();
  });

  it("age 65 with only makushita-top10 drought fallback", () => {
    const world = worldWithOyakata(65, [
      legacyRikishi("r-mak", { heyaId: "heya-1", division: "makushita", rankNumber: 5 }),
    ]);
    expect(impactDigest(DynastyService.tickSuccessionCheck(world))).toMatchSnapshot();
  });

  it("findEligibleSuccessors across roster shapes", () => {
    // WS-6 — inherit bar: 12 makuuchi or 20 sekitori basho. r-sec is a
    // 21-basho juryo veteran (Kanechika case); r-mak is drought fallback;
    // r-other is a short-career makuuchi outsider.
    const longJuryoCareer = Array.from({ length: 21 }, () =>
      mockCareerSnapshot({ division: "juryo", rank: "juryo" })
    );
    const world = worldWithOyakata(60, [
      legacyRikishi("r-sec", {
        heyaId: "heya-1",
        division: "juryo",
        careerHistory: longJuryoCareer,
      }),
      legacyRikishi("r-mak", { heyaId: "heya-1", division: "makushita", rankNumber: 3 }),
      legacyRikishi("r-other", { heyaId: "heya-2", division: "makuuchi" }),
    ]);
    expect(findEligibleSuccessors(world, "heya-1")).toMatchSnapshot();
  });

  it("deriveLegacyTier / getLegacyTierTrainingBonus", () => {
    expect(
      ["none", "bronze", "silver", "gold", "platinum", "mythic", undefined].map((t) => [
        t,
        getLegacyTierTrainingBonus(t),
      ])
    ).toMatchSnapshot();
  });
});

describe("GlobalCupService — golden master", () => {
  function cupWorld() {
    const roster = [
      legacyRikishi("r-yoko", { rank: "yokozuna", nationality: "JP" }),
      legacyRikishi("r-ozeki", { rank: "ozeki" }),
      legacyRikishi("r-seki", { rank: "sekiwake" }),
      legacyRikishi("r-komu", { rank: "komusubi" }),
      legacyRikishi("r-m1", { rank: "maegashira", rankNumber: 1 }),
      legacyRikishi("r-m5", { rank: "maegashira", rankNumber: 5 }),
      legacyRikishi("r-m10", { rank: "maegashira", rankNumber: 10, injured: true }),
      legacyRikishi("r-jry", { rank: "maegashira", division: "juryo", rankNumber: 2 }),
    ];
    return makeMockWorld({
      rikishi: toIdMap(roster),
      activeRikishiIds: new Set(roster.map((r) => r.id)),
    });
  }

  it("selectParticipants ordering + foreign slots", () => {
    expect(GlobalCupService.selectParticipants(cupWorld())).toMatchSnapshot();
  });

  it("initializeTournament impact", () => {
    expect(impactDigest(GlobalCupService.initializeTournament(cupWorld()))).toMatchSnapshot();
  });

  it("simulateMatch deterministic result", () => {
    const world = cupWorld();
    const participants = GlobalCupService.selectParticipants(world);
    if (participants.length >= 2) {
      const match: GlobalCupMatch = {
        id: "m1",
        round: "quarterfinal",
        matchNumber: 1,
        eastRikishiId: participants[0].rikishiId,
        westRikishiId: participants[1].rikishiId,
        day: 1,
      };
      expect(GlobalCupService.simulateMatch(world, match)).toMatchSnapshot();
    }
  });
});

describe("YokozunaService — golden master", () => {
  function ydcWorld(historyLength = 2) {
    return makeMockWorld({
      history: Array.from({ length: historyLength }, (_, i) => mockBashoResult({ id: `b${i}` })),
    });
  }

  it("evaluateCandidate across rikishi profiles", () => {
    const world = ydcWorld();
    const cases: Array<[label: string, Partial<Parameters<typeof mockRikishi>[1]>]> = [
      ["maegashira-not-candidate", { rank: "maegashira" }],
      ["ozeki-14wins", { rank: "ozeki", currentBashoWins: 14 }],
      ["ozeki-10wins", { rank: "ozeki", currentBashoWins: 10 }],
      ["ozeki-8wins", { rank: "ozeki", currentBashoWins: 8 }],
      ["ozeki-4wins", { rank: "ozeki", currentBashoWins: 4 }],
      ["yokozuna-already", { rank: "yokozuna", currentBashoWins: 14 }],
    ];
    for (const [label, ov] of cases) {
      const r = legacyRikishi(`r-${label}`, ov as Parameters<typeof mockRikishi>[1]);
      expect([label, YokozunaService.evaluateCandidate(world, r)]).toMatchSnapshot();
    }
  });

  it("evaluateCandidate with insufficient history returns null", () => {
    const world = ydcWorld(1);
    const r = legacyRikishi("r-oz", { rank: "ozeki", currentBashoWins: 15 });
    expect(YokozunaService.evaluateCandidate(world, r)).toBeNull();
  });
});
