import { describe, it, expect } from "vitest";
import {
  selectKadobanRikishi,
  selectPromotionCandidates,
  selectYokozunaCandidates,
  selectRecentEvents,
  selectRetiredRikishi,
  selectKimariteStats,
  selectBloodlineRegistry,
} from "@/presenters/selectors";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import { mockRikishi } from "@tests/unit/engine/utils";

describe("selectKadobanRikishi", () => {
  it("should return an empty array if world.competition.ozekiKadoban is undefined", () => {
    const world = {
      competition: { ozekiKadoban: undefined },
      rikishi: new Map(),
    } as unknown as WorldState;

    const result = selectKadobanRikishi(world);
    expect(result).toEqual([]);
  });

  it("should return an empty array if world.competition.ozekiKadoban is empty", () => {
    const world = {
      competition: { ozekiKadoban: {} },
      rikishi: new Map(),
    } as unknown as WorldState;

    const result = selectKadobanRikishi(world);
    expect(result).toEqual([]);
  });

  it("should return Rikishi objects for each ID in ozekiKadoban", () => {
    const r1 = mockRikishi("r1", { rank: "ozeki" });
    const r2 = mockRikishi("r2", { rank: "ozeki" });
    const r3 = mockRikishi("r3", { rank: "ozeki" });

    const rikishiMap = new Map<string, Rikishi>();
    rikishiMap.set("r1", r1);
    rikishiMap.set("r2", r2);
    rikishiMap.set("r3", r3);

    const world = {
      competition: {
        ozekiKadoban: {
          r1: true,
          r3: true,
        },
      },
      rikishi: rikishiMap,
    } as unknown as WorldState;

    const result = selectKadobanRikishi(world);
    expect(result).toHaveLength(2);
    expect(result).toContain(r1);
    expect(result).toContain(r3);
    expect(result).not.toContain(r2);
  });

  it("should skip IDs in ozekiKadoban that do not exist in world.rikishi", () => {
    const r1 = mockRikishi("r1", { rank: "ozeki" });

    const rikishiMap = new Map<string, Rikishi>();
    rikishiMap.set("r1", r1);

    const world = {
      competition: {
        ozekiKadoban: {
          r1: true,
          missing_id: true,
        },
      },
      rikishi: rikishiMap,
    } as unknown as WorldState;

    const result = selectKadobanRikishi(world);
    expect(result).toHaveLength(1);
    expect(result).toContain(r1);
  });

  it("should memoize the result if the world object is the same", () => {
    const r1 = mockRikishi("r1", { rank: "ozeki" });

    const rikishiMap = new Map<string, Rikishi>();
    rikishiMap.set("r1", r1);

    const world = {
      competition: {
        ozekiKadoban: {
          r1: true,
        },
      },
      rikishi: rikishiMap,
    } as unknown as WorldState;

    const result1 = selectKadobanRikishi(world);
    const result2 = selectKadobanRikishi(world);

    // Check strict equality to ensure it's the exact same array reference
    expect(result1).toBe(result2);
  });
});

describe("selectPromotionCandidates", () => {
  it("should return an empty array if there are no rikishi", () => {
    const world = {
      rikishi: new Map(),
    } as unknown as WorldState;

    const result = selectPromotionCandidates(world);
    expect(result).toEqual([]);
  });

  it("should return an empty array if world.rikishi is missing", () => {
    const world = {
      rikishi: undefined,
    } as unknown as WorldState;

    const result = selectPromotionCandidates(world);
    expect(result).toEqual([]);
  });

  it("should return only non-retired sekiwake and komusubi", () => {
    const r1 = mockRikishi("r1", { rank: "sekiwake", isRetired: false });
    const r2 = mockRikishi("r2", { rank: "komusubi", isRetired: false });
    const r3 = mockRikishi("r3", { rank: "ozeki", isRetired: false });
    const r4 = mockRikishi("r4", { rank: "sekiwake", isRetired: true });
    const r5 = mockRikishi("r5", { rank: "maegashira", isRetired: false });

    const rikishiMap = new Map<string, Rikishi>();
    rikishiMap.set("r1", r1);
    rikishiMap.set("r2", r2);
    rikishiMap.set("r3", r3);
    rikishiMap.set("r4", r4);
    rikishiMap.set("r5", r5);

    const world = {
      rikishi: rikishiMap,
    } as unknown as WorldState;

    const result = selectPromotionCandidates(world);
    expect(result).toEqual([r1, r2]);
  });

  it("should memoize the result if the world object is the same", () => {
    const r1 = mockRikishi("r1", { rank: "sekiwake", isRetired: false });

    const rikishiMap = new Map<string, Rikishi>();
    rikishiMap.set("r1", r1);

    const world = {
      rikishi: rikishiMap,
    } as unknown as WorldState;

    const result1 = selectPromotionCandidates(world);
    const result2 = selectPromotionCandidates(world);

    // Check strict equality to ensure it's the exact same array reference
    expect(result1).toBe(result2);
  });
});

