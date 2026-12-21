import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect } from "vitest";
import { processYearlyEraDrift } from "@/engine/history/EraDriftService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";

describe("EraDriftService kimarite reset", () => {
  it("wipes globalKimariteStats at the year boundary (root cause of empty topKimarite)", () => {
    const world = makeMockWorld({
      globalKimariteStats: { oshidashi: 500, yorikiri: 300 },
    });
    const impact = processYearlyEraDrift(world);
    const after = resolveImpacts(world, [impact]);
    expect(after.history.globalKimariteStats).toEqual({});
  });

  it("preserves allTimeKimariteStats across the year boundary", () => {
    const world = makeMockWorld({
      globalKimariteStats: { oshidashi: 500, yorikiri: 300 },
      allTimeKimariteStats: { oshidashi: 4000, yorikiri: 2400, tsutaezori: 2 },
    });
    const impact = processYearlyEraDrift(world);
    const after = resolveImpacts(world, [impact]);
    expect(after.history.globalKimariteStats).toEqual({});
    expect(after.history.allTimeKimariteStats).toEqual({
      oshidashi: 4000,
      yorikiri: 2400,
      tsutaezori: 2,
    });
  });
});
