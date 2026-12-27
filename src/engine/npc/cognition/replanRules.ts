/**
 * replanRules.ts — plan horizon/commitment semantics
 * (plan-d4440296c7a233a4 §3 C7 — binding contract).
 *
 * The exact inversion of the old 8-week blanket replan: plans commit to their
 * estimated horizon, extend once under improvement, and break early only
 * through the five enumerated interruption triggers.
 */
import {
  REPLAN_GOVERNANCE_ORIENTED_PLAN_IDS,
  REPLAN_RUNWAY_EXEMPT_PLAN_IDS,
  PLAN_DISPLACEMENT_MARGIN,
  STATUS_QUO_DISPLACEMENT_SCORE,
} from "@/constants/engine/cognition";

export interface ReplanContext {
  week: number;
  activePlan?: {
    planId: string;
    /** the CURRENT committed horizon — already extended if extendedOnce */
    estimatedWeeks: number;
    startedWeek: number;
    extendedOnce: boolean;
  };
  primaryMetricImprovedWithinTrailing2Basho: boolean;
  planGoalsUnmet: boolean;
  runwayCriticalOrDesperate: boolean;
  sanctionedOrProbation: boolean;
  planCoreSubjectDeparted: boolean;
  forcedSuccessionRisk: boolean;
  rosterBelowDemographicFloor: boolean;
  /** best non-status-quo template score this review (status_quo displacement) */
  statusQuoBestChallengerScore: number;
  /** incumbent status_quo re-evaluated score this review */
  statusQuoIncumbentScore: number;
}

export interface ReplanDecision {
  replan: boolean;
  extendPlan: boolean;
}

/** Interruption age gate: min(8, ceil(estimatedWeeks/2)) — exact per C7.3. */
export function interruptionAgeGate(estimatedWeeks: number): number {
  return Math.min(8, Math.ceil(estimatedWeeks / 2));
}

export function evaluateReplan(ctx: ReplanContext): ReplanDecision {
  const plan = ctx.activePlan;
  // Rule 1 — no active plan.
  if (plan === undefined) return { replan: true, extendPlan: false };

  const planAge = ctx.week - plan.startedWeek;

  // Rule 3 — interruption triggers, age-gated. Crisis pre-empts commitment
  // and extension regardless of the plan's own metric trajectory.
  if (planAge >= interruptionAgeGate(plan.estimatedWeeks)) {
    const interrupted =
      (ctx.runwayCriticalOrDesperate && !REPLAN_RUNWAY_EXEMPT_PLAN_IDS.has(plan.planId)) ||
      (ctx.sanctionedOrProbation && !REPLAN_GOVERNANCE_ORIENTED_PLAN_IDS.has(plan.planId)) ||
      ctx.planCoreSubjectDeparted ||
      ctx.forcedSuccessionRisk ||
      ctx.rosterBelowDemographicFloor;
    if (interrupted) return { replan: true, extendPlan: false };
  }

  // Rule 2 — horizon. Extension is one-shot: improvement within the trailing
  // 2 basho with goals still unmet extends the plan once at +50%.
  if (planAge >= plan.estimatedWeeks) {
    if (!plan.extendedOnce && ctx.primaryMetricImprovedWithinTrailing2Basho && ctx.planGoalsUnmet) {
      return { replan: false, extendPlan: true };
    }
    return { replan: true, extendPlan: false };
  }

  // Rule 4 — status_quo displacement: a non-status-quo template scoring ≥ 25
  // displaces the incumbent only when it outscores the incumbent's
  // re-evaluated score by ≥ 10 (commitment hysteresis).
  if (plan.planId === "status_quo") {
    const scores = ctx.statusQuoBestChallengerScore >= STATUS_QUO_DISPLACEMENT_SCORE;
    const margin = ctx.statusQuoBestChallengerScore - ctx.statusQuoIncumbentScore >= PLAN_DISPLACEMENT_MARGIN;
    if (scores && margin) return { replan: true, extendPlan: false };
  }

  return { replan: false, extendPlan: false };
}
