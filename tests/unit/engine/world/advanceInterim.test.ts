/**
 * getRikishiBashoStats selector tests.
 *
 * The advanceInterim/advanceDay pins that lived here were deleted with the
 * wrappers themselves — they were dead pass-through re-exports of
 * advanceDaysFast/advanceOneDay whose only consumer was this test, and the
 * tickDaily import they required created a circular dependency
 * (world.ts → tickDaily → pipelines → phases → world.ts) that made pipeline
 * arrays load-order fragile. Canonical tick entry points now live solely in
 * the tick layer.
 */
import { describe, it, expect } from "vitest";
import { getRikishiBashoStats } from "@/engine/core/world";
import { MockFactory } from "@tests/helpers/utils/MockFactory";

describe("getRikishiBashoStats", () => {
  it("returns zeros if no currentBasho", () => {
    const world = MockFactory.createWorld({ currentBasho: undefined });
    expect(getRikishiBashoStats(world, "r1")).toEqual({ wins: 0, losses: 0, absences: 0 });
  });

  it("returns zeros if standings are missing", () => {
    const world = MockFactory.createWorld({
      currentBasho: { id: "test", standings: undefined } as any,
    });
    expect(getRikishiBashoStats(world, "r1")).toEqual({ wins: 0, losses: 0, absences: 0 });
  });

  it("returns zeros if rikishi not in standings", () => {
    const world = MockFactory.createWorld({
      currentBasho: {
        id: "test",
        standings: new Map([["r2", { wins: 1, losses: 1, absences: 0 }]]),
      } as any,
    });
    expect(getRikishiBashoStats(world, "r1")).toEqual({ wins: 0, losses: 0, absences: 0 });
  });

  it("returns correct stats from standings", () => {
    const world = MockFactory.createWorld({
      currentBasho: {
        id: "test",
        standings: new Map([["r1", { wins: 10, losses: 5, absences: 0 }]]),
      } as any,
    });
    expect(getRikishiBashoStats(world, "r1")).toEqual({ wins: 10, losses: 5, absences: 0 });
  });

  it("defaults undefined stats to 0", () => {
    const world = MockFactory.createWorld({
      currentBasho: {
        id: "test",
        standings: new Map([["r1", { wins: 10 }]]), // losses and absences missing
      } as any,
    });
    expect(getRikishiBashoStats(world, "r1")).toEqual({ wins: 10, losses: 0, absences: 0 });
  });
});
