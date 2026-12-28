import { describe, it, expect, vi, beforeEach } from "vitest";
import { phase01_week_rivalries } from "@/engine/tick/phases/phase01_week_rivalries";
import { createWorldFixture, createRikishiFixture, mockEngineEvent } from "@tests/helpers/utils/factoryCore";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import {
  RIVALRY_DECAY_RATES,
  WEEKS_PER_YEAR,
  MAX_EVENT_AGE_WEEKS,
  RIVALRY_DECAY_THRESHOLDS,
  RIVALRY_PRUNING,
} from "@/constants/engine/time";
import { assertDefined } from "@tests/helpers/assertions";
import type { RivalryPairState } from "@/constants/engine/rivalry";

// Mock deriveTone to return a constant since we're testing the decay pipeline
vi.mock("@/engine/narrative/RivalryHeatService", () => ({
  deriveTone: vi.fn().mockReturnValue("respect"),
}));


/** Completes the required RivalryPairState fields the phase never reads,
 *  so tests only specify the fields under test. */
function rivalryPair(overrides: Partial<RivalryPairState>): RivalryPairState {
  return {
    key: "id1|id2",
    aId: "id1",
    bId: "id2",
    heat: 0,
    meetings: 0,
    lastMetWeek: 0,
    aWins: 0,
    bWins: 0,
    closeness: 0,
    spite: 0,
    tone: "respect",
    triggers: {},
    sameHeya: false,
    ...overrides,
  };
}

describe("phase01_week_rivalries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Rivalry Decay", () => {
    it("decays heat, closeness, and spite for a recently met pair (SHORT_TERM)", () => {
      const world = createWorldFixture();
      world.calendar = { month: 1, currentWeek: 10, currentDay: 1 };
      world.rikishi = new Map([
        ["id1", createRikishiFixture("id1")],
        ["id2", createRikishiFixture("id2")],
      ]);
      world.narrative.rivalriesState = {
        version: "1.0.0",
        pairs: {
          id1_id2: rivalryPair({
            heat: 50,
            closeness: 30,
            spite: 40,
            meetings: 5,
            lastMetWeek: 8, // 2 weeks ago -> SHORT_TERM
            lastWinnerId: "id1",
            tone: "grudge",
          }),
        },
      };

      const impact = phase01_week_rivalries(world);
      const nextWorld = resolveImpacts(world, [impact]);

      const pair = assertDefined(nextWorld.narrative.rivalriesState).pairs["id1_id2"];
      expect(pair.heat).toBe(50 - RIVALRY_DECAY_RATES.HEAT.SHORT);
      expect(pair.closeness).toBe(30 - RIVALRY_DECAY_RATES.CLOSENESS);
      expect(pair.spite).toBe(40 - RIVALRY_DECAY_RATES.SPITE);
      expect(pair.tone).toBe("respect");
    });

    it("applies MEDIUM_TERM and LONG_TERM decay rates and clamps to zero", () => {
      const world = createWorldFixture();
      world.calendar = { month: 1, currentWeek: 50, currentDay: 1 };
      world.rikishi = new Map([
        ["id1", createRikishiFixture("id1")],
        ["id2", createRikishiFixture("id2")],
      ]);
      world.narrative.rivalriesState = {
        version: "1.0.0",
        pairs: {
          med_pair: rivalryPair({
            heat: 10,
            closeness: 0.1, // will clamp to 0
            spite: 0.1, // will clamp to 0
            meetings: 5,
            lastMetWeek: 40, // 10 weeks ago -> MEDIUM_TERM
            lastWinnerId: "id1",
            tone: "grudge",
          }),
          long_pair: rivalryPair({
            heat: 10,
            closeness: 30,
            spite: 40,
            meetings: 5,
            lastMetWeek: 10, // 40 weeks ago -> LONG_TERM
            lastWinnerId: "id1",
            tone: "grudge",
          }),
        },
      };

      const impact = phase01_week_rivalries(world);
      const nextWorld = resolveImpacts(world, [impact]);

      const medPair = assertDefined(nextWorld.narrative.rivalriesState).pairs["med_pair"];
      expect(medPair.heat).toBe(10 - RIVALRY_DECAY_RATES.HEAT.MEDIUM);
      expect(medPair.closeness).toBe(0);
      expect(medPair.spite).toBe(0);

      const longPair = assertDefined(nextWorld.narrative.rivalriesState).pairs["long_pair"];
      expect(longPair.heat).toBe(10 - RIVALRY_DECAY_RATES.HEAT.LONG);
    });

    it("skips decay for cold pairs", () => {
      const world = createWorldFixture();
      world.calendar = { month: 1, currentWeek: 50, currentDay: 1 };
      world.rikishi = new Map([
        ["id1", createRikishiFixture("id1")],
        ["id2", createRikishiFixture("id2")],
      ]);

      const heatThreshold = RIVALRY_PRUNING.MIN_HEAT;
      const meetingThreshold = RIVALRY_PRUNING.MIN_MEETINGS;

      world.narrative.rivalriesState = {
        version: "1.0.0",
        pairs: {
          cold_pair: rivalryPair({
            heat: heatThreshold - 1, // Below minimum
            closeness: 10,
            spite: 10,
            meetings: meetingThreshold - 1, // Below minimum
            lastMetWeek: 50 - RIVALRY_DECAY_THRESHOLDS.LONG_TERM - 1, // Very old
            lastWinnerId: "id1",
            tone: "respect",
          }),
        },
      };

      const impact = phase01_week_rivalries(world);
      const nextWorld = resolveImpacts(world, [impact]);

      // Should be completely untouched
      const coldPair = assertDefined(nextWorld.narrative.rivalriesState).pairs["cold_pair"];
      expect(coldPair).toBeUndefined();
    });
  });

  describe("Event Log Trimming", () => {
    it("trims old standard events but keeps important ones", () => {
      const world = createWorldFixture();
      // Event aging uses the monotonic calendar.currentWeek — ev.week stores
      // the monotonic week an event was logged at, not week-of-year.
      const currentWeek = 200;
      const staleYear = 2024;
      const staleWeek = currentWeek - MAX_EVENT_AGE_WEEKS - 5;
      const recentYear = 2025;
      const recentWeek = currentWeek - 1;

      world.year = 2025;
      world.calendar = { month: 1, currentWeek: currentWeek };

      const oldUnimportantEvent = mockEngineEvent({
        id: "old1",
        year: staleYear,
        week: staleWeek,
        category: "welfare",
        importance: "minor",
        type: "MEDICAL_REPORT",
      });

      const oldHeadlineEvent = mockEngineEvent({
        id: "old2",
        year: staleYear,
        week: staleWeek,
        category: "welfare",
        importance: "headline",
        type: "MEDICAL_REPORT",
      });

      const oldBashoEvent = mockEngineEvent({
        id: "old3",
        year: staleYear,
        week: staleWeek,
        category: "basho",
        importance: "minor",
        type: "BASHO_STATUS",
      });

      const recentUnimportantEvent = mockEngineEvent({
        id: "recent1",
        year: recentYear,
        week: recentWeek,
        category: "welfare",
        importance: "minor",
        type: "MEDICAL_REPORT",
      });

      world.narrative.events = {
        version: "1.0.0",
        log: [oldUnimportantEvent, oldHeadlineEvent, oldBashoEvent, recentUnimportantEvent],
        dedupe: {},
      };

      const impact = phase01_week_rivalries(world);
      const nextWorld = resolveImpacts(world, [impact]);

      const nextLog = assertDefined(nextWorld.narrative.events).log;

      expect(nextLog.length).toBe(3);
      expect(nextLog.map((e) => e.id)).not.toContain("old1");
      expect(nextLog.map((e) => e.id)).toContain("old2");
      expect(nextLog.map((e) => e.id)).toContain("old3");
      expect(nextLog.map((e) => e.id)).toContain("recent1");
    });
  });
});

