import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getStatLabel,
  getStatProse,
  getFatigueLabel,
  getMomentumLabel,
  getPotentialInfo,
  getRivalryHeatLabel,
  getScandalLabel,
  getPrizeLabel,
  getTraitLabel,
  getArchetypeInfo,
  getAgeLabel,
  getExperienceLabel,
  getWeightLabel,
  getHeightLabel,
  getReputationLabel,
  getInjurySeverityLabel,
  getWinRateLabel,
  hydrateDescriptor,
} from "@/engine/narrative/NarrativeProse";
import { BardEngine } from "@/engine/bard/BardEngine";
import { SeededRNG } from "@/engine/core/rng";
import type { CombatArchetype } from "@/engine/types/combat";
import type { ScandalBand } from "@/engine/narrative/NarrativeBands";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

// Hoisted mock handle — assertions reference the mock directly rather than
// extracting BardEngine.resolve unbound (typescript/unbound-method).
const bardResolveMock = vi.hoisted(() => vi.fn());
vi.mock("@/engine/bard/BardEngine", () => ({
  BardEngine: {
    resolve: bardResolveMock,
  },
}));

describe("NarrativeProse", () => {
  let rng: SeededRNG;

  beforeEach(() => {
    rng = new SeededRNG("test-seed");
    bardResolveMock.mockReset();
  });

  describe("getPotentialInfo", () => {
    it("maps legacy bands to correct archive paths", () => {
      bardResolveMock.mockReturnValue({
        text: "Mock Text",
        id: "mock_id",
        path: "mock.path",
      });

      const testCases = [
        { input: "generational", expected: "Taiki Bansei" },
        { input: "star", expected: "Soshitsu Ari" },
        { input: "solid", expected: "Mikan no Taiki" },
        { input: "average", expected: "Mikan no Taiki" },
        { input: "limited", expected: "Genkai" },
      ] as const;

      for (const { input, expected } of testCases) {
        getPotentialInfo(rng, input);
        expect(bardResolveMock).toHaveBeenCalledWith(
          rng,
          `rikishi.descriptors.potential.${expected}.label`
        );
        expect(bardResolveMock).toHaveBeenCalledWith(
          rng,
          `rikishi.descriptors.potential.${expected}.tooltip`
        );
      }
    });
  });

  describe("getScandalLabel", () => {
    it("maps scandal bands correctly to system keys", () => {
      bardResolveMock.mockReturnValue({
        text: "Mock Scandal",
        id: "mock_id",
        path: "mock.path",
      });

      const testCases = [
        { input: "clean", expected: "none" },
        { input: "whispers", expected: "whispers" },
        { input: "scrutiny", expected: "notable" },
        { input: "scandal", expected: "severe" },
        { input: "crisis", expected: "critical" },
      ] as const;

      for (const { input, expected } of testCases) {
        getScandalLabel(rng, input);
        expect(bardResolveMock).toHaveBeenCalledWith(
          rng,
          `system.descriptors.bands.scandal.${expected}`
        );
      }
    });

    it("falls back to band string if band is not in SCANDAL_BAND_KEY", () => {
      bardResolveMock.mockReturnValue({
        text: "Fallback",
        id: "mock_id",
        path: "mock.path",
      });
      getScandalLabel(
        rng,
        malformedInput<ScandalBand>("unknown_band", "unknown scandal bands fall back to their raw key")
      );
      expect(bardResolveMock).toHaveBeenCalledWith(
        rng,
        `system.descriptors.bands.scandal.unknown_band`
      );
    });
  });

  describe("getArchetypeInfo", () => {
    it("maps archetypes to correct keys with fallback", () => {
      bardResolveMock.mockReturnValue({
        text: "Mock Archetype",
        id: "mock_id",
        path: "mock.path",
      });

      const testCases = [
        { input: "defensive", expected: "Defensive_Stalwart" },
        { input: "speedster", expected: "Explosive_Blitzer" },
        { input: "trickster", expected: "Acrobatic_Trickster" },
        { input: "giant", expected: "Immovable_Mountain" },
        { input: "hybrid", expected: "All_Rounder" },
        { input: malformedInput<CombatArchetype>("unknown", "unknown archetypes fall back to All_Rounder"), expected: "All_Rounder" },
      ] as const;

      for (const { input, expected } of testCases) {
        getArchetypeInfo(rng, input);
        expect(bardResolveMock).toHaveBeenCalledWith(
          rng,
          `rikishi.archetypes.${expected}.label`
        );
        expect(bardResolveMock).toHaveBeenCalledWith(
          rng,
          `rikishi.archetypes.${expected}.description`
        );
      }
    });
  });

  describe("Simple band getters", () => {
    it("resolves basic bands using simple interpolation", () => {
      bardResolveMock.mockReturnValue({
        text: "Mock Resolve",
        id: "mock_id",
        path: "mock.path",
      });

      getFatigueLabel(rng, "exhausted");
      expect(bardResolveMock).toHaveBeenCalledWith(
        rng,
        `system.descriptors.bands.fatigue.exhausted`
      );

      getRivalryHeatLabel(rng, "heated");
      expect(bardResolveMock).toHaveBeenCalledWith(
        rng,
        `system.descriptors.bands.rivalry.heated`
      );

      hydrateDescriptor(rng, "condition", "prime");
      expect(bardResolveMock).toHaveBeenCalledWith(
        rng,
        `rikishi.descriptors.condition.prime.label`
      );
      expect(bardResolveMock).toHaveBeenCalledWith(
        rng,
        `rikishi.descriptors.condition.prime.tooltip`
      );
    });
  });

  describe("getStatProse", () => {
    it("maps aliases for specific stats and falls back to simple label if text is empty", () => {
      bardResolveMock.mockImplementation((_rng, path) => {
        if (path.includes("rikishi.stats")) {
          return { text: "", id: "mock_id", path: "mock.path" };
        }
        return { text: "Fallback Label", id: "mock_id", path: "mock.path" };
      });

      const result = getStatProse(rng, "strength", "exceptional");
      expect(bardResolveMock).toHaveBeenCalledWith(rng, "rikishi.stats.power.exceptional");
      expect(bardResolveMock).toHaveBeenCalledWith(
        rng,
        "system.descriptors.bands.stats.exceptional"
      );
      expect(result).toBe("Fallback Label");
    });

    it("returns resolved text if available", () => {
      bardResolveMock.mockImplementation((_rng, path) => {
        if (path.includes("rikishi.stats")) {
          return { text: "Specific Prose", id: "mock_id", path: "mock.path" };
        }
        return { text: "Fallback Label", id: "mock_id", path: "mock.path" };
      });

      const result = getStatProse(rng, "speed", "struggling");
      expect(bardResolveMock).toHaveBeenCalledWith(rng, "rikishi.stats.speed.struggling");
      expect(result).toBe("Specific Prose");
    });
  });

  describe("All remaining basic getters", () => {
    it("resolves all remaining bands using simple interpolation", () => {
      bardResolveMock.mockReturnValue({
        text: "Mocked",
        id: "mock_id",
        path: "mock.path",
      });

      getStatLabel(rng, "exceptional");
      expect(bardResolveMock).toHaveBeenCalledWith(
        rng,
        "system.descriptors.bands.stats.exceptional"
      );

      getMomentumLabel(rng, "on_fire");
      expect(bardResolveMock).toHaveBeenCalledWith(
        rng,
        "system.descriptors.bands.momentum.on_fire"
      );

      getPrizeLabel(rng, "grand");
      expect(bardResolveMock).toHaveBeenCalledWith(rng, "system.descriptors.bands.prizes.grand");

      getTraitLabel(rng, "dominant");
      expect(bardResolveMock).toHaveBeenCalledWith(
        rng,
        "system.descriptors.bands.traits.dominant"
      );

      getAgeLabel(rng, "veteran");
      expect(bardResolveMock).toHaveBeenCalledWith(rng, "system.descriptors.bands.age.veteran");

      getExperienceLabel(rng, "seasoned");
      expect(bardResolveMock).toHaveBeenCalledWith(
        rng,
        "system.descriptors.bands.experience.seasoned"
      );

      getWeightLabel(rng, "powerful");
      expect(bardResolveMock).toHaveBeenCalledWith(rng, "system.descriptors.bands.weight.powerful");

      getHeightLabel(rng, "tall");
      expect(bardResolveMock).toHaveBeenCalledWith(rng, "system.descriptors.bands.height.tall");

      getReputationLabel(rng, "respected");
      expect(bardResolveMock).toHaveBeenCalledWith(
        rng,
        "system.descriptors.bands.reputation.respected"
      );

      getInjurySeverityLabel(rng, "mild");
      expect(bardResolveMock).toHaveBeenCalledWith(rng, "system.descriptors.bands.injury.mild");

      getWinRateLabel(rng, "dominant");
      expect(bardResolveMock).toHaveBeenCalledWith(
        rng,
        "system.descriptors.bands.winrate.dominant"
      );
    });
  });
});
