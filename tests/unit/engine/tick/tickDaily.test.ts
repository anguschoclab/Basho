import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { advanceOneDay, advanceDays, advanceDaysFast } from "@/engine/tick/tickDaily";
import { enterPostBasho, enterInterim } from "@/engine/tick/phaseTransitions";
import { createWorldFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";
import * as pipelineRunner from "@/engine/tick/pipelineRunner";
import { phase01_monthly_market, phase05_monthly_boundary, phase06_yearly_boundary } from "@/engine/tick/phases";
import { logger } from "@/engine/utils/Logger";

describe("tickDaily", () => {
  describe("advanceOneDay", () => {
    it("increments dayIndexGlobal and advances calendar", () => {
      const world = createWorldFixture({
        dayIndexGlobal: 10,
        calendar: { month: 1, currentWeek: 1, currentDay: 1 },
      });

      const nextWorld = advanceOneDay(world);

      expect(nextWorld.dayIndexGlobal).toBe(11);
      expect(nextWorld.calendar!.currentDay).toBe(2);
      expect(nextWorld.calendar!.month).toBe(1);
      expect(nextWorld.year).toBe(2026);
    });

    it("leap year: Feb 28 rolls to Feb 29, staying in February", () => {
      const world = createWorldFixture({
        year: 2028, // divisible by 4 — a leap year
        calendar: { month: 2, currentWeek: 1, currentDay: 28 },
      });

      const nextWorld = advanceOneDay(world);

      expect(nextWorld.calendar!.currentDay).toBe(29);
      expect(nextWorld.calendar!.month).toBe(2);
    });

    it("leap year: Feb 29 rolls to March 1", () => {
      const world = createWorldFixture({
        year: 2028,
        calendar: { month: 2, currentWeek: 1, currentDay: 29 },
      });

      const nextWorld = advanceOneDay(world);

      expect(nextWorld.calendar!.currentDay).toBe(1);
      expect(nextWorld.calendar!.month).toBe(3);
    });

    it("non-leap year: Feb 28 rolls straight to March 1", () => {
      const world = createWorldFixture({
        year: 2027, // not divisible by 4
        calendar: { month: 2, currentWeek: 1, currentDay: 28 },
      });

      const nextWorld = advanceOneDay(world);

      expect(nextWorld.calendar!.currentDay).toBe(1);
      expect(nextWorld.calendar!.month).toBe(3);
    });

    it("century rule: 2100 is not a leap year, 2000 is", () => {
      const common = createWorldFixture({
        year: 2100, // divisible by 100 but not 400 — common year
        calendar: { month: 2, currentWeek: 1, currentDay: 28 },
      });
      expect(advanceOneDay(common).calendar!.month).toBe(3);

      const quadricentennial = createWorldFixture({
        year: 2000, // divisible by 400 — leap year
        calendar: { month: 2, currentWeek: 1, currentDay: 28 },
      });
      const next = advanceOneDay(quadricentennial);
      expect(next.calendar!.currentDay).toBe(29);
      expect(next.calendar!.month).toBe(2);
    });

    it("resets _daysSinceLastWeeklyTick on weekly tick (7 days)", () => {
      const world = createWorldFixture({
        runtime: { daysSinceLastWeeklyTick: 6 },
        calendar: { month: 1, currentWeek: 1, currentDay: 7 },
      });

      const nextWorld = advanceOneDay(world);

      expect(nextWorld.runtime.daysSinceLastWeeklyTick).toBe(0);
    });

    it("increments _daysSinceLastWeeklyTick when not a weekly tick", () => {
      const world = createWorldFixture({
        runtime: { daysSinceLastWeeklyTick: 3 },
        calendar: { month: 1, currentWeek: 1, currentDay: 4 },
      });

      const nextWorld = advanceOneDay(world);

      expect(nextWorld.runtime.daysSinceLastWeeklyTick).toBe(4);
    });

    it("runs month boundary logic when calendar crosses month", () => {
      const world = createWorldFixture({
        calendar: { month: 1, currentWeek: 4, currentDay: 31 },
        // weekly tick — monthly boundary phases only enter the pipeline on
        // month-boundary weekly ticks; without this the original bare spy
        // assertion passed vacuously on the always-run preflight pipeline.
        runtime: { daysSinceLastWeeklyTick: 6 },
      });

      const runPipelineSpy = vi.spyOn(pipelineRunner, "runPipeline");

      const nextWorld = advanceOneDay(world);

      expect(nextWorld.calendar!.currentDay).toBe(1);
      expect(nextWorld.calendar!.month).toBe(2);
      expect(nextWorld.transientContext?.boundaries?.monthBoundary).toBe(true);

      // The month-boundary pipeline must actually include the monthly
      // boundary phases — not just "a pipeline ran".
      expect(runPipelineSpy).toHaveBeenCalledWith(
        expect.objectContaining({ seed: world.seed }),
        expect.arrayContaining([phase05_monthly_boundary, phase01_monthly_market])
      );

      runPipelineSpy.mockRestore();
    });

    it("runs year boundary logic when calendar crosses year", () => {
      const world = createWorldFixture({
        calendar: { month: 12, currentWeek: 52, currentDay: 31 },
        runtime: { daysSinceLastWeeklyTick: 6 }, // make it a weekly tick
      });

      const runPipelineSpy = vi.spyOn(pipelineRunner, "runPipeline");

      const nextWorld = advanceOneDay(world);

      expect(nextWorld.calendar!.currentDay).toBe(1);
      expect(nextWorld.calendar!.month).toBe(1);
      expect(nextWorld.year).toBe(2027);

      // Year boundary logic depends on if phase6 runs. For this test, verifying year is enough.

      expect(runPipelineSpy).toHaveBeenCalledWith(
        expect.objectContaining({ seed: world.seed }),
        expect.arrayContaining([phase06_yearly_boundary])
      );

      runPipelineSpy.mockRestore();
    });

    it("fires yearly boundary during active_basho phase", () => {
      const world = createWorldFixture({
        calendar: { month: 12, currentWeek: 52, currentDay: 31 },
        cyclePhase: "active_basho",
        runtime: { daysSinceLastWeeklyTick: 6 }, // weekly tick
        currentBasho: createBashoFixture({
          id: "test-basho",
          year: 2025,
          bashoNumber: 6,
          bashoName: "kyushu",
          day: 15,
        }),
      });

      const nextWorld = advanceOneDay(world);

      // Calendar should cross to new year
      expect(nextWorld.year).toBe(2027);
      expect(nextWorld.calendar!.month).toBe(1);
      // Year boundary flag should be set
      expect(nextWorld.transientContext?.boundaries?.yearBoundary).toBe(true);
    });

    it("populates daily tick report correctly", () => {
      const world = createWorldFixture({
        dayIndexGlobal: 5,
        cyclePhase: "post_basho",
        runtime: { daysSinceLastWeeklyTick: 2, postBashoDays: 5 }, // keep it in post_basho
      });

      const nextWorld = advanceOneDay(world);

      expect(nextWorld.transientContext?.lastReport?.dayIndexGlobal).toBe(6);
      expect(nextWorld.transientContext?.lastReport?.phase).toBe("post_basho");
      expect(nextWorld.transientContext?.lastReport?.subsystemsRun).toContain("daily_micro");
    });
  });

  describe("advanceDays", () => {
    it("advances the world state by the specified number of days", () => {
      const world = createWorldFixture({ dayIndexGlobal: 0 });
      const nextWorld = advanceDays(world, 5);
      expect(nextWorld.dayIndexGlobal).toBe(5);
    });

    it("clamps days to at least 1", () => {
      const world = createWorldFixture({ dayIndexGlobal: 0 });
      const nextWorld = advanceDays(world, 0);
      expect(nextWorld.dayIndexGlobal).toBe(1);
    });

    it("clamps days to at most 365", () => {
      const world = createWorldFixture({
        dayIndexGlobal: 0,
        // Keep the world out of the next basho — a 365-day advance would
        // otherwise legitimately halt at senshuraku (V7-B14).
        runtime: { interimDaysRemaining: 400 },
      });
      const nextWorld = advanceDays(world, 400);
      expect(nextWorld.dayIndexGlobal).toBe(365);
    });
  });

  describe("advanceDaysFast", () => {
    it("advances the world state by the specified number of days", () => {
      const world = createWorldFixture({ dayIndexGlobal: 0 });
      const nextWorld = advanceDaysFast(world, 5);
      expect(nextWorld.dayIndexGlobal).toBe(5);
    });

    it("clamps days to at least 1", () => {
      const world = createWorldFixture({ dayIndexGlobal: 0 });
      const nextWorld = advanceDaysFast(world, 0);
      expect(nextWorld.dayIndexGlobal).toBe(1);
    });

    it("clamps days to at most 365", () => {
      const world = createWorldFixture({
        dayIndexGlobal: 0,
        // Keep the world out of the next basho — a 365-day advance would
        // otherwise legitimately halt at senshuraku (V7-B14).
        runtime: { interimDaysRemaining: 400 },
      });
      const nextWorld = advanceDaysFast(world, 400);
      expect(nextWorld.dayIndexGlobal).toBe(365);
    });

    it("is deterministic: produces same end-state as individual advanceOneDay calls", () => {
      const world = createWorldFixture({
        cyclePhase: "interim",
        dayIndexGlobal: 0,
        calendar: { month: 1, currentWeek: 1, currentDay: 1 },
      });

      // Slow path: 7 individual advanceOneDay calls
      let slowWorld = world;
      for (let i = 0; i < 7; i++) {
        slowWorld = advanceOneDay(slowWorld);
      }

      // Fast path: advanceDaysFast(7)
      const fastWorld = advanceDaysFast(world, 7);

      // Compare deterministic fields (ignore ephemeral transientContext)
      expect(fastWorld.dayIndexGlobal).toBe(slowWorld.dayIndexGlobal);
      expect(fastWorld.calendar!).toEqual(slowWorld.calendar!);
      expect(fastWorld.week).toBe(slowWorld.week);
      expect(fastWorld.cyclePhase).toBe(slowWorld.cyclePhase);
    });
  });

  describe("phase initializers", () => {
    it("enterPostBasho sets correct phase and days", () => {
      const world = createWorldFixture({ cyclePhase: "active_basho" });
      const nextWorld = enterPostBasho(world);

      expect(nextWorld.cyclePhase).toBe("post_basho");
      expect(nextWorld.runtime.postBashoDays).toBe(7);
    });

    it("enterInterim sets correct phase and days", () => {
      const world = createWorldFixture({ cyclePhase: "post_basho" });
      const nextWorld = enterInterim(world);

      expect(nextWorld.cyclePhase).toBe("interim");
      expect(nextWorld.runtime.interimDaysRemaining).toBe(42);
    });
  });

  describe("advanceDays - Logger integration", () => {
    let warnSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    });

    afterEach(() => {
      warnSpy.mockRestore();
    });

    it("warns via Logger when input exceeds MAX_DAYS_ADVANCE", () => {
      const world = createWorldFixture({ dayIndexGlobal: 0 });
      advanceDays(world, 400);

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("exceeds MAX_DAYS_ADVANCE"),
        "advanceDays",
        undefined
      );
    });

    it("does not warn when input is within bounds", () => {
      const world = createWorldFixture({ dayIndexGlobal: 0 });
      const advanced = advanceDays(world, 5);

      // State evidence: the advance really consumed the five days — the
      // negative below is only meaningful once the pipeline demonstrably ran.
      expect(advanced.dayIndexGlobal).toBe(5);
      expect(warnSpy).not.toHaveBeenCalled();
    });
  });

  describe("advanceDaysFast - Logger integration", () => {
    let warnSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    });

    afterEach(() => {
      warnSpy.mockRestore();
    });

    it("warns via Logger when input exceeds MAX_DAYS_ADVANCE", () => {
      const world = createWorldFixture({ dayIndexGlobal: 0 });
      advanceDaysFast(world, 400);

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("exceeds MAX_DAYS_ADVANCE"),
        "advanceDaysFast",
        undefined
      );
    });

    it("does not warn when input is within bounds", () => {
      const world = createWorldFixture({ dayIndexGlobal: 0 });
      const advanced = advanceDaysFast(world, 5);

      // State evidence: the fast advance really consumed the five days.
      expect(advanced.dayIndexGlobal).toBe(5);
      expect(warnSpy).not.toHaveBeenCalled();
    });
  });
});
