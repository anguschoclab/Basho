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
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import { makeMockBasho } from "@tests/unit/engine/utils";
import type { WorldState } from "@/engine/types/world";

describe("getRikishiBashoStats", () => {
  it("returns zeros if no currentBasho", () => {
    const world = MockFactory.createWorld({ currentBasho: undefined });
    expect(getRikishiBashoStats(world, "r1")).toEqual({ wins: 0, losses: 0, absences: 0 });
  });

  it("returns zeros if standings are missing", () => {
    const world = MockFactory.createWorld({
      // Deliberate malformed input: legacy basho may lack standings — the
      // stats reader must tolerate it.
      currentBasho: malformedInput<WorldState["competition"]["basho"]>(
        { ...makeMockBasho({ id: "test" }), standings: undefined },
        "missing standings must read as zeroed basho stats"
      ),
    });
    expect(getRikishiBashoStats(world, "r1")).toEqual({ wins: 0, losses: 0, absences: 0 });
  });

  it("returns zeros if rikishi not in standings", () => {
    const world = MockFactory.createWorld({
      currentBasho: makeMockBasho({
        id: "test",
        standings: new Map([["r2", { wins: 1, losses: 1, absences: 0 }]]),
      }),
    });
    expect(getRikishiBashoStats(world, "r1")).toEqual({ wins: 0, losses: 0, absences: 0 });
  });

  it("returns correct stats from standings", () => {
    const world = MockFactory.createWorld({
      currentBasho: makeMockBasho({
        id: "test",
        standings: new Map([["r1", { wins: 10, losses: 5, absences: 0 }]]),
      }),
    });
    expect(getRikishiBashoStats(world, "r1")).toEqual({ wins: 10, losses: 5, absences: 0 });
  });

  it("defaults undefined stats to 0", () => {
    // Deliberate malformed input: legacy standings entries may lack
    // losses/absences — the reader must default them to zero.
    const partialEntry = malformedInput<{ wins: number; losses: number; absences: number }>(
      { wins: 10 },
      "legacy standings entry missing losses/absences"
    );
    const world = MockFactory.createWorld({
      currentBasho: makeMockBasho({
        id: "test",
        standings: new Map([["r1", partialEntry]]),
      }),
    });
    expect(getRikishiBashoStats(world, "r1")).toEqual({ wins: 10, losses: 0, absences: 0 });
  });
});
