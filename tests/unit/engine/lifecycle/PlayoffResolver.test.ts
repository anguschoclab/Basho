import { describe, it, expect } from "vitest";
import { resolvePlayoffs } from "@/engine/lifecycle/PlayoffResolver";
import type { Rikishi } from "@/engine/types/rikishi";
import type { BashoState, BashoName } from "@/engine/types/basho";
import { MockFactory } from "@tests/helpers/utils/MockFactory";

function makeRikishi(id: string, overrides: Partial<Rikishi> = {}): Rikishi {
  return MockFactory.createRikishi(id, {
    division: "makuuchi",
    rank: "maegashira",
    heyaId: "test-heya",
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
    },
    ...overrides,
  });
}

function makeBasho(): BashoState {
  return {
    id: "test-basho",
    year: 2026,
    bashoNumber: 1,
    bashoName: "hatsu" as BashoName,
    day: 15,
    matches: [],
    standings: new Map(),
    isActive: true,
  };
}

describe("PlayoffResolver (Bug 13 - missing injury side-effects)", () => {
  it("Test 14.1: resolves single-elimination playoff with 2 rikishi", () => {
    const r1 = makeRikishi("r1", { rank: "yokozuna" });
    const r2 = makeRikishi("r2", { rank: "ozeki" });
    const basho = makeBasho();
    const world = MockFactory.createWorld({
      rikishi: new Map([
        ["r1", r1],
        ["r2", r2],
      ]),
      currentBasho: basho,
      economy: { sponsorPool: { sponsors: new Map(), koenkais: new Map() } as any },
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });
    const result = resolvePlayoffs(world, basho, ["r1", "r2"]);
    expect(result).toBeDefined();
    expect(result.winner).toBeDefined();
  });

  it("Test 14.2: resolves playoff with 3 rikishi", () => {
    const rikishi = new Map<string, Rikishi>();
    for (let i = 1; i <= 3; i++) rikishi.set(`r${i}`, makeRikishi(`r${i}`));
    const basho = makeBasho();
    const world = MockFactory.createWorld({
      rikishi,
      currentBasho: basho,
      economy: { sponsorPool: { sponsors: new Map(), koenkais: new Map() } as any },
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });
    const result = resolvePlayoffs(world, basho, ["r1", "r2", "r3"]);
    expect(result).toBeDefined();
    expect(result.winner).toBeDefined();
  });

  it("Test 14.3: resolves playoff with 4 rikishi", () => {
    const rikishi = new Map<string, Rikishi>();
    for (let i = 1; i <= 4; i++) rikishi.set(`r${i}`, makeRikishi(`r${i}`));
    const basho = makeBasho();
    const world = MockFactory.createWorld({
      rikishi,
      currentBasho: basho,
      economy: { sponsorPool: { sponsors: new Map(), koenkais: new Map() } as any },
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });
    const result = resolvePlayoffs(world, basho, ["r1", "r2", "r3", "r4"]);
    expect(result).toBeDefined();
    expect(result.winner).toBeDefined();
  });

  it("Test 14.4: sets match.result on playoff matches", () => {
    const r1 = makeRikishi("r1");
    const r2 = makeRikishi("r2");
    const basho = makeBasho();
    const world = MockFactory.createWorld({
      rikishi: new Map([
        ["r1", r1],
        ["r2", r2],
      ]),
      currentBasho: basho,
      economy: { sponsorPool: { sponsors: new Map(), koenkais: new Map() } as any },
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });
    const result = resolvePlayoffs(world, basho, ["r1", "r2"]);
    expect(result.matches).toBeDefined();
    expect(result.matches.length).toBeGreaterThan(0);
    expect(result.matches[0].result).toBeDefined();
  });

  it("Test 14.5: handles single rikishi (no playoff needed)", () => {
    const r1 = makeRikishi("r1");
    const basho = makeBasho();
    const world = MockFactory.createWorld({ rikishi: new Map([["r1", r1]]), currentBasho: basho });
    const result = resolvePlayoffs(world, basho, ["r1"]);
    expect(result.winner).toBe("r1");
  });

  it("Test 14.6: handles empty candidates gracefully", () => {
    const basho = makeBasho();
    const world = MockFactory.createWorld({ currentBasho: basho });
    expect(() => resolvePlayoffs(world, basho, [])).not.toThrow();
  });

  it("Test 14.7: handles missing rikishi gracefully", () => {
    const basho = makeBasho();
    const world = MockFactory.createWorld({ currentBasho: basho });
    expect(() => resolvePlayoffs(world, basho, ["ghost1", "ghost2"])).not.toThrow();
  });

  it("Test 14.8: playoff winner should be one of the candidates", () => {
    const r1 = makeRikishi("r1");
    const r2 = makeRikishi("r2");
    const basho = makeBasho();
    const world = MockFactory.createWorld({
      rikishi: new Map([
        ["r1", r1],
        ["r2", r2],
      ]),
      currentBasho: basho,
      economy: { sponsorPool: { sponsors: new Map(), koenkais: new Map() } as any },
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });
    const result = resolvePlayoffs(world, basho, ["r1", "r2"]);
    expect(["r1", "r2"]).toContain(result.winner);
  });

  it("Test 14.9: kettei-sen happens on senshuraku (day 15), not a fictional day 16", () => {
    const r1 = makeRikishi("r1");
    const r2 = makeRikishi("r2");
    const basho = makeBasho();
    const world = MockFactory.createWorld({
      rikishi: new Map([
        ["r1", r1],
        ["r2", r2],
      ]),
      currentBasho: basho,
      economy: { sponsorPool: { sponsors: new Map(), koenkais: new Map() } as any },
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });
    const result = resolvePlayoffs(world, basho, ["r1", "r2"]);
    for (const m of result.matches) {
      expect(m.day).toBe(15);
    }
  });

  it("Test 14.9b: multi-round playoffs stay on day 15 with unique boutIds", () => {
    const rikishi = new Map<string, Rikishi>();
    for (let i = 1; i <= 4; i++) rikishi.set(`r${i}`, makeRikishi(`r${i}`));
    const basho = makeBasho();
    const world = MockFactory.createWorld({
      rikishi,
      currentBasho: basho,
      economy: { sponsorPool: { sponsors: new Map(), koenkais: new Map() } as any },
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });
    const result = resolvePlayoffs(world, basho, ["r1", "r2", "r3", "r4"]);
    const ids = result.matches.map((m) => m.boutId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of result.matches) expect(m.day).toBe(15);
  });

  it("Test 14.9c: a two-way kettei-sen puts the higher-ranked rikishi on the east side", () => {
    const m1 = makeRikishi("m1", { rank: "maegashira", rankNumber: 10 });
    const y1 = makeRikishi("y1", { rank: "yokozuna" });
    const basho = makeBasho();
    const world = MockFactory.createWorld({
      rikishi: new Map([
        ["m1", m1],
        ["y1", y1],
      ]),
      currentBasho: basho,
      economy: { sponsorPool: { sponsors: new Map(), koenkais: new Map() } as any },
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });
    const result = resolvePlayoffs(world, basho, ["m1", "y1"]);
    expect(result.matches[0].eastRikishiId).toBe("y1");
    expect(result.matches[0].westRikishiId).toBe("m1");
  });

  it("Test 14.10: resolves playoff with odd number (bye handling)", () => {
    const rikishi = new Map<string, Rikishi>();
    for (let i = 1; i <= 5; i++) rikishi.set(`r${i}`, makeRikishi(`r${i}`));
    const basho = makeBasho();
    const world = MockFactory.createWorld({
      rikishi,
      currentBasho: basho,
      economy: { sponsorPool: { sponsors: new Map(), koenkais: new Map() } as any },
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });
    const result = resolvePlayoffs(world, basho, ["r1", "r2", "r3", "r4", "r5"]);
    expect(result.winner).toBeDefined();
    expect(["r1", "r2", "r3", "r4", "r5"]).toContain(result.winner);
  });
});

