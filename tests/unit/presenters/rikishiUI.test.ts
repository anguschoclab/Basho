import { describe, it, expect } from "vitest";
import { rankScore, projectRosterEntry } from "@/presenters/rikishi/index";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, mockBashoResult } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import { projectRikishi } from "@/presenters/rikishi/index";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

describe("rikishiUI - rankScore", () => {
  it("should calculate correct score for yokozuna 1 east", () => {
    // tier 1 * 1000 + 1 * 2 + 0 = 1002
    expect(rankScore("yokozuna", 1, "east")).toBe(1002);
  });

  it("should calculate correct score for yokozuna 1 west", () => {
    // tier 1 * 1000 + 1 * 2 + 0.5 = 1002.5
    expect(rankScore("yokozuna", 1, "west")).toBe(1002.5);
  });

  it("should calculate correct score for ozeki 1 east", () => {
    // tier 2 * 1000 + 1 * 2 + 0 = 2002
    expect(rankScore("ozeki", 1, "east")).toBe(2002);
  });

  it("should calculate correct score for maegashira 5 west", () => {
    // tier 5 * 1000 + 5 * 2 + 0.5 = 5010.5
    expect(rankScore("maegashira", 5, "west")).toBe(5010.5);
  });

  it("should handle missing side (defaults to 0.5)", () => {
    // tier 5 * 1000 + 5 * 2 + 0.5 = 5010.5
    expect(rankScore("maegashira", 5)).toBe(5010.5);
  });

  it("should handle missing rankNumber (defaults to 0)", () => {
    // tier 3 * 1000 + 0 * 2 + 0 = 3000
    expect(rankScore("sekiwake", undefined, "east")).toBe(3000);
  });

  it("should handle missing rankNumber and side", () => {
    // tier 4 * 1000 + 0 * 2 + 0.5 = 4000.5
    expect(rankScore("komusubi")).toBe(4000.5);
  });

  it("should handle unknown ranks (defaults to tier 99)", () => {
    // tier 99 * 1000 + 2 * 2 + 0 = 99004
    expect(rankScore("unknown_rank", 2, "east")).toBe(99004);
  });

  it("should return lowest score (highest rank) for yokozuna 1 east", () => {
    const yokozuna1East = rankScore("yokozuna", 1, "east");
    const yokozuna1West = rankScore("yokozuna", 1, "west");
    const ozeki1East = rankScore("ozeki", 1, "east");

    expect(yokozuna1East).toBeLessThan(yokozuna1West);
    expect(yokozuna1West).toBeLessThan(ozeki1East);
  });
});