describe("selectYokozunaCandidates", () => {
  it("should return an empty array if there are no rikishi", () => {
    const world = {
      rikishi: new Map(),
    } as unknown as WorldState;

    const result = selectYokozunaCandidates(world);
    expect(result).toEqual([]);
  });

  it("should return an empty array if world.rikishi is missing", () => {
    const world = {
      rikishi: undefined,
    } as unknown as WorldState;

    const result = selectYokozunaCandidates(world);
    expect(result).toEqual([]);
  });

  it("should return only non-retired ozeki", () => {
    const r1 = mockRikishi("r1", { rank: "ozeki", isRetired: false });
    const r2 = mockRikishi("r2", { rank: "yokozuna", isRetired: false });
    const r3 = mockRikishi("r3", { rank: "ozeki", isRetired: true });
    const r4 = mockRikishi("r4", { rank: "sekiwake", isRetired: false });

    const rikishiMap = new Map<string, Rikishi>();
    rikishiMap.set("r1", r1);
    rikishiMap.set("r2", r2);
    rikishiMap.set("r3", r3);
    rikishiMap.set("r4", r4);

    const world = {
      rikishi: rikishiMap,
    } as unknown as WorldState;

    const result = selectYokozunaCandidates(world);
    expect(result).toEqual([r1]);
  });

  it("should memoize the result if the world object is the same", () => {
    const r1 = mockRikishi("r1", { rank: "ozeki", isRetired: false });

    const rikishiMap = new Map<string, Rikishi>();
    rikishiMap.set("r1", r1);

    const world = {
      rikishi: rikishiMap,
    } as unknown as WorldState;

    const result1 = selectYokozunaCandidates(world);
    const result2 = selectYokozunaCandidates(world);

    // Check strict equality to ensure it's the exact same array reference
    expect(result1).toBe(result2);
  });
});

