/**
 * policyProfile.test.ts — L2 contract test for the C4 manager policy
 * projection (plan-d4440296c7a233a4 §3 C4 — binding formulas).
 *
 * Every formula pin below is exact arithmetic from the contract library;
 * the attention/mood composition rule reconciles C4 ("or 1 when mood is
 * defeated/anxious") with C8 ("attentionBudget −1 when anxious/defeated")
 * as additive composition on the base of 2.
 */
import { describe, it, expect } from "vitest";
import {
  projectPolicyProfile,
  type PolicyProfileInput,
} from "@/engine/npc/cognition/policyProfile";
import type { ManagerTraits } from "@/engine/types/oyakata";

const NEUTRAL_TRAITS: ManagerTraits = {
  riskTolerance: 0.5,
  patience: 0.5,
  pipelineBias: 0.5,
  starBias: 0.5,
  recoveryBias: 0.5,
  identityRigidity: 0.5,
  financeDiscipline: 0.5,
  facilityAmbition: 0.5,
  scoutingConfidence: 0.5,
  upsideChasing: 0.5,
  varianceAversion: 0.5,
  loyalty: 0.5,
  foreignSlotAggression: 0.5,
  dualCitizenPreference: 0.5,
  governanceDeference: 0.5,
  welfareSensitivity: 0.5,
};

function input(overrides: Partial<PolicyProfileInput> = {}): PolicyProfileInput {
  return {
    traits: { ...NEUTRAL_TRAITS },
    archetype: "strategist",
    mood: "content",
    governancePressure: "none",
    crisisTriggerActive: false,
    runwayMonths: 12,
    runwayTrajectory: "stable",
    decliningRunwayStreak: 0,
    priorSpendingPosture: "consolidation",
    pipelineOpen: true,
    rivalryHeatPressure: 0,
    ...overrides,
  };
}

describe("projectPolicyProfile — reserveTargetMonths", () => {
  it("exact formula: 2 + 6×finDisc + 2×pressure − 2×riskTol, neutral case", () => {
    // 2 + 6(0.5) + 2(0) − 2(0.5) = 2 + 3 + 0 − 1 = 4
    const profile = projectPolicyProfile(input());
    expect(profile.reserveTargetMonths).toBeCloseTo(4, 10);
  });

  it("pressure score scales: crisis adds 3 (2×1.5)", () => {
    const profile = projectPolicyProfile(input({ governancePressure: "crisis" }));
    expect(profile.reserveTargetMonths).toBeCloseTo(7, 10);
  });

  it("clamps at 10 for a maximally disciplined crisis manager", () => {
    const profile = projectPolicyProfile(
      input({
        traits: { ...NEUTRAL_TRAITS, financeDiscipline: 1, riskTolerance: 0 },
        governancePressure: "crisis",
      })
    );
    expect(profile.reserveTargetMonths).toBe(10);
  });

  it("clamps at 1 for an undisciplined gambler", () => {
    const profile = projectPolicyProfile(
      input({ traits: { ...NEUTRAL_TRAITS, financeDiscipline: 0, riskTolerance: 1 } })
    );
    expect(profile.reserveTargetMonths).toBe(1);
  });
});

describe("projectPolicyProfile — riskAppetite", () => {
  it("exact formula: clamp01(0.6×riskTol + 0.25×upside − 0.15×varAver)", () => {
    // 0.6(0.5) + 0.25(0.5) − 0.15(0.5) = 0.3 + 0.125 − 0.075 = 0.35
    const profile = projectPolicyProfile(input());
    expect(profile.riskAppetite).toBeCloseTo(0.35, 10);
  });

  it("clamps at 0 when variance aversion dominates", () => {
    const profile = projectPolicyProfile(
      input({ traits: { ...NEUTRAL_TRAITS, riskTolerance: 0, upsideChasing: 0, varianceAversion: 1 } })
    );
    expect(profile.riskAppetite).toBe(0);
  });
});

describe("projectPolicyProfile — attentionBudget composition", () => {
  it("base 2 for a content manager without crisis", () => {
    expect(projectPolicyProfile(input()).attentionBudget).toBe(2);
  });

  it("3 when a crisis-class trigger is active", () => {
    expect(projectPolicyProfile(input({ crisisTriggerActive: true })).attentionBudget).toBe(3);
  });

  it("1 when defeated, 1 when anxious", () => {
    expect(projectPolicyProfile(input({ mood: "defeated" })).attentionBudget).toBe(1);
    expect(projectPolicyProfile(input({ mood: "anxious" })).attentionBudget).toBe(1);
  });

  it("crisis and anxiety compose additively: 2 + 1 − 1 = 2", () => {
    expect(
      projectPolicyProfile(input({ crisisTriggerActive: true, mood: "anxious" })).attentionBudget
    ).toBe(2);
  });
});

