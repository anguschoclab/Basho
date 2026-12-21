import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect } from "vitest";
import { SerializationService } from "@/engine/persistence/SerializationService";

/**
 * P4.18: TransientContext serialization tests.
 * Verifies that transientContext is excluded from serialization
 * and rebuilt on deserialization.
 */

describe("P3.5: transientContext serialization", () => {
  it("serializeWorld does not include transientContext", () => {
    const world = makeMockWorld({
      transientContext: {
        boundaries: { monthBoundary: true, yearBoundary: false },
      },
    });

    const serialized = SerializationService.serializeWorld(world);
    expect("transientContext" in serialized).toBe(false);
  });

  it("deserializeWorld produces a world with transientContext (rebuilt)", () => {
    const world = makeMockWorld();
    const serialized = SerializationService.serializeWorld(world);
    const deserialized = SerializationService.deserializeWorld(serialized);

    // transientContext should be rebuilt by phase02_context
    expect(typeof deserialized.transientContext).toBe("object");
  });

  it("transientContext.boundaries is not stale after load", () => {
    const world = makeMockWorld({
      transientContext: {
        boundaries: { monthBoundary: true, yearBoundary: true },
      },
    });

    const serialized = SerializationService.serializeWorld(world);
    const deserialized = SerializationService.deserializeWorld(serialized);

    // The rebuilt transientContext should not have stale boundaries from save time
    if (deserialized.transientContext?.boundaries) {
      // Boundaries should be freshly computed, not the saved ones
      expect(deserialized.transientContext.boundaries).not.toEqual({
        monthBoundary: true,
        yearBoundary: true,
      });
    }
  });
});
