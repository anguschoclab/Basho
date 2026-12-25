import { describe, it, expect } from "vitest";
import { decideTrainingIntensity } from "@/engine/npc/strategy/NPCStrategyService";
import type { PerceptionSnapshot } from "@/engine/npc/perception";
import type { TrainingPhilosophy } from "@/engine/types/dynasty";

/**
 * W6.5 training-culture synthesis pins — tradition baseline + personality
 * deviation weighted by tenure/validation, tradition-coupled crisis response.
 * All numerics trace to src/constants/engine/trainingCulture.ts.
 */

function makePerception(overrides: Partial<PerceptionSnapshot> = {}): PerceptionSnapshot {
  return {
    heyaId: "h1",
    heyaName: "Test",
    generatedAtWeek: 1,
    generatedAtYear: 2025,
    statureBand: "established",
    prestigeBand: "respected",
    koenkaiBand: "moderate",
    complianceState: "compliant",
    governancePressureBand: "none",
    stableMediaHeatBand: "warm",
    rivalryPressureBand: "dormant",
    alignmentScore: 0.5,
    styleBias: "neutral",
    moraleBand: "neutral",
    runwayBand: "comfortable",
    rosterSize: 10,
    rosterStrengthBand: "competitive",
    welfareRiskBand: "safe",
    rikishiPerceptions: [],
    ...overrides,
  } as PerceptionSnapshot;
}

function philosophy(intensityBias: TrainingPhilosophy["intensityBias"]): TrainingPhilosophy {
  return { focusBias: "balanced", intensityBias, recruitmentBias: "domestic" };
}

const baseInput = {
  riskAppetite: 0.5,
  welfareDiscipline: 0.9, // high — care-response active unless the test says otherwise
  mood: "content" as const,
  complianceCap: undefined,
  yearsInCharge: 0,
};

describe("training-culture synthesis — tradition baseline", () => {
  it("neutral master in a moderate house trains balanced", () => {
    const r = decideTrainingIntensity({
      ...baseInput,
      perception: makePerception(),
      archetype: "strategist",
      trainingPhilosophy: philosophy("moderate"),
    });
    expect(r.intensity).toBe("balanced");
  });

  it("neutral master in a grueling house trains intensive — the institutional default", () => {
    const r = decideTrainingIntensity({
      ...baseInput,
      perception: makePerception(),
      archetype: "strategist",
      trainingPhilosophy: philosophy("grueling"),
    });
    expect(r.intensity).toBe("intensive");
  });

  it("neutral master in a scientific house trains conservative", () => {
    const r = decideTrainingIntensity({
      ...baseInput,
      perception: makePerception(),
      archetype: "strategist",
      trainingPhilosophy: philosophy("scientific"),
    });
    expect(r.intensity).toBe("conservative");
  });
});

describe("training-culture synthesis — personality deviation weighted by tenure", () => {
  it("young-in-reign tyrant in a scientific house deviates only slightly — inherits the house line", () => {
    // tyrant deviation +2 × imprint 0.3 = 0.6 → +1 level over conservative baseline
    const r = decideTrainingIntensity({
      ...baseInput,
      perception: makePerception(),
      archetype: "tyrant",
      trainingPhilosophy: philosophy("scientific"),
      yearsInCharge: 0,
    });
    expect(r.intensity).toBe("balanced");
  });

  it("seasoned tyrant in a scientific house imprints fully — deviation dominates", () => {
    // tyrant +2 × imprint ~0.85 ≈ 1.7 → +2 levels over conservative → intensive
    const r = decideTrainingIntensity({
      ...baseInput,
      perception: makePerception(),
      archetype: "tyrant",
      trainingPhilosophy: philosophy("scientific"),
      yearsInCharge: 14,
    });
    expect(r.intensity).toBe("intensive");
  });

  it("nurturer in a grueling house softens the house line with tenure", () => {
    const r = decideTrainingIntensity({
      ...baseInput,
      perception: makePerception(),
      archetype: "nurturer",
      trainingPhilosophy: philosophy("grueling"),
      yearsInCharge: 14,
    });
    expect(r.intensity).toBe("balanced");
  });
});

describe("training-culture synthesis — tradition-coupled crisis response", () => {
  it("marginal-discipline master retreats at critical in a scientific house", () => {
    // discipline 0.6 vs adjusted threshold 0.5 − 0.15 = 0.35 → retreat
    const r = decideTrainingIntensity({
      ...baseInput,
      welfareDiscipline: 0.6,
      perception: makePerception({ welfareRiskBand: "critical" }),
      archetype: "strategist",
      trainingPhilosophy: philosophy("scientific"),
    });
    expect(r.intensity).toBe("conservative");
  });

  it("marginal-discipline master does NOT retreat at critical in a grueling house — institutional inertia", () => {
    // discipline 0.6 vs adjusted threshold 0.5 + 0.15 = 0.65 → no retreat;
    // synthesis stands: grueling baseline intensive, neutral deviation
    const r = decideTrainingIntensity({
      ...baseInput,
      welfareDiscipline: 0.6,
      perception: makePerception({ welfareRiskBand: "critical" }),
      archetype: "strategist",
      trainingPhilosophy: philosophy("grueling"),
    });
    expect(r.intensity).not.toBe("conservative");
  });

  it("negligent aggressive master in a grueling house trains punishing through the crisis — teeth", () => {
    // discipline 0.2 far below any threshold; tyrant +2 plus risk appetite
    // fine-tune on the grueling baseline pushes to the top of the ladder
    const r = decideTrainingIntensity({
      ...baseInput,
      welfareDiscipline: 0.2,
      riskAppetite: 0.95,
      perception: makePerception({ welfareRiskBand: "critical" }),
      archetype: "tyrant",
      trainingPhilosophy: philosophy("grueling"),
    });
    expect(r.intensity).toBe("punishing");
  });

  it("compliance cap still clamps even the negligence texture — exit machinery preserved", () => {
    const r = decideTrainingIntensity({
      ...baseInput,
      welfareDiscipline: 0.2,
      riskAppetite: 0.95,
      perception: makePerception({ welfareRiskBand: "critical" }),
      archetype: "tyrant",
      trainingPhilosophy: philosophy("grueling"),
      complianceCap: "balanced",
    });
    expect(r.intensity).toBe("balanced");
  });
});