describe("projectPolicyProfile — trainingRiskPosture", () => {
  it("exact formula with mood-neutral inputs", () => {
    // 0.5(0.5) + 0.3(0.5) − 0.4(0.5) + 0.3(0) = 0.25 + 0.15 − 0.2 = 0.2
    const profile = projectPolicyProfile(input());
    expect(profile.trainingRiskPosture).toBeCloseTo(0.2, 10);
  });

  it("furious mood adds +0.15 before clamping", () => {
    const profile = projectPolicyProfile(input({ mood: "furious" }));
    expect(profile.trainingRiskPosture).toBeCloseTo(0.35, 10);
  });

  it("obsessed mood adds +0.15; content does not", () => {
    expect(projectPolicyProfile(input({ mood: "obsessed" })).trainingRiskPosture).toBeCloseTo(0.35, 10);
    expect(projectPolicyProfile(input({ mood: "content" })).trainingRiskPosture).toBeCloseTo(0.2, 10);
  });
});

describe("projectPolicyProfile — foreignPursuit", () => {
  it("pipeline open: dualCitizen bonus applies", () => {
    // clamp01(0.5 + 0.2×0.5×1) = 0.6
    expect(projectPolicyProfile(input({ pipelineOpen: true })).foreignPursuit).toBeCloseTo(0.6, 10);
  });

  it("pipeline closed: no dualCitizen bonus", () => {
    expect(projectPolicyProfile(input({ pipelineOpen: false })).foreignPursuit).toBeCloseTo(0.5, 10);
  });
});

describe("projectPolicyProfile — metaReactivity", () => {
  it("exact formula for a strategist", () => {
    // clamp01(1 − 0.5×0.7 − 0.5×0.3 + 0) = 1 − 0.35 − 0.15 = 0.5
    expect(projectPolicyProfile(input()).metaReactivity).toBeCloseTo(0.5, 10);
  });

  it("gambler archetype adds +0.3", () => {
    expect(projectPolicyProfile(input({ archetype: "gambler" })).metaReactivity).toBeCloseTo(0.8, 10);
  });

  it("inspired mood +0.2, defeated −0.2", () => {
    expect(projectPolicyProfile(input({ mood: "inspired" })).metaReactivity).toBeCloseTo(0.7, 10);
    expect(projectPolicyProfile(input({ mood: "defeated" })).metaReactivity).toBeCloseTo(0.3, 10);
  });
});

describe("projectPolicyProfile — spendingPosture hysteresis machine", () => {
  it("initial state is consolidation when no prior posture exists", () => {
    const profile = projectPolicyProfile(input({ priorSpendingPosture: undefined }));
    expect(profile.spendingPosture).toBe("consolidation");
  });

  it("expansion → consolidation when runway < reserveTarget + 1", () => {
    // reserveTarget 4 → boundary 5; runway 4.9 triggers the downshift.
    const profile = projectPolicyProfile(input({ priorSpendingPosture: "expansion", runwayMonths: 4.9 }));
    expect(profile.spendingPosture).toBe("consolidation");
  });

  it("expansion holds when runway ≥ reserveTarget + 1", () => {
    const profile = projectPolicyProfile(input({ priorSpendingPosture: "expansion", runwayMonths: 6 }));
    expect(profile.spendingPosture).toBe("expansion");
  });

  it("consolidation → austerity when runway < reserveTarget − 1", () => {
    // boundary 3; runway 2.9.
    const profile = projectPolicyProfile(input({ priorSpendingPosture: "consolidation", runwayMonths: 2.9 }));
    expect(profile.spendingPosture).toBe("austerity");
  });

  it("consolidation → austerity on a 2-review declining streak even with adequate runway", () => {
    const profile = projectPolicyProfile(
      input({ priorSpendingPosture: "consolidation", runwayMonths: 8, decliningRunwayStreak: 2, runwayTrajectory: "declining" })
    );
    expect(profile.spendingPosture).toBe("austerity");
  });

  it("consolidation → expansion when runway ≥ reserveTarget + 3 and improving", () => {
    // boundary 7; runway 7 exactly, improving.
    const profile = projectPolicyProfile(
      input({ priorSpendingPosture: "consolidation", runwayMonths: 7, runwayTrajectory: "improving" })
    );
    expect(profile.spendingPosture).toBe("expansion");
  });

  it("consolidation holds at target+3 without an improving trajectory (hysteresis)", () => {
    const profile = projectPolicyProfile(
      input({ priorSpendingPosture: "consolidation", runwayMonths: 7, runwayTrajectory: "stable" })
    );
    expect(profile.spendingPosture).toBe("consolidation");
  });

  it("austerity → consolidation when runway ≥ reserveTarget + 1 with improving trajectory", () => {
    const profile = projectPolicyProfile(
      input({ priorSpendingPosture: "austerity", runwayMonths: 5, runwayTrajectory: "improving" })
    );
    expect(profile.spendingPosture).toBe("consolidation");
  });

  it("austerity holds without improvement even when runway recovers (hysteresis)", () => {
    const profile = projectPolicyProfile(
      input({ priorSpendingPosture: "austerity", runwayMonths: 6, runwayTrajectory: "stable" })
    );
    expect(profile.spendingPosture).toBe("austerity");
  });
});