describe("projectRosterEntry", () => {
  const baseRikishi = createRikishiFixture("r1", {
    shikona: "Testyama",
    heyaId: "h1",
    rank: "maegashira",
    rankNumber: 5,
    division: "makuuchi",
    side: "east",
    currentBashoWins: 8,
    currentBashoLosses: 7,
    careerWins: 100,
    careerLosses: 50,
    injured: true,
    condition: 80,
    fatigue: 10,
    momentum: 5,
    talentSeed: 90,
    stats: {
      power: 85,
      technique: 75,
      speed: 65,
      balance: 55,
    },
  });

  it("should map base rikishi properties correctly", () => {
    const entry = projectRosterEntry(baseRikishi);
    expect(entry.id).toBe("r1");
    expect(entry.shikona).toBe("Testyama");
    expect(entry.record).toBe("8-7");
    expect(entry.careerRecord).toBe("100-50");
    expect(entry.isInjured).toBe(true);
    expect(entry.condition).toBe(80);
    expect(entry.fatigue).toBe(10);
    expect(entry.momentum).toBe(5);

    // Check stat bands mapping
    expect(entry.powerBand).toEqual(expect.any(String));
    expect(entry.techniqueBand).toEqual(expect.any(String));
    expect(entry.speedBand).toEqual(expect.any(String));
    expect(entry.balanceBand).toEqual(expect.any(String));
    expect(entry.potentialBand).toEqual(expect.any(String));
    expect(typeof entry.archetypeLabel).toBe("string");
  });

  it("should resolve heya ownership correctly when world state is provided", () => {
    const world = createWorldFixture({
      heyas: new Map([["h1", createHeyaFixture("h1")]]),
      playerHeyaId: "h1",
      history: { ledger: [] },
      narrative: { events: { version: "1.0.0" as const, log: [], dedupe: {} } },
    });

    const entry = projectRosterEntry(baseRikishi, world);
    expect(entry.isPlayerOwned).toBe(true);
  });

  it("should default heya ownership to false if world state is omitted or heya not found", () => {
    const entryWithoutWorld = projectRosterEntry(baseRikishi);
    expect(entryWithoutWorld.isPlayerOwned).toBe(false);

    const worldWithDifferentHeya = createWorldFixture({
      heyas: new Map([["h2", createHeyaFixture("h2")]]),
      playerHeyaId: "h2",
      history: { ledger: [] },
      narrative: { events: { version: "1.0.0" as const, log: [], dedupe: {} } },
    });
    const entryNotFound = projectRosterEntry(baseRikishi, worldWithDifferentHeya);
    expect(entryNotFound.isPlayerOwned).toBe(false);
  });

  it("should calculate rankDelta correctly based on prevScore", () => {
    const currScore = rankScore(baseRikishi.rank, baseRikishi.rankNumber, baseRikishi.side); // M5 East

    // Unchanged
    const unchangedEntry = projectRosterEntry(baseRikishi, undefined, currScore);
    expect(unchangedEntry.rankDelta).toEqual({ type: "unchanged", steps: 0 });

    // Up (prevScore > currScore, lower score means higher rank)
    const upEntry = projectRosterEntry(baseRikishi, undefined, currScore + 4);
    expect(upEntry.rankDelta).toEqual({ type: "up", steps: 2 });

    // Down (prevScore < currScore)
    const downEntry = projectRosterEntry(baseRikishi, undefined, currScore - 6);
    expect(downEntry.rankDelta).toEqual({ type: "down", steps: 3 });
  });

  it('should set rankDelta to "new" if no prevScore but world history exists', () => {
    const worldWithHistory = createWorldFixture({
      heyas: new Map(),
      history: { ledger: [mockBashoResult()] },
      narrative: { events: { version: "1.0.0" as const, log: [], dedupe: {} } },
    });

    const entry = projectRosterEntry(baseRikishi, worldWithHistory);
    expect(entry.rankDelta).toEqual({ type: "new", steps: 0 });
  });

  it("should not set rankDelta if no prevScore and no world history", () => {
    const worldNoHistory = createWorldFixture({
      heyas: new Map(),
      history: { ledger: [] },
      narrative: { events: { version: "1.0.0" as const, log: [], dedupe: {} } },
    });

    const entry1 = projectRosterEntry(baseRikishi);
    expect(entry1.rankDelta).toBeUndefined();

    const entry2 = projectRosterEntry(baseRikishi, worldNoHistory);
    expect(entry2.rankDelta).toBeUndefined();
  });
});