describe("selectRecentEvents", () => {
  it("should return empty buckets if there are no events", () => {
    const world = {
      narrative: { events: { version: "1.0.0" as const, log: [], dedupe: {} } },
      week: 10,
    } as unknown as WorldState;

    const result = selectRecentEvents(world);
    expect(result).toEqual({
      media: [],
      economy: [],
      scouting: [],
      training: [],
      career: [],
      rivalry: [],
      governance: [],
      welfare: [],
      basho: [],
      milestone: [],
      facility: [],
      culture: [],
      recoveries: [],
    });
  });

  it("should filter out events older than thisWeek - 1", () => {
    const world = {
      narrative: {
        events: {
          log: [
            {
              id: "e1",
              category: "media",
              week: 8,
              type: "TEST",
              year: 2025,
              phase: "weekly",
              importance: "minor",
              scope: "world",
              title: "",
              summary: "",
              data: {},
            }, // too old
            {
              id: "e2",
              category: "media",
              week: 9,
              type: "TEST",
              year: 2025,
              phase: "weekly",
              importance: "minor",
              scope: "world",
              title: "",
              summary: "",
              data: {},
            }, // valid
            {
              id: "e3",
              category: "media",
              week: 10,
              type: "TEST",
              year: 2025,
              phase: "weekly",
              importance: "minor",
              scope: "world",
              title: "",
              summary: "",
              data: {},
            }, // valid
            {
              id: "e4",
              category: "media",
              week: 11,
              type: "TEST",
              year: 2025,
              phase: "weekly",
              importance: "minor",
              scope: "world",
              title: "",
              summary: "",
              data: {},
            }, // future
          ],
          dedupe: {},
          version: "1.0.0",
        },
      },
      week: 10,
    } as unknown as WorldState;

    const result = selectRecentEvents(world);
    expect(result.media).toHaveLength(2);
    expect(result.media.map((e) => e.id)).toEqual(["e3", "e2"]); // queryEvents sorts newest first
  });

  it("should correctly categorize events based on category and type", () => {
    const world = {
      narrative: {
        events: {
          log: [
            {
              id: "e1",
              category: "misc",
              type: "SCANDAL_MINOR",
              week: 10,
              year: 2025,
              phase: "weekly",
              importance: "minor",
              scope: "world",
              title: "",
              summary: "",
              data: {},
            }, // media via type
            {
              id: "e2",
              category: "economy",
              type: "TEST",
              week: 10,
              year: 2025,
              phase: "weekly",
              importance: "minor",
              scope: "world",
              title: "",
              summary: "",
              data: {},
            }, // economy via category
            {
              id: "e3",
              category: "sponsor",
              type: "TEST",
              week: 10,
              year: 2025,
              phase: "weekly",
              importance: "minor",
              scope: "world",
              title: "",
              summary: "",
              data: {},
            }, // economy via category sponsor
            {
              id: "e4",
              category: "scouting",
              type: "TEST",
              week: 10,
              year: 2025,
              phase: "weekly",
              importance: "minor",
              scope: "world",
              title: "",
              summary: "",
              data: {},
            }, // scouting via category
            {
              id: "e5",
              category: "training",
              type: "TEST",
              week: 10,
              year: 2025,
              phase: "weekly",
              importance: "minor",
              scope: "world",
              title: "",
              summary: "",
              data: {},
            }, // training via category
            {
              id: "e6",
              category: "career",
              type: "TEST",
              week: 10,
              year: 2025,
              phase: "weekly",
              importance: "minor",
              scope: "world",
              title: "",
              summary: "",
              data: {},
            }, // career via category
            {
              id: "e7",
              category: "rivalry",
              type: "TEST",
              week: 10,
              year: 2025,
              phase: "weekly",
              importance: "minor",
              scope: "world",
              title: "",
              summary: "",
              data: {},
            }, // rivalry via category
            {
              id: "e8",
              category: "misc",
              type: "GOVERNANCE_WARNING",
              week: 10,
              year: 2025,
              phase: "weekly",
              importance: "minor",
              scope: "world",
              title: "",
              summary: "",
              data: {},
            }, // governance via type GOVERNANCE
            {
              id: "e9",
              category: "discipline",
              type: "TEST",
              week: 10,
              year: 2025,
              phase: "weekly",
              importance: "minor",
              scope: "world",
              title: "",
              summary: "",
              data: {},
            }, // governance via category discipline
            {
              id: "e10",
              category: "welfare",
              type: "TEST",
              week: 10,
              year: 2025,
              phase: "weekly",
              importance: "minor",
              scope: "world",
              title: "",
              summary: "",
              data: {},
            }, // welfare via category
            {
              id: "e11",
              category: "misc",
              type: "COMPLIANCE_CHECK",
              week: 10,
              year: 2025,
              phase: "weekly",
              importance: "minor",
              scope: "world",
              title: "",
              summary: "",
              data: {},
            }, // welfare via type COMPLIANCE
            {
              id: "e12",
              category: "misc",
              type: "WELFARE_BONUS",
              week: 10,
              year: 2025,
              phase: "weekly",
              importance: "minor",
              scope: "world",
              title: "",
              summary: "",
              data: {},
            }, // welfare via type WELFARE
          ],
          dedupe: {},
          version: "1.0.0",
        },
      },
      week: 10,
    } as unknown as WorldState;

    const result = selectRecentEvents(world);
    expect(result.media.map((e) => e.id)).toEqual(["e1"]);
    expect(result.economy.map((e) => e.id)).toEqual(["e3", "e2"]);
    expect(result.scouting.map((e) => e.id)).toEqual(["e4"]);
    expect(result.training.map((e) => e.id)).toEqual(["e5"]);
    expect(result.career.map((e) => e.id)).toEqual(["e6"]);
    expect(result.rivalry.map((e) => e.id)).toEqual(["e7"]);
    expect(result.governance.map((e) => e.id)).toEqual(["e9", "e8"]);
    expect(result.welfare.map((e) => e.id)).toEqual(["e12", "e11", "e10"]);
  });

  it("should memoize the result if the world object is the same", () => {
    const world = {
      narrative: { events: { version: "1.0.0" as const, log: [], dedupe: {} } },
      week: 10,
    } as unknown as WorldState;

    const result1 = selectRecentEvents(world);
    const result2 = selectRecentEvents(world);

    expect(result1).toBe(result2);
  });
});

