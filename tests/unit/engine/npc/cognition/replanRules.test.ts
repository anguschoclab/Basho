/**
 * replanRules.test.ts — L2 red-test gate for plan horizon/commitment semantics
 * (plan-d4440296c7a233a4 §3 C7, §4 L2 item 2).
 *
 * Pins the exact inversion of the current 8-week blanket replan: plans commit
 * to their estimated horizon, extend once under improvement, and break early
 * only through the five enumerated interruption triggers.
 */
import { describe, it, expect } from "vitest";
import {
  evaluateReplan,
  type ReplanContext,
} from "@/engine/npc/cognition/replanRules";

function ctx(overrides: Partial<ReplanContext> = {}): ReplanContext {
  return {
    week: 20,
    activePlan: { planId: "rebuilding", estimatedWeeks: 24, startedWeek: 0, extendedOnce: false },
    primaryMetricImprovedWithinTrailing2Basho: false,
    planGoalsUnmet: true,
    runwayCriticalOrDesperate: false,
    sanctionedOrProbation: false,
    planCoreSubjectDeparted: false,
    forcedSuccessionRisk: false,
    rosterBelowDemographicFloor: false,
    statusQuoBestChallengerScore: 0,
    statusQuoIncumbentScore: 0,
    ...overrides,
  };
}

describe("evaluateReplan — horizon commitment", () => {
  it("rebuilding (24wk) at week 8 → NO replan (the exact inversion of the current 8-week blanket)", () => {
    const decision = evaluateReplan(ctx({ activePlan: { planId: "rebuilding", estimatedWeeks: 24, startedWeek: 12, extendedOnce: false }, week: 20 }));
    // planAge = 20 − 12 = 8 < 24, no triggers → committed.
    expect(decision.replan).toBe(false);
    expect(decision.extendPlan).toBe(false);
  });

  it("at week 24 with metric unimproved → replan", () => {
    const decision = evaluateReplan(
      ctx({ activePlan: { planId: "rebuilding", estimatedWeeks: 24, startedWeek: 0, extendedOnce: false }, week: 24 })
    );
    expect(decision.replan).toBe(true);
    expect(decision.extendPlan).toBe(false);
  });

  it("no active plan → replan", () => {
    const decision = evaluateReplan(ctx({ activePlan: undefined }));
    expect(decision.replan).toBe(true);
  });
});

describe("evaluateReplan — extension semantics", () => {
  it("metric improved within trailing 2 basho + goals unmet at horizon → extends once (no replan)", () => {
    const decision = evaluateReplan(
      ctx({
        activePlan: { planId: "rebuilding", estimatedWeeks: 24, startedWeek: 0, extendedOnce: false },
        week: 24,
        primaryMetricImprovedWithinTrailing2Basho: true,
        planGoalsUnmet: true,
      })
    );
    expect(decision.replan).toBe(false);
    expect(decision.extendPlan).toBe(true);
  });

  it("extension requires goals UNMET — met goals at horizon → clean completion replan", () => {
    const decision = evaluateReplan(
      ctx({
        activePlan: { planId: "rebuilding", estimatedWeeks: 24, startedWeek: 0, extendedOnce: false },
        week: 24,
        primaryMetricImprovedWithinTrailing2Basho: true,
        planGoalsUnmet: false,
      })
    );
    expect(decision.replan).toBe(true);
    expect(decision.extendPlan).toBe(false);
  });

  it("extension never fires twice — already-extended plan at extended horizon replans even when improving", () => {
    // estimatedWeeks 24, extended once (+50% → 36). At week 36, extendedOnce
    // already true → replan despite continued improvement.
    const decision = evaluateReplan(
      ctx({
        activePlan: { planId: "rebuilding", estimatedWeeks: 36, startedWeek: 0, extendedOnce: true },
        week: 36,
        primaryMetricImprovedWithinTrailing2Basho: true,
        planGoalsUnmet: true,
      })
    );
    expect(decision.replan).toBe(true);
    expect(decision.extendPlan).toBe(false);
  });

  it("no extension before the horizon — improvement at week 20 of 24 does not extend early", () => {
    const decision = evaluateReplan(
      ctx({
        activePlan: { planId: "rebuilding", estimatedWeeks: 24, startedWeek: 0, extendedOnce: false },
        week: 20,
        primaryMetricImprovedWithinTrailing2Basho: true,
      })
    );
    expect(decision.replan).toBe(false);
    expect(decision.extendPlan).toBe(false);
  });
});