describe("projectRikishi - new band calculations", () => {
  const baseWorld = createWorldFixture({
    year: 2020,
    heyas: new Map([["h1", createHeyaFixture("h1", { name: "Test Heya" })]]),
    rikishi: new Map(),
    narrative: { events: { version: "1.0.0" as const, log: [], dedupe: {} } },
  });

  it("should expose debutYear and calculate yearsActive", () => {
    const rikishi = createRikishiFixture("r1", {
      shikona: "Testyama",
      heyaId: "h1",
      debutYear: 2010,
    });

    const projected = projectRikishi(rikishi, baseWorld);
    expect(projected.debutYear).toBe(2010);
    expect(projected.yearsActive).toBe(10); // baseWorld.year is 2020
  });

  it("should leave debutYear and yearsActive undefined when debutYear is unset", () => {
    const rikishi = createRikishiFixture("r1", {
      shikona: "Testyama",
      heyaId: "h1",
    });

    const projected = projectRikishi(rikishi, baseWorld);
    expect(projected.debutYear).toBeUndefined();
    expect(projected.yearsActive).toBeUndefined();
  });

  it("should calculate age band correctly based on birth year", () => {
    const rikishi = createRikishiFixture("r1", {
      shikona: "Testyama",
      heyaId: "h1",
      birthYear: 2000, // 20 years old
      height: 175,
      weight: 85,
    });

    const projected = projectRikishi(rikishi, baseWorld);
    expect(projected.age).toBe(20);
    expect(projected.ageBand).toEqual(expect.any(String));
    expect(projected.ageDescriptor).toEqual(expect.any(String));
  });

  it("should calculate weight band correctly", () => {
    const rikishi = createRikishiFixture("r1", {
      shikona: "Testyama",
      heyaId: "h1",
      birthYear: 2000,
      height: 175,
      weight: 120, // Heavy weight
    });

    const projected = projectRikishi(rikishi, baseWorld);
    expect(projected.weight).toBe(120);
    expect(projected.weightBand).toEqual(expect.any(String));
    expect(projected.weightDescriptor).toEqual(expect.any(String));
  });

  it("should calculate height band correctly", () => {
    const rikishi = createRikishiFixture("r1", {
      shikona: "Testyama",
      heyaId: "h1",
      birthYear: 2000,
      height: 190, // Tall
      weight: 85,
    });

    const projected = projectRikishi(rikishi, baseWorld);
    expect(projected.height).toBe(190);
    expect(projected.heightBand).toEqual(expect.any(String));
    expect(projected.heightDescriptor).toEqual(expect.any(String));
  });

  it("should include all new descriptor fields in UIRikishi", () => {
    const rikishi = createRikishiFixture("r1", {
      shikona: "Testyama",
      heyaId: "h1",
      birthYear: 1995,
      height: 180,
      weight: 95,
    });

    const projected = projectRikishi(rikishi, baseWorld);
    expect(projected).toHaveProperty("ageBand");
    expect(projected).toHaveProperty("weightBand");
    expect(projected).toHaveProperty("heightBand");
    expect(projected).toHaveProperty("ageDescriptor");
    expect(projected).toHaveProperty("weightDescriptor");
    expect(projected).toHaveProperty("heightDescriptor");
  });

  it("should project combatArchetype from combatProfile", () => {
    const rikishi = createRikishiFixture("r1", {
      shikona: "Testyama",
      heyaId: "h1",
      birthYear: 1995,
      height: 180,
      weight: 95,
    });

    const projected = projectRikishi(rikishi, baseWorld);
    expect(projected.combatArchetype).toBe(rikishi.combatProfile?.archetype);
  });

  it("should default combatArchetype to 'hybrid' when combatProfile is missing", () => {
    const rikishi = createRikishiFixture("r1", {
      shikona: "Testyama",
      heyaId: "h1",
      birthYear: 1995,
      height: 180,
      weight: 95,
    });
    // Deliberate malformed input: legacy rikishi may lack a combat profile —
    // the projection must fall back to hybrid.
    const partial: Partial<typeof rikishi> = { ...rikishi };
    delete partial.combatProfile;
    const malformed = malformedInput<typeof rikishi>(partial, "missing combatProfile must project as hybrid");

    const projected = projectRikishi(malformed, baseWorld);
    expect(projected.combatArchetype).toBe("hybrid");
  });

  it("should include mochikyukinPoints in achievements", () => {
    const rikishi = createRikishiFixture("r1", {
      shikona: "Testyama",
      heyaId: "h1",
      birthYear: 1995,
      height: 180,
      weight: 95,
    });
    rikishi.stats.achievements!.mochikyukinPoints = 42;

    const projected = projectRikishi(rikishi, baseWorld);
    expect(projected.achievements.mochikyukinPoints).toBe(42);
  });

  it("should default mochikyukinPoints to 0 when not set", () => {
    const rikishi = createRikishiFixture("r1", {
      shikona: "Testyama",
      heyaId: "h1",
      birthYear: 1995,
      height: 180,
      weight: 95,
    });

    const projected = projectRikishi(rikishi, baseWorld);
    expect(projected.achievements.mochikyukinPoints).toBe(0);
  });
});

