/**
 * advanceWeek.test.ts — Integration tests for weekly training pipeline consequences.
 * Tests TrainingService.applyWeeklyTraining() with realistic world state.
 */

import { describe, it, expect } from "vitest";
import { TrainingService } from "@/engine/training/TrainingService";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type {
  HeyaTrainingState,
  IndividualFocus,
  RecoveryEmphasis,
  TrainingIntensity,
} from "@/engine/types/training";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeTrainingState(
  heyaId: string,
  intensity: TrainingIntensity,
  recovery: RecoveryEmphasis,
  focusSlots: IndividualFocus[] = []
): Map<string, HeyaTrainingState> {
  return new Map([
    [
      heyaId,
      {
        heyaId,
        activeProfile: {
          intensity,
          recovery,
          styleBias: "neutral",
          // "neutral" is a valid TrainingFocus key in FOCUS_BIAS_MATRIX
          focus: "neutral",
        },
        focusSlots,
      },
    ],
  ]);
}

// ---------------------------------------------------------------------------
// Injured + protect focus → fatigue DECREASES
// ---------------------------------------------------------------------------

describe("TrainingService.applyWeeklyTraining — injured rikishi on protect focus", () => {
  it("reduces fatigue when injured rikishi has protect focus", () => {
    const rikishi = createRikishiFixture("r1", {
      heyaId: "h1",
      injured: true,
      fatigue: 60,
    });
    const heya = createHeyaFixture("h1", { name: "TestHeya", rikishiIds: ["r1"] });

    const focusSlots: IndividualFocus[] = [{ rikishiId: "r1", focusType: "protect" }];

    const world = createWorldFixture({
      rikishi: new Map([["r1", rikishi]]),
      heyas: new Map([["h1", heya]]),
      training: { heyaStates: makeTrainingState("h1", "balanced", "normal", focusSlots) },
    });

    const impact = TrainingService.applyWeeklyTraining(world);
    const updatedWorld = resolveImpacts(world, [impact]);

    const updated = updatedWorld.rikishi.get("r1")!;
    expect(updated.fatigue).toBeLessThan(60);
  });

  it("reduces fatigue when injured rikishi has rebuild focus", () => {
    const rikishi = createRikishiFixture("r1", {
      heyaId: "h1",
      injured: true,
      fatigue: 70,
    });
    const heya = createHeyaFixture("h1", { name: "TestHeya", rikishiIds: ["r1"] });

    const focusSlots: IndividualFocus[] = [{ rikishiId: "r1", focusType: "rebuild" }];

    const world = createWorldFixture({
      rikishi: new Map([["r1", rikishi]]),
      heyas: new Map([["h1", heya]]),
      training: { heyaStates: makeTrainingState("h1", "balanced", "high", focusSlots) },
    });

    const impact = TrainingService.applyWeeklyTraining(world);
    const updatedWorld = resolveImpacts(world, [impact]);

    const updated = updatedWorld.rikishi.get("r1")!;
    expect(updated.fatigue).toBeLessThan(70);
  });
});

// ---------------------------------------------------------------------------
// Injured + no protect focus + punishing intensity → fatigue INCREASES
// ---------------------------------------------------------------------------

describe("TrainingService.applyWeeklyTraining — injured rikishi with no protection", () => {
  it("still accumulates fatigue when injured with no protect/rebuild focus", () => {
    const rikishi = createRikishiFixture("r1", {
      heyaId: "h1",
      injured: true,
      fatigue: 60,
    });
    const heya = createHeyaFixture("h1", { name: "TestHeya", rikishiIds: ["r1"] });

    // No focus slots for this rikishi
    const world = createWorldFixture({
      rikishi: new Map([["r1", rikishi]]),
      heyas: new Map([["h1", heya]]),
      training: { heyaStates: makeTrainingState("h1", "punishing", "low") },
    });

    const impact = TrainingService.applyWeeklyTraining(world);
    const updatedWorld = resolveImpacts(world, [impact]);

    const updated = updatedWorld.rikishi.get("r1")!;
    // Fatigue should stay the same or increase — not decrease
    expect(updated.fatigue).toBeGreaterThanOrEqual(60);
  });
});

// ---------------------------------------------------------------------------
// Healthy rikishi — growth applies, fatigue within bounds
// ---------------------------------------------------------------------------

describe("TrainingService.applyWeeklyTraining — healthy rikishi growth", () => {
  it("does not apply growth to injured rikishi", () => {
    const rikishi = createRikishiFixture("r1", {
      heyaId: "h1",
      injured: true,
      stats: { power: 60 },
    });
    const heya = createHeyaFixture("h1", { name: "TestHeya", rikishiIds: ["r1"] });

    const world = createWorldFixture({
      rikishi: new Map([["r1", rikishi]]),
      heyas: new Map([["h1", heya]]),
      training: { heyaStates: makeTrainingState("h1", "intensive", "normal") },
    });

    const powerBefore = rikishi.stats.power;
    const impact = TrainingService.applyWeeklyTraining(world);
    const updatedWorld = resolveImpacts(world, [impact]);
    const updated = updatedWorld.rikishi.get("r1")!;

    // Power should NOT change for injured rikishi
    expect(updated.stats.power).toBe(powerBefore);
  });

  it("keeps fatigue within [0, 100] bounds", () => {
    const rikishi = createRikishiFixture("r1", {
      heyaId: "h1",
      injured: false,
      fatigue: 95,
    });
    const heya = createHeyaFixture("h1", { name: "TestHeya", rikishiIds: ["r1"] });

    const world = createWorldFixture({
      rikishi: new Map([["r1", rikishi]]),
      heyas: new Map([["h1", heya]]),
      training: { heyaStates: makeTrainingState("h1", "punishing", "low") },
    });

    const impact = TrainingService.applyWeeklyTraining(world);
    const updatedWorld = resolveImpacts(world, [impact]);
    const updated = updatedWorld.rikishi.get("r1")!;
    expect(updated.fatigue).toBeLessThanOrEqual(100);
    expect(updated.fatigue).toBeGreaterThanOrEqual(0);
  });
});