describe("PlayoffResolver — tomoe-sen (JSA 3-way playoff)", () => {
  const makeWorld = (ids: string[], basho: BashoState) =>
    MockFactory.createWorld({
      rikishi: new Map(ids.map((id) => [id, makeRikishi(id)])),
      currentBasho: basho,
      economy: { sponsorPool: { sponsors: new Map(), koenkais: new Map() } as any },
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });
  const makeBashoFor = (year: number, bashoName: BashoName): BashoState => ({
    ...makeBasho(),
    year,
    bashoName,
  });

  it("champion must win at least 2 playoff bouts — no bye-champion (all seeds)", () => {
    for (const year of [2025, 2026, 2027]) {
      for (const bashoName of [
        "hatsu",
        "haru",
        "natsu",
        "nagoya",
        "aki",
        "kyushu",
      ] as BashoName[]) {
        const basho = makeBashoFor(year, bashoName);
        const world = makeWorld(["r1", "r2", "r3"], basho);
        const result = resolvePlayoffs(world, basho, ["r1", "r2", "r3"]);
        const winnerBouts = result.matches.filter(
          (m) => m.result?.winnerRikishiId === result.winner
        );
        expect(
          winnerBouts.length,
          `${year}-${bashoName}: champion ${result.winner} won ${winnerBouts.length} bout(s)`
        ).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("champion's wins are consecutive at the tail (first to two straight wins)", () => {
    const basho = makeBasho();
    const world = makeWorld(["r1", "r2", "r3"], basho);
    const result = resolvePlayoffs(world, basho, ["r1", "r2", "r3"]);
    const { matches, winner } = result;
    expect(matches.length).toBeGreaterThanOrEqual(2);
    expect(matches[matches.length - 1].result?.winnerRikishiId).toBe(winner);
    expect(matches[matches.length - 2].result?.winnerRikishiId).toBe(winner);
  });

  it("every candidate fights within the first two bouts (round-robin seeding)", () => {
    const basho = makeBasho();
    const world = makeWorld(["r1", "r2", "r3"], basho);
    const result = resolvePlayoffs(world, basho, ["r1", "r2", "r3"]);
    const participants = new Set<string>();
    for (const m of result.matches.slice(0, 2)) {
      participants.add(m.eastRikishiId);
      participants.add(m.westRikishiId);
    }
    expect(participants.size).toBe(3);
  });

  it("if the playoff runs past 2 bouts, an earlier loser returns (not eliminated)", () => {
    const basho = makeBasho();
    const world = makeWorld(["r1", "r2", "r3"], basho);
    const result = resolvePlayoffs(world, basho, ["r1", "r2", "r3"]);
    if (result.matches.length >= 3) {
      const firstLoser = result.matches[0].result?.loserRikishiId;
      const reappears = result.matches
        .slice(1)
        .some((m) => m.eastRikishiId === firstLoser || m.westRikishiId === firstLoser);
      expect(reappears).toBe(true);
    }
    expect(["r1", "r2", "r3"]).toContain(result.winner);
  });

  it("is deterministic — identical inputs produce identical tomoe-sen sequence", () => {
    const basho = makeBasho();
    const run = () =>
      resolvePlayoffs(makeWorld(["r1", "r2", "r3"], basho), basho, ["r1", "r2", "r3"]);
    const a = run();
    const b = run();
    expect(a.winner).toBe(b.winner);
    expect(a.matches.map((m) => m.result?.winnerRikishiId)).toEqual(
      b.matches.map((m) => m.result?.winnerRikishiId)
    );
  });

  it("a 3-man tomoe-sen always terminates (bounded cycle)", () => {
    const basho = makeBasho();
    const world = makeWorld(["r1", "r2", "r3"], basho);
    const result = resolvePlayoffs(world, basho, ["r1", "r2", "r3"]);
    // Two-consecutive-wins normally settles it in ≤9 bouts; a kuji fallback
    // bounds it absolutely. Either way it must terminate with a winner.
    expect(result.matches.length).toBeLessThanOrEqual(12);
    expect(["r1", "r2", "r3"]).toContain(result.winner);
  });
});

describe("PlayoffResolver — kinboshi exclusion (honbasho-only rule)", () => {
  it("maegashira beating yokozuna in a playoff earns NO kinboshi and does not mutate achievements", () => {
    // Dominant maegashira vs weak yokozuna so the upset is deterministic.
    const m1 = makeRikishi("m1", {
      rank: "maegashira",
      stats: {
        power: 99,
        speed: 99,
        technique: 99,
        weight: 160,
        stamina: 99,
        mental: 99,
        adaptability: 99,
        balance: 99,
        aggression: 80,
        experience: 99,
        achievements: {
          kinboshiEarned: 0,
          ginboshiEarned: 0,
          kinboshiConceded: 0,
          ginboshiConceded: 0,
          specialPrizes: { shukunSho: 0, kantoSho: 0, ginoSho: 0 },
          mochikyukinPoints: 0,
        },
      },
    });
    const y1 = makeRikishi("y1", {
      rank: "yokozuna",
      stats: {
        power: 10,
        speed: 10,
        technique: 10,
        weight: 100,
        stamina: 10,
        mental: 10,
        adaptability: 10,
        balance: 10,
        aggression: 10,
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
    });
    const basho = makeBasho();
    const world = MockFactory.createWorld({
      rikishi: new Map([
        ["m1", m1],
        ["y1", y1],
      ]),
      currentBasho: basho,
      economy: { sponsorPool: { sponsors: new Map(), koenkais: new Map() } as any },
      rivalriesState: { pairs: {}, version: "1.0.0" },
    });

    const { matches } = resolvePlayoffs(world, basho, ["m1", "y1"]);

    // Fixture must actually produce the maegashira upset — otherwise the
    // kinboshi assertions below are vacuous.
    expect(matches[0].result?.winnerRikishiId).toBe("m1");

    // No kinboshi facts may be stamped and neither rikishi's live
    // achievements object may mutate.
    for (const m of matches) {
      expect(m.result?.isKinboshi).toBeFalsy();
      expect(m.result?.awardFact).toBeUndefined();
      expect(m.result?.awards ?? []).toHaveLength(0);
    }
    expect(m1.stats.achievements?.kinboshiEarned ?? 0).toBe(0);
    expect(y1.stats.achievements?.kinboshiConceded ?? 0).toBe(0);
  });
});
