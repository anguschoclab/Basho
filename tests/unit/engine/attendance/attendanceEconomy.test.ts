import { describe, it, expect } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import { createInitialLeagueAttendanceState } from "@/engine/attendance/AttendanceService";
import {
  computeGateRatio,
  weeklyGateDistribution,
  gateSubsidyMultiplier,
} from "@/engine/attendance/gateDistribution";
import { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
import {
  GATE_DISTRIBUTION_BASELINE_WEEKLY,
  JSA_FIXED_OPERATIONAL_GRANT_WEEKLY,
  REFERENCE_ANNUAL_GATE_REVENUE,
} from "@/constants/engine/attendance";
import { JSA_STABLE_WEEKLY_GRANT } from "@/constants/engine/economic";
import { assertDefined } from "@tests/helpers/assertions";

function worldWithGate(trailing: number[]) {
  return MockFactory.createWorld({
    competition: {
      attendanceState: {
        ...createInitialLeagueAttendanceState(),
        trailingGateRevenue: trailing,
      },
    },
  });
}

const NEUTRAL_BASHO_GATE = REFERENCE_ANNUAL_GATE_REVENUE / 6;

describe("gate distribution ratios", () => {
  it("neutral trailing revenue produces a ratio of exactly 1.0", () => {
    const world = MockFactory.createWorld({
      competition: { attendanceState: createInitialLeagueAttendanceState() },
    });
    expect(computeGateRatio(world)).toBeCloseTo(1, 5);
  });

  it("missing trailing entries pad with neutral baseline instead of collapsing", () => {
    const sparse = worldWithGate([NEUTRAL_BASHO_GATE]);
    expect(computeGateRatio(sparse)).toBeCloseTo(1, 5);
  });

  it("no attendance state at all degrades to neutral", () => {
    const world = MockFactory.createWorld();
    expect(computeGateRatio(world)).toBeCloseTo(1, 5);
  });

  it("boom revenue lifts the ratio; collapse halves it", () => {
    const boom = worldWithGate(Array(6).fill(NEUTRAL_BASHO_GATE * 1.2));
    expect(computeGateRatio(boom)).toBeCloseTo(1.2, 2);
    const bust = worldWithGate(Array(6).fill(NEUTRAL_BASHO_GATE * 0.4));
    expect(computeGateRatio(bust)).toBeCloseTo(0.4, 2);
  });
});

describe("weekly gate distribution", () => {
  it("neutral ratio pays exactly the ¥50,000 baseline", () => {
    const world = MockFactory.createWorld({
      competition: { attendanceState: createInitialLeagueAttendanceState() },
    });
    expect(weeklyGateDistribution(world)).toBe(GATE_DISTRIBUTION_BASELINE_WEEKLY);
  });

  it("is clamped between 0.5x and 1.15x of baseline", () => {
    const boom = worldWithGate(Array(6).fill(NEUTRAL_BASHO_GATE * 3));
    expect(weeklyGateDistribution(boom)).toBe(Math.round(GATE_DISTRIBUTION_BASELINE_WEEKLY * 1.15));
    const bust = worldWithGate(Array(6).fill(0));
    expect(weeklyGateDistribution(bust)).toBe(Math.round(GATE_DISTRIBUTION_BASELINE_WEEKLY * 0.5));
  });
});

describe("subsidy multiplier", () => {
  it("neutral ratio is exactly 1.0", () => {
    const world = MockFactory.createWorld({
      competition: { attendanceState: createInitialLeagueAttendanceState() },
    });
    expect(gateSubsidyMultiplier(world)).toBeCloseTo(1, 5);
  });

  it("damps the gate ratio by half and clamps to [0.75, 1.08]", () => {
    const boom = worldWithGate(Array(6).fill(NEUTRAL_BASHO_GATE * 3));
    expect(gateSubsidyMultiplier(boom)).toBeCloseTo(1.08, 5);
    const bust = worldWithGate(Array(6).fill(0));
    expect(gateSubsidyMultiplier(bust)).toBeCloseTo(0.75, 5);
    const mild = worldWithGate(Array(6).fill(NEUTRAL_BASHO_GATE * 1.1));
    expect(gateSubsidyMultiplier(mild)).toBeCloseTo(1.05, 5);
  });
});

describe("FinanceCalculator integration", () => {
  function financeWorld(trailing?: number[]) {
    const heya = mockHeya("h1", {
      funds: 10_000_000,
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      rikishiIds: [],
      koenkaiBand: "none",
    });
    return {
      heya,
      world: MockFactory.createWorld({
        heyas: new Map([["h1", heya]]),
        ...(trailing
          ? {
              competition: {
                attendanceState: {
                  ...createInitialLeagueAttendanceState(),
                  trailingGateRevenue: trailing,
                },
              },
            }
          : { attendanceState: createInitialLeagueAttendanceState() }),
      }),
    };
  }

  it("neutral gate keeps total JSA grant support at the legacy ¥120,000/week baseline", () => {
    const { heya, world } = financeWorld();
    const result = calculateHeyaWeeklyFinances(heya, world);
    expect(result.income.jsaGrant).toBe(JSA_FIXED_OPERATIONAL_GRANT_WEEKLY);
    expect(result.income.gateDistribution).toBe(GATE_DISTRIBUTION_BASELINE_WEEKLY);
    expect(result.income.jsaGrant + result.income.gateDistribution).toBe(JSA_STABLE_WEEKLY_GRANT);
  });

  it("income rows sum exactly to revenue", () => {
    const { heya, world } = financeWorld();
    const result = calculateHeyaWeeklyFinances(heya, world);
    const rows = Object.values(result.income).reduce((a, b) => a + b, 0);
    expect(rows).toBeCloseTo(result.revenue, 5);
  });

  it("high gate increases redistribution; low gate decreases it", () => {
    const { heya, world: neutralWorld } = financeWorld();
    const neutral = calculateHeyaWeeklyFinances(heya, neutralWorld);

    const boomWorld = {
      ...neutralWorld,
      competition: {
        attendanceState: {
          ...createInitialLeagueAttendanceState(),
          trailingGateRevenue: Array(6).fill(NEUTRAL_BASHO_GATE * 1.15),
        },
      },
    };
    const boom = calculateHeyaWeeklyFinances(heya, boomWorld);
    expect(boom.income.gateDistribution).toBeGreaterThan(neutral.income.gateDistribution);

    const bustWorld = {
      ...neutralWorld,
      competition: {
        attendanceState: {
          ...createInitialLeagueAttendanceState(),
          trailingGateRevenue: Array(6).fill(NEUTRAL_BASHO_GATE * 0.5),
        },
      },
    };
    const bust = calculateHeyaWeeklyFinances(heya, bustWorld);
    expect(bust.income.gateDistribution).toBeLessThan(neutral.income.gateDistribution);
  });

  it("exposes gate funding metadata so UI does not reverse-engineer the calculation", () => {
    const { heya, world } = financeWorld();
    const result = calculateHeyaWeeklyFinances(heya, world);
    expect(assertDefined(result.funding).gateRatio).toBeCloseTo(1, 5);
    expect(assertDefined(result.funding).subsidyMultiplier).toBeCloseTo(1, 5);
  });

  it("player and NPC heyas share the same league-wide gate environment", () => {
    const playerHeya = mockHeya("player", {
      funds: 10_000_000,
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      rikishiIds: [],
      koenkaiBand: "none",
    });
    const npcHeya = mockHeya("npc", {
      funds: 10_000_000,
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      rikishiIds: [],
      koenkaiBand: "none",
    });
    const world = MockFactory.createWorld({
      heyas: new Map([
        ["player", playerHeya],
        ["npc", npcHeya],
      ]),
      playerHeyaId: "player",
      competition: { attendanceState: createInitialLeagueAttendanceState() },
    });
    const playerResult = calculateHeyaWeeklyFinances(playerHeya, world);
    const npcResult = calculateHeyaWeeklyFinances(npcHeya, world);
    expect(playerResult.income.gateDistribution).toBe(npcResult.income.gateDistribution);
  });
});
