import { describe, it, expect, vi } from "vitest";
import { phase01_week_talent_pool } from "@/engine/tick/phases/phase01_week_talent_pool";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import * as talentpool from "@/engine/generation/TalentPoolService";

vi.mock("@/engine/generation/TalentPoolService", () => ({
  tickWeekTalentPool: vi.fn(() => ({ type: "talent_pool_impact" })),
}));

describe("phase01_week_talent_pool", () => {
  it("calls tickWeekTalentPool and returns the impact", () => {
    const world = makeMockWorld();
    const impact = phase01_week_talent_pool(world);
    expect(talentpool.tickWeekTalentPool).toHaveBeenCalledWith(world);
    expect(impact).toEqual({ type: "talent_pool_impact" });
  });
});
