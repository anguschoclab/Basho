/**
 * cadence.ts — per-heya review scheduling and critical wakeup triggers
 * (plan-d4440296c7a233a4 §3 C6 — binding contract).
 *
 * Routine cadence keys off memory.cognitionState.nextReviewWeek (divisor 3),
 * replacing positional slicing; full sweeps run during active_basho and on
 * month boundaries; the eight exact wakeup triggers force review for a
 * rotation-skipped heya.
 */
import {
  ROTATION_DIVISOR_WEEKS,
  WAKEUP_INJURED_SHARE,
  WAKEUP_SUCCESSION_AGE,
} from "@/constants/engine/cognition";

export interface CadenceContext {
  week: number;
  year: number;
  cyclePhase: string;
  isMonthBoundary: boolean;
  /** memory.cognitionState.nextReviewWeek — undefined for a fresh memory */
  nextReviewWeek?: number;
  runwayBand: string;
  funds: number;
  activeCrisisPresent: boolean;
  governanceStatus: string;
  newSanctionSinceLastReview: boolean;
  /** injured share of roster, 0..1 */
  injuredShare: number;
  anyKadoban: boolean;
  ozekiPromotionWindow: boolean;
  successionMandatory: boolean;
  oyakataAge: number;
  hasDesignatedSuccessor: boolean;
  pendingRequestExpiringWithin2Weeks: boolean;
  foreignMaterializationSlotChange: boolean;
}

export interface CadenceDecision {
  /** whether the heya reviews this week */
  review: boolean;
  /** true when a wakeup trigger forced review of a rotation-skipped heya */
  wakeup: boolean;
  /** the raw rotation position — week < nextReviewWeek */
  rotationSkipped: boolean;
  /** schedule write-back: week + divisor after any review; unchanged on skip */
  nextReviewWeekAfter?: number;
}

/** The eight exact critical wakeup triggers (C6). */
export function evaluateWakeupTriggers(ctx: CadenceContext): boolean {
  // 1. runway critical/desperate, or negative funds.
  if (ctx.runwayBand === "critical" || ctx.runwayBand === "desperate" || ctx.funds < 0) return true;
  // 2. active crisis present.
  if (ctx.activeCrisisPresent) return true;
  // 3. sanctioned/probation, or a new sanction since the last review.
  if (ctx.governanceStatus === "sanctioned" || ctx.governanceStatus === "probation") return true;
  if (ctx.newSanctionSinceLastReview) return true;
  // 4. injury cluster — injured share of roster ≥ 0.30.
  if (ctx.injuredShare >= WAKEUP_INJURED_SHARE) return true;
  // 5. kadoban rikishi, or ozeki in a yokozuna-promotion window.
  if (ctx.anyKadoban || ctx.ozekiPromotionWindow) return true;
  // 6. mandatory succession readiness, or age ≥ 64 without designated successor.
  if (ctx.successionMandatory) return true;
  if (ctx.oyakataAge >= WAKEUP_SUCCESSION_AGE && !ctx.hasDesignatedSuccessor) return true;
  // 7. pending rikishi request expiring within 2 weeks.
  if (ctx.pendingRequestExpiringWithin2Weeks) return true;
  // 8. signed foreign candidate pending materialization amid slot-rule change.
  if (ctx.foreignMaterializationSlotChange) return true;
  return false;
}

export function evaluateCadence(ctx: CadenceContext): CadenceDecision {
  const rotationSkipped = ctx.nextReviewWeek !== undefined && ctx.week < ctx.nextReviewWeek;
  const scheduledReview = ctx.nextReviewWeek === undefined || ctx.week >= ctx.nextReviewWeek;
  const fullSweep = ctx.cyclePhase === "active_basho" || ctx.isMonthBoundary;
  const triggerActive = evaluateWakeupTriggers(ctx);

  // A wakeup is a trigger-forced review that would NOT otherwise happen —
  // full-sweep weeks review every heya regardless of rotation, so a trigger
  // firing inside one is ordinary sweep business, not a wakeup.
  const wakeup = rotationSkipped && triggerActive && !fullSweep;
  const review = scheduledReview || fullSweep || triggerActive;

  return {
    review,
    wakeup,
    rotationSkipped,
    nextReviewWeekAfter: review ? ctx.week + ROTATION_DIVISOR_WEEKS : ctx.nextReviewWeek,
  };
}
