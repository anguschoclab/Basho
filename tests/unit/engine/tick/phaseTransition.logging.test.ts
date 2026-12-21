import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect, vi } from "vitest";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import * as Logger from "@/engine/utils/Logger";

describe("P1.5: Phase transition logging", () => {
  it("interim → banzuke_reveal produces a log via info()", () => {
    const spy = vi.spyOn(Logger, "info").mockImplementation(() => {});
    const world = makeMockWorld({
      cyclePhase: "interim",
      calendar: { month: 1, currentDay: 1, currentWeek: 1 },
    });

    advanceOneDay(world);

    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining("Phase transition: interim → banzuke_reveal"),
      "Pipeline",
      expect.objectContaining({ month: 1 })
    );

    spy.mockRestore();
  });

  it("pre_basho → active_basho produces a log with basho name", () => {
    const spy = vi.spyOn(Logger, "info").mockImplementation(() => {});
    const world = makeMockWorld({
      cyclePhase: "pre_basho",
      currentBashoName: "hatsu",
      calendar: { month: 1, currentDay: 1, currentWeek: 1 },
    });

    advanceOneDay(world);

    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining("Phase transition: pre_basho → active_basho — The hatsu basho begins!"),
      "Pipeline",
      expect.objectContaining({ month: 1 })
    );

    spy.mockRestore();
  });
});
