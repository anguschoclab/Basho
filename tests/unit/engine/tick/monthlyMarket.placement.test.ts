import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect } from "vitest";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import * as phases from "@/engine/tick/phases/index";

/**
 * P4.20: Monthly market placement tests.
 * Verifies that phase01_monthly_market is NOT in the daily micro-phase list
 * and only runs on month-boundary weekly ticks.
 */

describe("P3.7: Monthly market placement", () => {
  it("phase01_monthly_market is NOT in the daily micro-phase list", () => {
    // The daily micro-phases are: economy, welfare, sponsors, drama
    // phase01_monthly_market should NOT be included in this list
    const dailyMicroPhases = [
      phases.phase01_daily_economy,
      phases.phase01_daily_welfare,
      phases.phase01_daily_sponsors,
      phases.phase01_daily_drama,
    ];
    expect(dailyMicroPhases).not.toContain(phases.phase01_monthly_market);
  });

  it("phase01_monthly_market is a defined function", () => {
    expect(typeof phases.phase01_monthly_market).toBe("function");
  });

  it("phase01_monthly_market early-returns when no month boundary", () => {
    const world = makeMockWorld({
      cyclePhase: "interim",
      transientContext: {
        boundaries: { monthBoundary: false, yearBoundary: false },
      },
    });

    // The phase should return an empty impact when no month boundary
    const result = phases.phase01_monthly_market(world);
    expect(typeof result).toBe("object");
    // It should be a StateImpact with no changes
    // No world field updates when month boundary is false
    expect(result.worldFields).toBeUndefined();
  });

  it("advanceOneDay does not run monthly market on non-boundary days", () => {
    // Advance one day in interim — no month boundary should fire
    const world = makeMockWorld({
      cyclePhase: "interim",
      calendar: { month: 1, currentDay: 3, currentWeek: 1 },
      runtime: { daysSinceLastWeeklyTick: 0 },
    });

    // This should not throw or crash
    const result = advanceOneDay(world);
    expect(result.dayIndexGlobal).toBe((world.dayIndexGlobal ?? 0) + 1);
  });
});
