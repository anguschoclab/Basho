import { describe, it, expect, vi, beforeEach } from "vitest";
import { phase01_week_rivalries } from "@/engine/tick/phases/phase01_week_rivalries";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import {
  RIVALRY_DECAY_RATES,
  WEEKS_PER_YEAR,
  MAX_EVENT_AGE_WEEKS,
  RIVALRY_DECAY_THRESHOLDS,
  RIVALRY_PRUNING,
} from "@/constants/engine/time";
import { mockEngineEvent } from "@tests/unit/engine/utils";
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
      const world = MockFactory.createWorld();
      world.calendar = { month: 1, currentWeek: 10, currentDay: 1 };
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
      const world = MockFactory.createWorld();
      world.calendar = { month: 1, currentWeek: 50, currentDay: 1 };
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
      const world = MockFactory.createWorld();
      world.calendar = { month: 1, currentWeek: 50, currentDay: 1 };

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
      const world = MockFactory.createWorld();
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
