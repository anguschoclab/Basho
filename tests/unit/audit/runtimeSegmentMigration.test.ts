import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { RUNTIME_SEGMENT_LEGACY_NAMES } from "@tests/helpers/worldStateSegments";

/**
 * Structural contract for the runtime-segment migration — the first
 * incremental WorldState segmentation slice (user-directed, gated on
 * evidence). RED before the migration lands; must pass unmodified after.
 *
 * The ten runtime-control fields move from flat underscore-prefixed
 * WorldState keys into the `runtime` substructure with prefixes dropped —
 * nesting makes the poor-man's namespacing redundant. Seven are persisted
 * runtime-progress truth (mid-interim saves must resume); three are
 * non-persisted ephemeral run-mode flags.
 */
describe("WorldState runtime segment — structural contract", () => {
  it("world.runtime exists as a substructure", () => {
    const world = MockFactory.createWorld({ seed: "runtime-segment-test" });
    expect(world.runtime, "world.runtime substructure missing").toBeDefined();
    expect(typeof world.runtime).toBe("object");
  });

  it("runtime-control fields are readable through world.runtime with legacy values preserved", () => {
    const world = MockFactory.createWorld({ seed: "runtime-segment-test" });
    world.runtime.interimDaysRemaining = 4;
    world.runtime.autonomousSim = true;
    expect(world.runtime.interimDaysRemaining).toBe(4);
    expect(world.runtime.autonomousSim).toBe(true);
  });

  it("flat legacy underscore fields no longer exist on the world object", () => {
    const world = MockFactory.createWorld({ seed: "runtime-segment-test" });
    const legacyKeys = Object.keys(RUNTIME_SEGMENT_LEGACY_NAMES);
    for (const key of legacyKeys) {
      expect(
        key in world,
        `legacy flat field "${key}" still present on world — migration incomplete`,
      ).toBe(false);
    }
  });
});
