import { describe, it, expect, vi } from "vitest";
import { phase01_week_scouting } from "@/engine/tick/phases/phase01_week_scouting";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import * as scoutingStore from "@/engine/recruitment/scoutingStore";

vi.mock("@/engine/recruitment/scoutingStore", () => ({
  tickWeekScouting: vi.fn(() => ({ type: "scouting_impact" })),
}));

describe("phase01_week_scouting", () => {
  it("calls tickWeekScouting and returns the impact", () => {
    const world = makeMockWorld();
    const impact = phase01_week_scouting(world);
    expect(scoutingStore.tickWeekScouting).toHaveBeenCalledWith(world);
    expect(impact).toEqual({ type: "scouting_impact" });
  });
});