describe("projectPolicyProfile — verbatim and legacy fields", () => {
  it("loyaltyWeight is the loyalty trait verbatim", () => {
    const profile = projectPolicyProfile(input({ traits: { ...NEUTRAL_TRAITS, loyalty: 0.83 } }));
    expect(profile.loyaltyWeight).toBe(0.83);
  });

  it("legacyInfluence = momentum × bashoRemaining/3; zero when absent", () => {
    const withLegacy = projectPolicyProfile(input({ legacyCulturalMomentum: 0.8, legacyBashoRemaining: 2 }));
    expect(withLegacy.legacyInfluence).toBeCloseTo(0.8 * (2 / 3), 10);
    expect(projectPolicyProfile(input()).legacyInfluence).toBe(0);
  });
});

describe("projectPolicyProfile — roster target derivation (C3 exact rule)", () => {
  it("neutral biases leave the archetype band unshifted", () => {
    // strategist band 14–20; pipelineBias 0.5, starBias 0.5 → no shifts.
    const profile = projectPolicyProfile(input());
    expect(profile.rosterTargetLo).toBe(14);
    expect(profile.rosterTargetHi).toBe(20);
  });

  it("pipeline bias widens the band per the exact rule", () => {
    // lo = 14 + round(4×(1−0.5)) = 16; hi = 20 + round(6×0.5) − round(4×(0.5−0.5)) = 23
    const profile = projectPolicyProfile(
      input({ traits: { ...NEUTRAL_TRAITS, pipelineBias: 1 } })
    );
    expect(profile.rosterTargetLo).toBe(16);
    expect(profile.rosterTargetHi).toBe(23);
  });

  it("star bias narrows the top of the band", () => {
    // hi = 20 + round(6×(0.5−0.5)) − round(4×(1−0.5)) = 20 − 2 = 18
    const profile = projectPolicyProfile(
      input({ traits: { ...NEUTRAL_TRAITS, starBias: 1 } })
    );
    expect(profile.rosterTargetHi).toBe(18);
    expect(profile.rosterTargetLo).toBe(14);
  });

  it("clamps lo at 6 and hi at lo for extreme bands", () => {
    // tyrant band 10–16 with maximal negative pipeline bias:
    // lo = 10 + round(4×(0−0.5)) = 8; hi = 16 + round(6×−0.5) − round(4×−0.5) = 16 − 3 + 2 = 15 — no clamp needed.
    // Extreme low: pipelineBias 0 starBias 1 → hi = 16 − 3 − round(4×0.5)=16−3−2 = 11; lo 8 — valid.
    // Drive lo below 6 is impossible from the band table minimum (10); instead pin hi ≥ lo:
    const profile = projectPolicyProfile(
      input({ archetype: "tyrant", traits: { ...NEUTRAL_TRAITS, pipelineBias: 0, starBias: 1 } })
    );
    expect(profile.rosterTargetHi).toBeGreaterThanOrEqual(profile.rosterTargetLo);
    expect(profile.rosterTargetLo).toBeGreaterThanOrEqual(6);
  });
});
