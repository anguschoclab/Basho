import { createWorldFixture } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect } from "vitest";
import { boundHistoryArrays, ALMANAC_SNAPSHOTS_MAX } from "@/engine/tick/phases/boundHistoryArrays";
import type { AlmanacSnapshot } from "@/engine/almanac/types";

const BASHO_NUMBERS = [1, 2, 3, 4, 5, 6] as const;

function makeAlmanacSnapshot(year: number, bashoNumber: 1 | 2 | 3 | 4 | 5 | 6): AlmanacSnapshot {
  return {
    year,
    bashoNumber,
    bashoName: "hatsu",
    makuuchiSummary: { totalBouts: 315, avgWins: 7.5, injuryCount: 2 },
    promotions: [],
    demotions: [],
    retirements: [],
  };
}

describe("almanacSnapshots bounding", () => {
  it("bounds almanacSnapshots to last 6", () => {
    const snapshots = Array.from({ length: 12 }, (_, i) =>
      makeAlmanacSnapshot(2000 + Math.floor(i / 6), BASHO_NUMBERS[i % 6])
    );

    const world = createWorldFixture({ almanacSnapshots: snapshots });
    const result = boundHistoryArrays(world);

    expect(result.history.almanacSnapshots).toHaveLength(6);
    // Most recent 6 should be retained (last 6 of the array)
    expect(result.history.almanacSnapshots![0].bashoNumber).toBe(1);
    expect(result.history.almanacSnapshots![0].year).toBe(2001);
    expect(result.history.almanacSnapshots![5].bashoNumber).toBe(6);
    expect(result.history.almanacSnapshots![5].year).toBe(2001);
  });

  it("does not truncate under 6", () => {
    const snapshots = Array.from({ length: 3 }, (_, i) => makeAlmanacSnapshot(2000, BASHO_NUMBERS[i % 6]));

    const world = createWorldFixture({ almanacSnapshots: snapshots });
    const result = boundHistoryArrays(world);

    expect(result.history.almanacSnapshots).toHaveLength(3);
  });

  it("preserves most recent entries when truncating", () => {
    const snapshots = Array.from(
      { length: 10 },
      (_, i) => makeAlmanacSnapshot(2000 + i, 1) // each has unique year
    );

    const world = createWorldFixture({ almanacSnapshots: snapshots });
    const result = boundHistoryArrays(world);

    expect(result.history.almanacSnapshots).toHaveLength(6);
    // First 4 (years 2000-2003) should be dropped, last 6 (years 2004-2009) retained
    expect(result.history.almanacSnapshots![0].year).toBe(2004);
    expect(result.history.almanacSnapshots![5].year).toBe(2009);
  });

  it("returns world unchanged when under cap and history/awardLog under cap", () => {
    const snapshots = Array.from({ length: 3 }, (_, i) => makeAlmanacSnapshot(2000, BASHO_NUMBERS[i % 6]));

    const world = createWorldFixture({
      almanacSnapshots: snapshots,
      history: [],
      awardLog: [],
    });

    const result = boundHistoryArrays(world);
    // Should return the same reference (no allocation)
    expect(result).toBe(world);
  });

  it("ALMANAC_SNAPSHOTS_MAX is 6", () => {
    expect(ALMANAC_SNAPSHOTS_MAX).toBe(6);
  });

  it("handles undefined almanacSnapshots", () => {
    const world = createWorldFixture();
    world.history.almanacSnapshots = undefined;
    const result = boundHistoryArrays(world);
    // Should not crash
    expect(result).toBe(world);
  });
});