describe("selectRetiredRikishi", () => {
  it("should return an empty array if world.historicalRikishi is undefined", () => {
    const world = {
      historicalRikishi: undefined,
    } as unknown as WorldState;

    const result = selectRetiredRikishi(world);
    expect(result).toEqual([]);
  });

  it("should return an empty array if historicalRikishi is an empty Map", () => {
    const world = {
      historicalRikishi: new Map(),
    } as unknown as WorldState;

    const result = selectRetiredRikishi(world);
    expect(result).toEqual([]);
  });

  it("should return all entries from a populated historicalRikishi Map", () => {
    const r1 = mockRikishi("r1");
    const r2 = mockRikishi("r2");
    const r3 = mockRikishi("r3");

    const historical = new Map<string, Rikishi>([
      ["r1", r1],
      ["r2", r2],
      ["r3", r3],
    ]);

    const world = {
      historicalRikishi: historical,
    } as unknown as WorldState;

    const result = selectRetiredRikishi(world);
    expect(result).toHaveLength(3);
    expect(result).toContain(r1);
    expect(result).toContain(r2);
    expect(result).toContain(r3);
  });

  it("should preserve Map insertion order", () => {
    const r1 = mockRikishi("r1");
    const r2 = mockRikishi("r2");
    const r3 = mockRikishi("r3");

    const historical = new Map<string, Rikishi>([
      ["r3", r3],
      ["r1", r1],
      ["r2", r2],
    ]);

    const world = {
      historicalRikishi: historical,
    } as unknown as WorldState;

    const result = selectRetiredRikishi(world);
    expect(result.map((r) => r.id)).toEqual(["r3", "r1", "r2"]);
  });

  it("should memoize the result if the world object is the same", () => {
    const r1 = mockRikishi("r1");

    const world = {
      historicalRikishi: new Map<string, Rikishi>([["r1", r1]]),
    } as unknown as WorldState;

    const result1 = selectRetiredRikishi(world);
    const result2 = selectRetiredRikishi(world);

    // Strict equality: same array reference due to createSelector memoization
    expect(result1).toBe(result2);
  });

  it("should return distinct results for different world objects", () => {
    const r1 = mockRikishi("r1");
    const r2 = mockRikishi("r2");

    const worldA = {
      historicalRikishi: new Map<string, Rikishi>([["r1", r1]]),
    } as unknown as WorldState;
    const worldB = {
      historicalRikishi: new Map<string, Rikishi>([["r2", r2]]),
    } as unknown as WorldState;

    const resultA = selectRetiredRikishi(worldA);
    const resultB = selectRetiredRikishi(worldB);

    expect(resultA).not.toBe(resultB);
    expect(resultA.map((r) => r.id)).toEqual(["r1"]);
    expect(resultB.map((r) => r.id)).toEqual(["r2"]);
  });
});

