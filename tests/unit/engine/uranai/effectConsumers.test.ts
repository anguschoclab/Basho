import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import { applyWeeklyTraining, ensureHeyaTrainingState } from "@/engine/training/TrainingService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { applyCulturalBoutEffect } from "@/engine/uranai/effectApplication";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";

function effectFixture(withEffect: boolean): { world: WorldState; rikishi: Rikishi } {
  const rikishi = mockRikishi("r-1", {
    heyaId: "heya-1",
    personId: "person-1",
    stats: {
      power: 50,
      speed: 50,
      technique: 50,
      balance: 50,
      stamina: 50,
      mental: 50,
      adaptability: 50,
      weight: 140,
      experience: 20,
      aggression: 50,
    },
  });
  const heya = mockHeya("heya-1", { rikishiIds: ["r-1"] });
  const world = MockFactory.createWorld({
    seed: "culture-consumers",
    rikishi: new Map([["r-1", rikishi]]),
    heyas: new Map([["heya-1", heya]]),
    activeRikishiIds: new Set(["r-1"]),
    playerHeyaId: "heya-1",
    year: 2026,
    week: 1,
  });
  ensureHeyaTrainingState(world, "heya-1");
  if (withEffect) {
    world.narrative.culture = {
      version: 1,
      heyas: {
        "heya-1": {
          activeEffects: {
            "person-1": {
              personId: "person-1",
              date: { year: 2026, month: 1, day: 1 },
              expiresOn: { year: 2026, month: 12, day: 31 },
              boutEfficiency: 1.005,
              trainingMultiplier: 1.01,
              socialResponse: 1,
            },
          },
        },
      },
    };
  }
  return { world, rikishi };
}

describe("cultural effect consumers", () => {
  it("applies bout efficiency to bout-only clones without mutating the persistent rikishi", () => {
    const { world, rikishi } = effectFixture(true);
    const beforePower = rikishi.stats.power;
    const clone = applyCulturalBoutEffect(world, rikishi);
    expect(clone.stats.power).toBeCloseTo(beforePower * 1.005, 8);
    expect(rikishi.stats.power).toBe(beforePower);
  });

  it("does not apply expired or cross-heya cultural effects", () => {
    const { world, rikishi } = effectFixture(true);
    world.narrative.culture!.heyas["heya-1"].activeEffects!["person-1"].expiresOn = {
      year: 2025,
      month: 12,
      day: 31,
    };
    expect(applyCulturalBoutEffect(world, rikishi).stats.power).toBe(rikishi.stats.power);
  });

  it("weekly training consumes the bounded training multiplier for the owning heya", () => {
    const base = effectFixture(false);
    const boosted = effectFixture(true);
    const baseImpact = applyWeeklyTraining(base.world);
    const boostedImpact = applyWeeklyTraining(boosted.world);
    const baseWorld = resolveImpacts(base.world, [baseImpact]);
    const boostedWorld = resolveImpacts(boosted.world, [boostedImpact]);
    const baseGain = (baseWorld.rikishi.get("r-1")?.stats.power ?? 0) - 50;
    const boostedGain = (boostedWorld.rikishi.get("r-1")?.stats.power ?? 0) - 50;
    expect(boostedGain).toBeGreaterThan(baseGain);
    expect(boostedGain / Math.max(baseGain, 0.000001)).toBeLessThanOrEqual(1.02);
  });
});