describe("retired-member pair pruning (D22)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function worldWithRikishi(
    entries: Array<{ id: string; isRetired?: boolean }>
  ): ReturnType<typeof createWorldFixture> {
    const world = createWorldFixture();
    world.calendar = { month: 1, currentWeek: 30, currentDay: 1 };
    world.rikishi = new Map();
    for (const e of entries) {
      world.rikishi.set(e.id, createRikishiFixture(e.id, { isRetired: e.isRetired ?? false }));
    }
    return world;
  }

  it("culls a pair when one member is retired, even with high meetings and heat", () => {
    const world = worldWithRikishi([
      { id: "id1", isRetired: true },
      { id: "id2" },
    ]);
    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: {
        legendary: rivalryPair({
          aId: "id1",
          bId: "id2",
          heat: 95,
          meetings: 40, // far above the cull floor — the legacy triple-condition never culls this
          lastMetWeek: 29, // met last week — zero decay tail elapsed
        }),
      },
    };

    const impact = phase01_week_rivalries(world);
    const nextWorld = resolveImpacts(world, [impact]);

    expect(
      assertDefined(nextWorld.narrative.rivalriesState).pairs["legendary"]
    ).toBeUndefined();
  });

  it("culls a pair when one member is absent from the active rikishi population", () => {
    const world = worldWithRikishi([{ id: "id2" }]); // id1 already summarized out
    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: {
        archived: rivalryPair({
          aId: "id1",
          bId: "id2",
          heat: 80,
          meetings: 25,
          lastMetWeek: 20,
        }),
      },
    };

    const impact = phase01_week_rivalries(world);
    const nextWorld = resolveImpacts(world, [impact]);

    expect(
      assertDefined(nextWorld.narrative.rivalriesState).pairs["archived"]
    ).toBeUndefined();
  });

  it("keeps a pair when both members are active, even at high meetings", () => {
    const world = worldWithRikishi([{ id: "id1" }, { id: "id2" }]);
    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: {
        active_rivalry: rivalryPair({
          aId: "id1",
          bId: "id2",
          heat: 90,
          meetings: 30,
          lastMetWeek: 29,
        }),
      },
    };

    const impact = phase01_week_rivalries(world);
    const nextWorld = resolveImpacts(world, [impact]);

    const pair = assertDefined(nextWorld.narrative.rivalriesState).pairs["active_rivalry"];
    expect(pair).toBeDefined();
    expect(pair.meetings).toBe(30);
  });

  it("keeps the surviving pairs' decay arithmetic unchanged when a sibling is culled", () => {
    const world = worldWithRikishi([
      { id: "id1", isRetired: true },
      { id: "id2" },
      { id: "id3" },
      { id: "id4" },
    ]);
    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: {
        culled: rivalryPair({
          aId: "id1",
          bId: "id2",
          heat: 90,
          meetings: 30,
          lastMetWeek: 29,
        }),
        surviving: rivalryPair({
          key: "id3|id4",
          aId: "id3",
          bId: "id4",
          heat: 50,
          meetings: 6,
          lastMetWeek: 28, // 2 weeks ago -> SHORT_TERM decay
        }),
      },
    };

    const impact = phase01_week_rivalries(world);
    const nextWorld = resolveImpacts(world, [impact]);

    const pairs = assertDefined(nextWorld.narrative.rivalriesState).pairs;
    expect(pairs["culled"]).toBeUndefined();
    expect(pairs["surviving"].heat).toBe(50 - RIVALRY_DECAY_RATES.HEAT.SHORT);
  });
});
