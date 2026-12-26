import { describe, it, expect } from "vitest";
import {
  accumulateTrainingCultureFeedback,
  TRAINING_CULTURE_DIAG,
} from "@/engine/legacy/trainingCultureFeedback";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import {
  createRikishiFixture,
  createHeyaFixture,
  createWorldFixture,
  createBashoFixture,
} from "@tests/helpers/utils/factoryCore";
import type { Id } from "@/engine/types/common";

/**
 * T0 measurement diagnostic — the regime-shift counter is instrumentation
 * only. Regime-shift attribution cannot rely on the rolling event log
 * (trimming can erase same-week evidence), so the probe reads monotonic
 * in-process counter deltas instead. The counter must not touch world state,
 * RNG, save shape, or user-visible behavior.
 *
 * Exact isolation fixture: one compliant heya with moderate philosophy and
 * intensityDrift 0.34, intensive actual practice, one attached rikishi with
 * an 8-win/7-loss line, no yusho, no sanction. The outcome write is exactly
 * +0.06 (winning sign +1 × intensive practice direction +1 ×
 * FEEDBACK_DRIFT_RATE), reaching exactly the 0.40 regime-shift threshold.
 */

function setupShiftWorld(drift: number) {
  const heya = createHeyaFixture("heya-diag" as Id, {
    trainingPhilosophy: {
      focusBias: "balanced",
      intensityBias: "moderate",
      recruitmentBias: "domestic",
      intensityDrift: drift,
    },
  });
  const rikishi = createRikishiFixture("r-diag", {
    heyaId: "heya-diag" as Id,
    division: "juryo",
    rank: "juryo",
  });
  const world = createWorldFixture({
    rikishi: new Map([["r-diag", rikishi]]),
    heyas: new Map([["heya-diag", heya]]),
  });
  (world.training.heyaStates ??= new Map()).set(heya.id, {
    heyaId: heya.id,
    activeProfile: { intensity: "intensive", focus: "power", styleBias: "balanced", recovery: "normal" },
    focusSlots: [],
  } as never);
  const basho = createBashoFixture({
    standings: new Map([["r-diag", { wins: 8, losses: 7, absences: 0 }]]),
  });
  return { world, basho };
}

describe("TRAINING_CULTURE_DIAG regime-shift counter", () => {
  it("increments exactly once when the feedback write crosses the regime-shift threshold", () => {
    const { world, basho } = setupShiftWorld(0.34);
    const key = "regime_shift_initiated::heya-diag";
    const before = TRAINING_CULTURE_DIAG[key] ?? 0;
    const builder = createImpactBuilder("test");
    accumulateTrainingCultureFeedback(world, basho, new Set(), builder);
    const after = TRAINING_CULTURE_DIAG[key] ?? 0;
    expect(after - before).toBe(1);
  });

  it("negative control — drift 0.33 + 0.06 = 0.39 stays below threshold, no increment", () => {
    const { world, basho } = setupShiftWorld(0.33);
    const key = "regime_shift_initiated::heya-diag";
    const before = TRAINING_CULTURE_DIAG[key] ?? 0;
    const builder = createImpactBuilder("test");
    accumulateTrainingCultureFeedback(world, basho, new Set(), builder);
    const after = TRAINING_CULTURE_DIAG[key] ?? 0;
    expect(after - before).toBe(0);
  });

  it("no regime shift — sub-threshold drift — produces no increment even when drift moves", () => {
    const { world, basho } = setupShiftWorld(0.1);
    const key = "regime_shift_initiated::heya-diag";
    const before = TRAINING_CULTURE_DIAG[key] ?? 0;
    const builder = createImpactBuilder("test");
    accumulateTrainingCultureFeedback(world, basho, new Set(), builder);
    const after = TRAINING_CULTURE_DIAG[key] ?? 0;
    expect(after - before).toBe(0);
  });
});