describe("evaluateReplan — interruption triggers", () => {
  // Interruption gate: planAge >= min(8, ceil(estimatedWeeks/2)) — for a 24wk
  // plan that is min(8, 12) = 8. Fixtures run at age 8+ unless noted.
  const base = { planId: "rebuilding", estimatedWeeks: 24, startedWeek: 0, extendedOnce: false };

  it("runway drops to critical/desperate while plan is not financial_consolidation → replan at age ≥ 8", () => {
    const decision = evaluateReplan(ctx({ week: 8, activePlan: { ...base }, runwayCriticalOrDesperate: true }));
    expect(decision.replan).toBe(true);
  });

  it("runway trigger does NOT fire for a financial_consolidation plan", () => {
    const decision = evaluateReplan(
      ctx({ week: 8, activePlan: { ...base, planId: "financial_consolidation" }, runwayCriticalOrDesperate: true })
    );
    expect(decision.replan).toBe(false);
  });

  it("runway trigger does NOT fire before the age gate (week 7 of 24)", () => {
    const decision = evaluateReplan(ctx({ week: 7, activePlan: { ...base }, runwayCriticalOrDesperate: true }));
    expect(decision.replan).toBe(false);
  });

  it("heya sanctioned while plan is not governance-oriented → replan", () => {
    const decision = evaluateReplan(ctx({ week: 10, activePlan: { ...base }, sanctionedOrProbation: true }));
    expect(decision.replan).toBe(true);
  });

  it("sanction trigger does NOT fire for a governance-oriented plan", () => {
    const decision = evaluateReplan(
      ctx({ week: 10, activePlan: { ...base, planId: "governance_rehabilitation" }, sanctionedOrProbation: true })
    );
    expect(decision.replan).toBe(false);
  });

  it("plan's core subject leaves/retires/dissolves → replan", () => {
    const decision = evaluateReplan(ctx({ week: 9, activePlan: { ...base }, planCoreSubjectDeparted: true }));
    expect(decision.replan).toBe(true);
  });

  it("forced succession risk materializes → replan", () => {
    const decision = evaluateReplan(ctx({ week: 9, activePlan: { ...base }, forcedSuccessionRisk: true }));
    expect(decision.replan).toBe(true);
  });

  it("roster collapses below demographic floor − 4 → replan", () => {
    const decision = evaluateReplan(ctx({ week: 9, activePlan: { ...base }, rosterBelowDemographicFloor: true }));
    expect(decision.replan).toBe(true);
  });

  it("interruption age gate uses ceil(estimatedWeeks/2) when smaller than 8 — 10wk plan triggers at age 5", () => {
    // min(8, ceil(10/2)) = min(8, 5) = 5.
    const decision = evaluateReplan(
      ctx({
        week: 5,
        activePlan: { planId: "yusho_defense", estimatedWeeks: 10, startedWeek: 0, extendedOnce: false },
        planCoreSubjectDeparted: true,
      })
    );
    expect(decision.replan).toBe(true);
  });

  it("10wk plan does NOT trigger at age 4", () => {
    const decision = evaluateReplan(
      ctx({
        week: 4,
        activePlan: { planId: "yusho_defense", estimatedWeeks: 10, startedWeek: 0, extendedOnce: false },
        planCoreSubjectDeparted: true,
      })
    );
    expect(decision.replan).toBe(false);
  });
});

describe("evaluateReplan — status_quo displacement", () => {
  const quoPlan = { planId: "status_quo", estimatedWeeks: 8, startedWeek: 0, extendedOnce: false };

  it("status_quo + challenger scoring ≥ 25 with margin ≥ 10 → replan", () => {
    const decision = evaluateReplan(
      ctx({ week: 4, activePlan: { ...quoPlan }, statusQuoBestChallengerScore: 65, statusQuoIncumbentScore: 50 })
    );
    expect(decision.replan).toBe(true);
  });

  it("status_quo + challenger ≥ 25 but margin < 10 → NO replan (commitment hysteresis)", () => {
    const decision = evaluateReplan(
      ctx({ week: 4, activePlan: { ...quoPlan }, statusQuoBestChallengerScore: 58, statusQuoIncumbentScore: 50 })
    );
    expect(decision.replan).toBe(false);
  });

  it("status_quo + challenger below 25 → NO replan regardless of margin", () => {
    const decision = evaluateReplan(
      ctx({ week: 4, activePlan: { ...quoPlan }, statusQuoBestChallengerScore: 24, statusQuoIncumbentScore: 10 })
    );
    expect(decision.replan).toBe(false);
  });

  it("status_quo at/after its estimated horizon replans through the normal horizon rule", () => {
    const decision = evaluateReplan(ctx({ week: 8, activePlan: { ...quoPlan } }));
    expect(decision.replan).toBe(true);
  });
});
