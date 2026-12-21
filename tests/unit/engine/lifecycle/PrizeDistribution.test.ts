import { describe, it, expect } from "vitest";
import { distributePrizes } from "@/engine/lifecycle/PrizeDistribution";
import type { Rikishi } from "@/engine/types/rikishi";
import type { MatchSchedule, BoutResult, BashoState, BashoName } from "@/engine/types/basho";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";

function makeRikishi(id: string, overrides: Partial<Rikishi> = {}): Rikishi {
  return mockRikishi(id, {
    division: "makuuchi",
    rank: "maegashira",
    heyaId: "test-heya",
    economics: {
      cash: 0,
      retirementFund: 0,
      careerKenshoWon: 0,
      kinboshiCount: 0,
      totalEarnings: 0,
      currentBashoEarnings: 0,
      popularity: 50,
    },
    stats: {
      power: 60,
      speed: 60,
      technique: 60,
      weight: 140,
      stamina: 60,
      mental: 60,
      adaptability: 60,
      balance: 60,
      aggression: 60,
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
    ...overrides,
  });
}

function makeResult(
  boutId: string,
  winnerId: string,
  loserId: string,
  kimarite: string = "yorikiri"
): BoutResult {
  return {
    boutId,
    winner: "east",
    winnerRikishiId: winnerId,
    loserRikishiId: loserId,
    kimarite,
    kimariteName: kimarite,
    stance: "migi-yotsu",
    tachiaiWinner: "east",
    duration: 5.2,
    upset: false,
    isKinboshi: false,
    log: [],
    kenshoEnvelopes: 0,
    momentumScore: 0,
    inBoutInjury: null,
    isTimeout: false,
  } as BoutResult;
}

function makeMatchesForRikishi(
  winnerId: string,
  wins: number,
  opponents: string[]
): MatchSchedule[] {
  const matches: MatchSchedule[] = [];
  for (let i = 0; i < wins; i++) {
    const oppId = opponents[i] ?? `opp${i}`;
    const result = makeResult(`b${i}`, winnerId, oppId);
    matches.push({
      boutId: `b${i}`,
      day: i + 1,
      eastRikishiId: winnerId,
      westRikishiId: oppId,
      result,
    });
  }
  return matches;
}

describe("PrizeDistribution — W AA sanshō ordinals", () => {
  it("names the career ordinal in the ceremony for a repeat winner", () => {
    const m1 = makeRikishi("m1", {
      rank: "maegashira",
      stats: {
        power: 60,
        speed: 60,
        technique: 60,
        weight: 140,
        stamina: 60,
        mental: 60,
        adaptability: 60,
        balance: 60,
        aggression: 60,
        experience: 10,
        achievements: {
          kinboshiEarned: 0,
          ginboshiEarned: 0,
          kinboshiConceded: 0,
          ginboshiConceded: 0,
          specialPrizes: { shukunSho: 1, kantoSho: 0, ginoSho: 0 },
          mochikyukinPoints: 0,
        },
      },
    });
    const y1 = makeRikishi("y1", { rank: "yokozuna" });
    const opps = ["y1", "o2", "o3", "o4", "o5", "o6", "o7", "o8"];
    const matches = makeMatchesForRikishi("m1", 8, opps);
    const rikishiMap = new Map([
      ["m1", m1],
      ["y1", y1],
    ]);
    for (let i = 2; i <= 8; i++)
      rikishiMap.set(`o${i}`, makeRikishi(`o${i}`, { rank: "maegashira" }));
    const basho: BashoState = {
      id: "test-basho",
      year: 2026,
      bashoNumber: 1,
      bashoName: "hatsu" as BashoName,
      day: 15,
      matches,
      standings: new Map([["m1", { wins: 8, losses: 7 }]]),
      isActive: true,
    };
    const world = MockFactory.createWorld({ rikishi: rikishiMap, currentBasho: basho });
    const { impact } = distributePrizes(world, basho, "y1");

    const awardEvents = (impact.events ?? []).filter((e) => e.type === "AWARD_CONFERRED");
    const m1Event = awardEvents.find((e) => e.rikishiId === "m1");
    const narrative = (m1Event?.data?.narrative ?? []) as { text: string }[];
    const text = narrative.map((l) => l.text).join("\n");
    expect(text).toMatch(/second/i);
  });
});

describe("PrizeDistribution (Bug 11 - sansho popularity)", () => {
  it("Test 12.1: yokozuna yusho winner receives no sansho update (yusho prize handled in BashoHistory)", () => {
    const winner = makeRikishi("w1", { rank: "yokozuna" });
    const basho: BashoState = {
      id: "test-basho",
      year: 2026,
      bashoNumber: 1,
      bashoName: "hatsu" as BashoName,
      day: 15,
      matches: [],
      standings: new Map([["w1", { wins: 15, losses: 0 }]]),
      isActive: true,
    };
    const world = MockFactory.createWorld({
      rikishi: new Map([["w1", winner]]),
      currentBasho: basho,
    });
    const { impact } = distributePrizes(world, basho, "w1");
    expect(impact.entities?.rikishiUpdates?.has("w1") ?? false).toBe(false);
  });

  it("Test 12.2: distributes sansho prizes with achievements", () => {
    const m1 = makeRikishi("m1", { rank: "maegashira" });
    const y1 = makeRikishi("y1", { rank: "yokozuna" });
    // m1 beats yokozuna + 7 more = 8 wins
    const opps = ["y1", "o2", "o3", "o4", "o5", "o6", "o7", "o8"];
    const matches = makeMatchesForRikishi("m1", 8, opps);
    const rikishiMap = new Map([
      ["m1", m1],
      ["y1", y1],
    ]);
    for (let i = 2; i <= 8; i++)
      rikishiMap.set(`o${i}`, makeRikishi(`o${i}`, { rank: "maegashira" }));
    const basho: BashoState = {
      id: "test-basho",
      year: 2026,
      bashoNumber: 1,
      bashoName: "hatsu" as BashoName,
      day: 15,
      matches,
      standings: new Map([["m1", { wins: 8, losses: 7 }]]),
      isActive: true,
    };
    const world = MockFactory.createWorld({ rikishi: rikishiMap, currentBasho: basho });
    const { prizes, impact } = distributePrizes(world, basho, "y1");
    expect(prizes.shukunsho).toEqual(["m1"]);
  });

  it("Test 12.3: sansho prize should apply popularity boost (Bug 11)", () => {
    const m1 = makeRikishi("m1", {
      rank: "maegashira",
      economics: {
        cash: 0,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 0,
        currentBashoEarnings: 0,
        popularity: 50,
      },
    });
    const y1 = makeRikishi("y1", { rank: "yokozuna" });
    const opps = ["y1", "o2", "o3", "o4", "o5", "o6", "o7", "o8"];
    const matches = makeMatchesForRikishi("m1", 8, opps);
    const rikishiMap = new Map([
      ["m1", m1],
      ["y1", y1],
    ]);
    for (let i = 2; i <= 8; i++)
      rikishiMap.set(`o${i}`, makeRikishi(`o${i}`, { rank: "maegashira" }));
    const basho: BashoState = {
      id: "test-basho",
      year: 2026,
      bashoNumber: 1,
      bashoName: "hatsu" as BashoName,
      day: 15,
      matches,
      standings: new Map([["m1", { wins: 8, losses: 7 }]]),
      isActive: true,
    };
    const world = MockFactory.createWorld({ rikishi: rikishiMap, currentBasho: basho });
    const { impact } = distributePrizes(world, basho, "y1");
    const m1Update = impact.entities?.rikishiUpdates?.get("m1");
    // After Bug 11 fix, popularity should be boosted from 50
    expect(m1Update?.economics?.popularity).toBeGreaterThan(50);
  });

  it("Test 12.4: handles empty basho gracefully", () => {
    const basho: BashoState = {
      id: "test-basho",
      year: 2026,
      bashoNumber: 1,
      bashoName: "hatsu" as BashoName,
      day: 15,
      matches: [],
      standings: new Map(),
      isActive: true,
    };
    const world = MockFactory.createWorld({ currentBasho: basho });
    expect(() => distributePrizes(world, basho, "nobody")).not.toThrow();
  });

  it("Test 12.5: handles missing yusho winner gracefully", () => {
    const basho: BashoState = {
      id: "test-basho",
      year: 2026,
      bashoNumber: 1,
      bashoName: "hatsu" as BashoName,
      day: 15,
      matches: [],
      standings: new Map(),
      isActive: true,
    };
    const world = MockFactory.createWorld({ currentBasho: basho });
    expect(() => distributePrizes(world, basho, "ghost")).not.toThrow();
  });

  it("Test 12.6: splits sansho prize money into cash and retirement fund", () => {
    const m1 = makeRikishi("m1", { rank: "maegashira" });
    const y1 = makeRikishi("y1", { rank: "yokozuna" });
    const opps = ["y1", "o2", "o3", "o4", "o5", "o6", "o7", "o8"];
    const matches = makeMatchesForRikishi("m1", 8, opps);
    const rikishiMap = new Map([
      ["m1", m1],
      ["y1", y1],
    ]);
    for (let i = 2; i <= 8; i++)
      rikishiMap.set(`o${i}`, makeRikishi(`o${i}`, { rank: "maegashira" }));
    const basho: BashoState = {
      id: "test-basho",
      year: 2026,
      bashoNumber: 1,
      bashoName: "hatsu" as BashoName,
      day: 15,
      matches,
      standings: new Map([["m1", { wins: 8, losses: 7 }]]),
      isActive: true,
    };
    const world = MockFactory.createWorld({ rikishi: rikishiMap, currentBasho: basho });
    const { impact } = distributePrizes(world, basho, "y1");
    const m1Update = impact.entities?.rikishiUpdates?.get("m1");
    expect(m1Update?.economics?.cash ?? 0).toBeGreaterThan(0);
    expect(m1Update?.economics?.retirementFund ?? 0).toBeGreaterThan(0);
  });

  it("Test 12.7: does not award sansho to yokozuna/ozeki", () => {
    const yokozuna = makeRikishi("y1", { rank: "yokozuna" });
    const basho: BashoState = {
      id: "test-basho",
      year: 2026,
      bashoNumber: 1,
      bashoName: "hatsu" as BashoName,
      day: 15,
      matches: [],
      standings: new Map([["y1", { wins: 14, losses: 1 }]]),
      isActive: true,
    };
    const world = MockFactory.createWorld({
      rikishi: new Map([["y1", yokozuna]]),
      currentBasho: basho,
    });
    const { prizes } = distributePrizes(world, basho, "y1");
    expect(prizes.shukunsho).toEqual([]);
    expect(prizes.kantosho).toEqual([]);
    expect(prizes.ginoSho).toEqual([]);
  });

  it("Test 12.8: handles all three sansho prizes at once", () => {
    const m1 = makeRikishi("m1", { rank: "maegashira" });
    const m2 = makeRikishi("m2", { rank: "maegashira" });
    const m3 = makeRikishi("m3", { rank: "maegashira" });
    const y1 = makeRikishi("y1", { rank: "yokozuna" });
    const rikishiMap = new Map([
      ["m1", m1],
      ["m2", m2],
      ["m3", m3],
      ["y1", y1],
    ]);
    const matches: MatchSchedule[] = [];
    // m1 beats yokozuna + 7 = shukunsho
    matches.push(
      ...makeMatchesForRikishi("m1", 8, ["y1", "o2", "o3", "o4", "o5", "o6", "o7", "o8"])
    );
    // m2 gets 10 wins = kantosho
    matches.push(
      ...makeMatchesForRikishi("m2", 10, [
        "o2",
        "o3",
        "o4",
        "o5",
        "o6",
        "o7",
        "o8",
        "o9",
        "o10",
        "o11",
      ])
    );
    // m3 gets 8 wins with 3+ kimarite = ginoSho
    const kimarites = ["yorikiri", "oshidashi", "uwatenage"];
    for (let i = 0; i < 8; i++) {
      const opp = `m3opp${i}`;
      rikishiMap.set(opp, makeRikishi(opp, { rank: "maegashira" }));
      const result = makeResult(`m3b${i}`, "m3", opp, kimarites[i % 3]);
      matches.push({
        boutId: `m3b${i}`,
        day: i + 1,
        eastRikishiId: "m3",
        westRikishiId: opp,
        result,
      });
    }
    for (let i = 2; i <= 11; i++) {
      if (!rikishiMap.has(`o${i}`))
        rikishiMap.set(`o${i}`, makeRikishi(`o${i}`, { rank: "maegashira" }));
    }
    const basho: BashoState = {
      id: "test-basho",
      year: 2026,
      bashoNumber: 1,
      bashoName: "hatsu" as BashoName,
      day: 15,
      matches,
      standings: new Map(),
      isActive: true,
    };
    const world = MockFactory.createWorld({ rikishi: rikishiMap, currentBasho: basho });
    const { prizes, impact } = distributePrizes(world, basho, "y1");
    const count = [prizes.shukunsho, prizes.kantosho, prizes.ginoSho].filter(
      (ids) => ids.length > 0
    ).length;
    expect(count).toBe(3);
  });

  it("Test 12.11: a shared prize pays ¥2M to EACH co-winner (JSA: split awards)", () => {
    const m1 = makeRikishi("m1", { rank: "maegashira" });
    const m2 = makeRikishi("m2", { rank: "maegashira" });
    const rikishiMap = new Map([
      ["m1", m1],
      ["m2", m2],
    ]);
    // m1 and m2 tie at 11 wins — shared kantosho.
    const matches: MatchSchedule[] = [
      ...makeMatchesForRikishi(
        "m1",
        11,
        Array.from({ length: 11 }, (_, i) => `a${i}`)
      ),
      ...makeMatchesForRikishi(
        "m2",
        11,
        Array.from({ length: 11 }, (_, i) => `b${i}`)
      ),
    ];
    for (let i = 0; i < 11; i++) {
      rikishiMap.set(`a${i}`, makeRikishi(`a${i}`, { rank: "maegashira" }));
      rikishiMap.set(`b${i}`, makeRikishi(`b${i}`, { rank: "maegashira" }));
    }
    const basho: BashoState = {
      id: "test-basho",
      year: 2026,
      bashoNumber: 1,
      bashoName: "hatsu" as BashoName,
      day: 15,
      matches,
      standings: new Map(),
      isActive: true,
    };
    const world = MockFactory.createWorld({ rikishi: rikishiMap, currentBasho: basho });
    const { prizes, impact } = distributePrizes(world, basho, "nobody");
    expect(prizes.kantosho).toEqual(["m1", "m2"]);
    for (const rid of ["m1", "m2"]) {
      const update = impact.entities?.rikishiUpdates?.get(rid);
      expect(update?.economics?.cash).toBe(1_000_000);
      expect(update?.economics?.retirementFund).toBe(1_000_000);
      expect(update?.economics?.totalEarnings).toBe(2_000_000);
    }
  });

  it("Test 12.12: a multi-prize winner is paid ¥2M per prize won", () => {
    const m1 = makeRikishi("m1", { rank: "maegashira" });
    const y1 = makeRikishi("y1", { rank: "yokozuna" });
    const rikishiMap = new Map([
      ["m1", m1],
      ["y1", y1],
    ]);
    // m1: 11 wins, beats the yokozuna (who takes yusho elsewhere in fixture),
    // 3 distinct kimarite — tops shukun, kanto, and gino simultaneously.
    const matches: MatchSchedule[] = [
      {
        boutId: "b-y",
        day: 1,
        eastRikishiId: "m1",
        westRikishiId: "y1",
        result: makeResult("b-y", "m1", "y1", "yorikiri"),
      },
      {
        boutId: "b-2",
        day: 2,
        eastRikishiId: "m1",
        westRikishiId: "o2",
        result: makeResult("b-2", "m1", "o2", "oshidashi"),
      },
      {
        boutId: "b-3",
        day: 3,
        eastRikishiId: "m1",
        westRikishiId: "o3",
        result: makeResult("b-3", "m1", "o3", "hatakikomi"),
      },
      ...makeMatchesForRikishi(
        "m1",
        8,
        Array.from({ length: 8 }, (_, i) => `o${i + 4}`)
      ),
    ];
    for (let i = 2; i <= 11; i++)
      rikishiMap.set(`o${i}`, makeRikishi(`o${i}`, { rank: "maegashira" }));
    const basho: BashoState = {
      id: "test-basho",
      year: 2026,
      bashoNumber: 1,
      bashoName: "hatsu" as BashoName,
      day: 15,
      matches,
      standings: new Map(),
      isActive: true,
    };
    const world = MockFactory.createWorld({ rikishi: rikishiMap, currentBasho: basho });
    const { prizes, impact } = distributePrizes(world, basho, "y1");
    expect(prizes.shukunsho).toContain("m1");
    expect(prizes.kantosho).toContain("m1");
    expect(prizes.ginoSho).toContain("m1");
    const update = impact.entities?.rikishiUpdates?.get("m1");
    // 3 prizes × ¥2M = ¥6M total, split 50/50 cash/retirement
    expect(update?.economics?.cash).toBe(3_000_000);
    expect(update?.economics?.retirementFund).toBe(3_000_000);
    expect(update?.economics?.totalEarnings).toBe(6_000_000);
    // Achievement counters record all three prizes
    expect(update?.stats?.achievements?.specialPrizes).toEqual({
      shukunSho: 1,
      kantoSho: 1,
      ginoSho: 1,
    });
  });

  it("Test 12.9: handles empty rikishiMap", () => {
    const basho: BashoState = {
      id: "test-basho",
      year: 2026,
      bashoNumber: 1,
      bashoName: "hatsu" as BashoName,
      day: 15,
      matches: [],
      standings: new Map(),
      isActive: true,
    };
    const world = MockFactory.createWorld({ rikishi: new Map(), currentBasho: basho });
    expect(() => distributePrizes(world, basho, "nobody")).not.toThrow();
  });

  it("Test 12.10: returns prizes object and impact", () => {
    const basho: BashoState = {
      id: "test-basho",
      year: 2026,
      bashoNumber: 1,
      bashoName: "hatsu" as BashoName,
      day: 15,
      matches: [],
      standings: new Map(),
      isActive: true,
    };
    const world = MockFactory.createWorld({ currentBasho: basho });
    const result = distributePrizes(world, basho, "nobody");
    expect(Array.isArray(result.prizes.shukunsho)).toBe(true);
    expect(Array.isArray(result.prizes.kantosho)).toBe(true);
    expect(Array.isArray(result.prizes.ginoSho)).toBe(true);
    expect(typeof result.impact).toBe("object");
  });
});
