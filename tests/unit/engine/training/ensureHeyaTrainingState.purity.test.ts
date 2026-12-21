/**
 * ensureHeyaTrainingState.purity.test.ts
 *
 * Regression test for hydration-helper mutation (audit V3).
 *
 * `ensureHeyaTrainingState`'s docblock promises "never writes into
 * world.training.heyaStates", but when a partial entry exists it mutates the live
 * map entry in place (`state.activeProfile = {...}`). On a worker-owned world
 * that is a silent divergence from the authoritative copy.
 */
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect } from "vitest";
import { ensureHeyaTrainingState } from "@/engine/training/TrainingService";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import type { HeyaTrainingState } from "@/engine/types/training";

describe("ensureHeyaTrainingState purity", () => {
  it("does not mutate an existing partial entry in world.training.heyaStates", () => {
    const world = makeMockWorld({});
    // Hydration of partial legacy state is exactly what this function exists for.
    const partial = malformedInput<HeyaTrainingState>(
      {
        heyaId: "h1",
        activeProfile: { intensity: "high" },
        focusSlots: [],
      },
      "partial legacy heya-training state"
    );
    world.training.heyaStates ??= new Map();
    world.training.heyaStates.set("h1", partial);

    const resolved = ensureHeyaTrainingState(world, "h1");

    // Returned state must have merged defaults…
    expect(typeof resolved.activeProfile).toBe("object");
    // …but the stored entry must be untouched — callers that want to persist
    // must go through an impact, not a read helper side-effect.
    expect(world.training.heyaStates.get("h1")!.activeProfile).toEqual({ intensity: "high" });
  });

  it("does not add a map entry for an unknown heya", () => {
    const world = makeMockWorld({});
    world.training.heyaStates = new Map();

    const resolved = ensureHeyaTrainingState(world, "h9");

    expect(resolved.heyaId).toBe("h9");
    expect(world.training.heyaStates.has("h9")).toBe(false);
  });
});