describe("selectKimariteStats", () => {
  it("returns an empty array if globalKimariteStats is undefined", () => {
    const world = {
      history: { ledger: [], globalKimariteStats: undefined },
    } as unknown as WorldState;
    const result = selectKimariteStats(world);
    expect(result).toEqual([]);
  });

  it("returns an empty array if globalKimariteStats is empty", () => {
    const world = { history: { ledger: [], globalKimariteStats: {} } } as unknown as WorldState;
    const result = selectKimariteStats(world);
    expect(result).toEqual([]);
  });

  it("returns { kimarite, count } objects for populated stats", () => {
    const world = {
      history: { ledger: [], globalKimariteStats: { yorikiri: 10, uwatenage: 3 } },
    } as unknown as WorldState;
    const result = selectKimariteStats(world);
    expect(result).toHaveLength(2);
    expect(result).toContainEqual({ kimarite: "yorikiri", count: 10 });
    expect(result).toContainEqual({ kimarite: "uwatenage", count: 3 });
  });

  it("sorts descending by count", () => {
    const world = {
      history: { ledger: [], globalKimariteStats: { oshidashi: 5, yorikiri: 20, uwatenage: 3 } },
    } as unknown as WorldState;
    const result = selectKimariteStats(world);
    expect(result.map((r) => r.kimarite)).toEqual(["yorikiri", "oshidashi", "uwatenage"]);
    expect(result.map((r) => r.count)).toEqual([20, 5, 3]);
  });

  it("preserves all keys from input", () => {
    const input: Record<string, number> = {
      yorikiri: 1,
      oshidashi: 1,
      uwatenage: 1,
      hatakikomi: 1,
      tsukiotoshi: 1,
    };
    const world = { history: { ledger: [], globalKimariteStats: input } } as unknown as WorldState;
    const result = selectKimariteStats(world);
    expect(result).toHaveLength(5);
    expect(new Set(result.map((r) => r.kimarite))).toEqual(new Set(Object.keys(input)));
  });

  it("memoizes: same world reference returns same array reference", () => {
    const world = {
      history: { ledger: [], globalKimariteStats: { yorikiri: 10 } },
    } as unknown as WorldState;
    const result1 = selectKimariteStats(world);
    const result2 = selectKimariteStats(world);
    expect(result1).toBe(result2);
  });

  it("returns distinct results for different world objects", () => {
    const worldA = {
      history: { ledger: [], globalKimariteStats: { yorikiri: 10 } },
    } as unknown as WorldState;
    const worldB = {
      history: { ledger: [], globalKimariteStats: { oshidashi: 5 } },
    } as unknown as WorldState;
    const resultA = selectKimariteStats(worldA);
    const resultB = selectKimariteStats(worldB);
    expect(resultA).not.toBe(resultB);
    expect(resultA.map((r) => r.kimarite)).toEqual(["yorikiri"]);
    expect(resultB.map((r) => r.kimarite)).toEqual(["oshidashi"]);
  });
});

describe("selectBloodlineRegistry", () => {
  const trait = (id: string) => ({
    traitId: id,
    label: `Bloodline ${id}`,
    description: `Trait from ${id}`,
    statFloorBonus: { power: 5 },
    ceilingBonus: 3,
    ancestorShikona: `Ancestor-${id}`,
    registeredYear: 2030,
  });

  it("returns an empty array when bloodlineRegistry is absent", () => {
    const world = { bloodlineRegistry: undefined } as unknown as WorldState;
    expect(selectBloodlineRegistry(world)).toEqual([]);
  });

  it("returns each trait with its traitId present", () => {
    const world = {
      bloodlineRegistry: {
        traits: { a: trait("a"), b: trait("b") },
      },
    } as unknown as WorldState;
    const result = selectBloodlineRegistry(world);
    expect(result).toHaveLength(2);
    expect(new Set(result.map((t) => t.traitId))).toEqual(new Set(["a", "b"]));
    expect(result[0].label).toBe("Bloodline a");
  });
});