describe("projectRikishi - economics DTO projection", () => {
  const baseWorld = createWorldFixture({
    year: 2020,
    heyas: new Map([["h1", createHeyaFixture("h1", { name: "Test Heya" })]]),
    rikishi: new Map(),
    narrative: { events: { version: "1.0.0" as const, log: [], dedupe: {} } },
  });

  it("exposes totalEarnings and cash from economics", () => {
    const rikishi = createRikishiFixture("r1", {
      shikona: "Testyama",
      heyaId: "h1",
      birthYear: 1995,
      height: 180,
      weight: 95,
      economics: {
        cash: 100000,
        retirementFund: 50000,
        careerKenshoWon: 3,
        kinboshiCount: 2,
        totalEarnings: 500000,
        currentBashoEarnings: 21000,
        popularity: 75,
      },
    });

    const projected = projectRikishi(rikishi, baseWorld);
    expect(projected.totalEarnings).toBe(500000);
    expect(projected.cash).toBe(100000);
  });

  it("defaults economics fields to 0 when economics is undefined", () => {
    const rikishi = createRikishiFixture("r1", {
      shikona: "Testyama",
      heyaId: "h1",
      birthYear: 1995,
      height: 180,
      weight: 95,
    });

    const projected = projectRikishi(rikishi, baseWorld);
    expect(projected.totalEarnings).toBe(0);
    expect(projected.cash).toBe(0);
    expect(projected.retirementFund).toBe(0);
  });
});

describe("projectRikishi - agency disposition (loyaltyBand)", () => {
  const baseWorld = createWorldFixture({
    year: 2020,
    heyas: new Map([["h1", createHeyaFixture("h1", { name: "Test Heya" })]]),
    rikishi: new Map(),
    narrative: { events: { version: "1.0.0" as const, log: [], dedupe: {} } },
  });

  it("surfaces the weekly loyalty band written by the agency phase", () => {
    const rikishi = createRikishiFixture("r1", {
      shikona: "Testyama",
      heyaId: "h1",
      agency: {
        satisfaction: 20,
        restlessness: 78,
        loyaltyBand: "discontent",
        deniedCount: 2,
        grantedCount: 0,
        lastEvaluatedWeek: 30,
      },
    });

    const projected = projectRikishi(rikishi, baseWorld);
    expect(projected.loyaltyBand).toBe("discontent");
  });

  it("leaves loyaltyBand undefined before the first weekly evaluation", () => {
    const rikishi = createRikishiFixture("r1", { shikona: "Testyama", heyaId: "h1" });

    const projected = projectRikishi(rikishi, baseWorld);
    expect(projected.loyaltyBand).toBeUndefined();
  });
});

describe("projectRikishi - division records", () => {
  const baseWorld = createWorldFixture({
    year: 2020,
    heyas: new Map([["h1", createHeyaFixture("h1", { name: "Test Heya" })]]),
    rikishi: new Map(),
    narrative: { events: { version: "1.0.0" as const, log: [], dedupe: {} } },
  });

  it("surfaces the per-division W-L ledger tracked by boutResultApplier", () => {
    const rikishi = createRikishiFixture("r1", {
      shikona: "Testyama",
      heyaId: "h1",
      divisionRecords: {
        makuuchi: { wins: 42, losses: 33 },
        juryo: { wins: 55, losses: 20 },
        makushita: { wins: 30, losses: 12 },
        sandanme: { wins: 10, losses: 4 },
        jonidan: { wins: 6, losses: 1 },
        jonokuchi: { wins: 7, losses: 0 },
      },
    });

    const projected = projectRikishi(rikishi, baseWorld);
    expect(projected.divisionRecords?.makuuchi).toEqual({ wins: 42, losses: 33 });
    expect(projected.divisionRecords?.jonokuchi).toEqual({ wins: 7, losses: 0 });
  });
});
