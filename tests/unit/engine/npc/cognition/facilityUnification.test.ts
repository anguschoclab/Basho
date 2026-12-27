/**
 * facilityUnification.test.ts — L3 red-test gate for the facility-investment
 * unification + posture-activation contract (plan-d4440296c7a233a4 §4 L3
 * item 3).
 *
 * Pins:
 *  - exactly ONE execution path performs NPC facility investment — the
 *    weekly kernel dispatcher; the monthly `processNpcAutoInvestment`
 *    out-of-portfolio spend is gone (static scan);
 *  - posture ACTIVATION: the spending-posture state machine (landed but
 *    unconsumed since L2) now gates discretionary spend — austerity blocks
 *    facility-investment intents regardless of utility;
 *  - posture hysteresis across scripted runway sequences: exact pinned
 *    transitions expansion → consolidation → austerity and hysteretic
 *    recovery (no boundary oscillation), reserve-target-relative per the
 *    C4 machine.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { projectPolicyProfile, type PolicyProfileInput } from "@/engine/npc/cognition/policyProfile";
import { postureBlocksIntentKind } from "@/engine/npc/cognition/kernel";

const TRAITS_NEUTRAL = {
  financeDiscipline: 0.5,
  riskTolerance: 0.5,
  upsideChasing: 0.5,
  varianceAversion: 0.5,
  pipelineBias: 0.5,
} as PolicyProfileInput["traits"];

function profileInput(overrides: Partial<PolicyProfileInput>): PolicyProfileInput {
  return {
    traits: TRAITS_NEUTRAL,
    archetype: "scientist",
    governancePressure: "low",
    runwayMonths: 6,
    runwayTrajectory: "stable",
    decliningRunwayStreak: 0,
    rosterSize: 20,
    crisisTriggerActive: false,
    mood: "content",
    ...overrides,
  } as PolicyProfileInput;
}

describe("single facility-investment execution path", () => {
  it("processNpcAutoInvestment no longer spends — no funds mutation remains", () => {
    // The unified contract: the monthly out-of-portfolio spend path is
    // gone — either the module itself is deleted or no spend arithmetic
    // survives in it. Facility investment for NPCs flows exclusively
    // through the weekly portfolio (upgrade_facility intents). This scan
    // is the static half of the proof; the behavioral half is the probe's
    // monthlyWeeklySpendCollisions metric.
    const path = resolve(__dirname, "../../../../../src/engine/tick/phases/monthly/facilities/npcInvestment.ts");
    if (existsSync(path)) {
      const source = readFileSync(path, "utf8");
      expect(source).not.toMatch(/heyaUpdates\.funds\s*=\s*currentFunds\s*-\s*upgradeCost/);
      expect(source).not.toMatch(/funds\s*-\s*upgradeCost/);
    }
  });
});

describe("posture activation — austerity gates discretionary spend", () => {
  it("austerity blocks upgrade_facility intents", () => {
    expect(postureBlocksIntentKind("austerity", "upgrade_facility")).toBe(true);
  });

  it("consolidation does not block upgrade_facility", () => {
    expect(postureBlocksIntentKind("consolidation", "upgrade_facility")).toBe(false);
  });

  it("expansion does not block upgrade_facility", () => {
    expect(postureBlocksIntentKind("expansion", "upgrade_facility")).toBe(false);
  });

  it("austerity never blocks crisis-essential intents (rescue is always legal)", () => {
    expect(postureBlocksIntentKind("austerity", "seek_rescue")).toBe(false);
  });
});

describe("posture hysteresis across scripted runway sequences (C4 machine)", () => {
  // Neutral traits pin reserveTargetMonths = 2 + 6(0.5) + 2(0) − 2(0.5) = 4.
  // Transitions are reserve-target-relative: expansion → consolidation below
  // target+1 (5), consolidation → austerity below target−1 (3), recovery
  // consolidation → expansion requires ≥ target+3 (7) AND improving.
  it("expansion → consolidation → austerity on a falling sequence, one transition per review", () => {
    // Start in expansion (reached at high improving runway).
    let posture = projectPolicyProfile(
      profileInput({ runwayMonths: 9, runwayTrajectory: "improving", priorSpendingPosture: "consolidation" })
    ).spendingPosture;
    expect(posture).toBe("expansion");

    // Runway falls to 5.5 — still above target+1=5? no: 5.5 >= 5 → stays.
    posture = projectPolicyProfile(
      profileInput({ runwayMonths: 5.5, priorSpendingPosture: posture })
    ).spendingPosture;
    expect(posture).toBe("expansion");

    // Runway 4.5 < 5 → consolidation (exactly one transition).
    posture = projectPolicyProfile(
      profileInput({ runwayMonths: 4.5, priorSpendingPosture: posture })
    ).spendingPosture;
    expect(posture).toBe("consolidation");

    // Runway 3.5 ≥ 3 → still consolidation (no skip straight to austerity).
    posture = projectPolicyProfile(
      profileInput({ runwayMonths: 3.5, priorSpendingPosture: posture })
    ).spendingPosture;
    expect(posture).toBe("consolidation");

    // Runway 2.5 < 3 → austerity.
    posture = projectPolicyProfile(
      profileInput({ runwayMonths: 2.5, priorSpendingPosture: posture })
    ).spendingPosture;
    expect(posture).toBe("austerity");
  });

  it("hysteresis: no oscillation at the consolidation/expansion boundary", () => {
    // In consolidation at runway 6 (≥ target+1 but < target+3): stays put
    // even while improving — the re-entry bar is target+3.
    const posture = projectPolicyProfile(
      profileInput({ runwayMonths: 6, runwayTrajectory: "improving", priorSpendingPosture: "consolidation" })
    ).spendingPosture;
    expect(posture).toBe("consolidation");
  });

  it("hysteresis release: expansion resumes at target+3 with improving trajectory", () => {
    const posture = projectPolicyProfile(
      profileInput({ runwayMonths: 7, runwayTrajectory: "improving", priorSpendingPosture: "consolidation" })
    ).spendingPosture;
    expect(posture).toBe("expansion");
  });

  it("austerity recovery requires target+1 AND improving — a flat trajectory holds austerity", () => {
    const posture = projectPolicyProfile(
      profileInput({ runwayMonths: 5.5, runwayTrajectory: "stable", priorSpendingPosture: "austerity" })
    ).spendingPosture;
    expect(posture).toBe("austerity");
  });

  it("declining streak forces austerity regardless of runway level", () => {
    const posture = projectPolicyProfile(
      profileInput({ runwayMonths: 6, decliningRunwayStreak: 2, priorSpendingPosture: "consolidation" })
    ).spendingPosture;
    expect(posture).toBe("austerity");
  });
});
