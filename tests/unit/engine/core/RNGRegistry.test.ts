import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect } from "vitest";
import { RNGRegistry } from "@/engine/core/RNGRegistry";
import type { WorldState } from "@/engine/types/world";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

describe("RNGRegistry", () => {
  const mockWorld: WorldState = makeMockWorld({ seed: "test-seed", calendar: { currentWeek: 4 } as WorldState["calendar"] });

  // deliberate-absence probes: RNG seeding must degrade gracefully without them
  const mockWorldNoCalendar: WorldState = makeMockWorld({ seed: "test-seed" });
  delete mockWorldNoCalendar.calendar;

  // malformed-input probe: a world whose required seed is absent must fall back to the default seed
  const { seed: _stripped, ...worldSansSeed } = makeMockWorld({ calendar: { currentWeek: 4 } as WorldState["calendar"] });
  const mockWorldDefaultSeed: WorldState = malformedInput<WorldState>(worldSansSeed, "required seed stripped — getSystemRNG must fall back to the default seed");

  describe("getSystemRNG", () => {
    it("should generate a seeded RNG", () => {
      const rng1 = RNGRegistry.getSystemRNG(mockWorld, "training");
      const rng2 = RNGRegistry.getSystemRNG(mockWorld, "training");

      expect(rng1).toHaveProperty("next");
      // Should be deterministic
      expect(rng1.next()).toBe(rng2.next());
    });

    it("should use default seed if world.seed is missing", () => {
      const rng = RNGRegistry.getSystemRNG(mockWorldDefaultSeed, "training");
      expect(rng).toHaveProperty("next");
    });

    it("should use cadence if provided", () => {
      const rng1 = RNGRegistry.getSystemRNG(mockWorld, "training", "week::1");
      const rng2 = RNGRegistry.getSystemRNG(mockWorld, "training", "week::2");

      expect(rng1.next()).not.toBe(rng2.next());
    });
  });

  describe("getTrainingRNG", () => {
    it("should generate a seeded RNG for training", () => {
      const rng = RNGRegistry.getTrainingRNG(mockWorld);
      expect(rng).toHaveProperty("next");
    });

    it("should handle missing calendar gracefully", () => {
      const rng = RNGRegistry.getTrainingRNG(mockWorldNoCalendar);
      expect(rng).toHaveProperty("next");
    });
  });

  describe("getScoutingRNG", () => {
    it("should generate a seeded RNG for scouting", () => {
      const rng = RNGRegistry.getScoutingRNG(mockWorld);
      expect(rng).toHaveProperty("next");
    });

    it("should handle missing calendar gracefully", () => {
      const rng = RNGRegistry.getScoutingRNG(mockWorldNoCalendar);
      expect(rng).toHaveProperty("next");
    });
  });
});
