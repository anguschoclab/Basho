/**
 * policyProfile.ts — manager policy projection
 * (plan-d4440296c7a233a4 §3 C4 — binding contract).
 *
 * Recomputed each review from immutable traits + dynamic-but-legitimate state
 * (mood, pressure, legacy). Traits themselves never mutate — mood/plans
 * modulate through this projection only. Pure and deterministic.
 */
import {
  ARCHETYPE_ROSTER_BANDS,
  GOVERNANCE_PRESSURE_SCORES,
  ROSTER_TARGET_LO_FLOOR,
} from "@/constants/engine/cognition";
import type { ManagerTraits, OyakataArchetype } from "@/engine/types/oyakata";

export type SpendingPosture = "austerity" | "consolidation" | "expansion";

export interface ManagerPolicyProfile {
  reserveTargetMonths: number;
  riskAppetite: number;
  attentionBudget: number;
  rosterTargetLo: number;
  rosterTargetHi: number;
  trainingRiskPosture: number;
  foreignPursuit: number;
  metaReactivity: number;
  spendingPosture: SpendingPosture;
  loyaltyWeight: number;
  legacyInfluence: number;
}

export interface PolicyProfileInput {
  traits: ManagerTraits;
  archetype: OyakataArchetype;
  /** current oyakata mood id (content/furious/obsessed/frustrated/anxious/…) */
  mood: string;
  governancePressure: "none" | "watch" | "active" | "crisis";
  /** any C6 wakeup trigger active this review */
  crisisTriggerActive: boolean;
  runwayMonths: number;
  runwayTrajectory: "improving" | "stable" | "declining";
  /** consecutive reviews with declining trajectory (caller-tracked) */
  decliningRunwayStreak: number;
  /** undefined → initial state consolidation */
  priorSpendingPosture?: SpendingPosture;
  pipelineOpen: boolean;
  /** hottest own-rivalry heat/100 weighted by rivalrySensitivity, 0..1 */
  rivalryHeatPressure: number;
  /** C11.5 — a heya-level rivalry at heat ≥ 40 distorts variance acceptance. */
  heatedRivalryActive?: boolean;
  /** L5 meta-lever 2 — committed-posture roster contraction/expansion shift. */
  metaRosterTargetShift?: number;
  legacyCulturalMomentum?: number;
  legacyBashoRemaining?: number;
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

/**
 * Spending-posture hysteresis state machine (C4 — exact transitions, one
 * transition per review):
 *   expansion     → consolidation when runway < reserveTarget + 1
 *   consolidation → austerity     when runway < reserveTarget − 1, or the
 *                                 trajectory declines for 2 consecutive reviews
 *   austerity     → consolidation when runway ≥ reserveTarget + 1 and improving
 *   consolidation → expansion     when runway ≥ reserveTarget + 3 and improving
 *   initial state consolidation.
 */
function transitionSpendingPosture(input: PolicyProfileInput, reserveTarget: number): SpendingPosture {
  const prior = input.priorSpendingPosture ?? "consolidation";
  const runway = input.runwayMonths;
  const improving = input.runwayTrajectory === "improving";
  switch (prior) {
    case "expansion":
      if (runway < reserveTarget + 1) return "consolidation";
      return "expansion";
    case "consolidation":
      if (runway < reserveTarget - 1 || input.decliningRunwayStreak >= 2) return "austerity";
      if (runway >= reserveTarget + 3 && improving) return "expansion";
      return "consolidation";
    case "austerity":
      if (runway >= reserveTarget + 1 && improving) return "consolidation";
      return "austerity";
  }
}

export function projectPolicyProfile(input: PolicyProfileInput): ManagerPolicyProfile {
  const t = input.traits;

  // reserveTargetMonths — exact formula, clamped [1, 10].
  const pressureScore = GOVERNANCE_PRESSURE_SCORES[input.governancePressure] ?? 0;
  const reserveTargetMonths = clamp(
    2 + 6 * t.financeDiscipline + 2 * pressureScore - 2 * t.riskTolerance,
    1,
    10
  );

  // riskAppetite. C11.5 — heated+ rivalries distort variance acceptance:
  // effective upsideChasing +0.1 while the feud burns (documented exact
  // position in the canonical formula).
  const upsideEffective = t.upsideChasing + (input.heatedRivalryActive ? 0.1 : 0);
  const riskAppetite = clamp01(0.6 * t.riskTolerance + 0.25 * upsideEffective - 0.15 * t.varianceAversion);

  // attentionBudget — additive composition on base 2 (reconciles C4/C8):
  // +1 crisis trigger, −1 anxious/defeated.
  const moodDepressed = input.mood === "defeated" || input.mood === "anxious";
  const attentionBudget = 2 + (input.crisisTriggerActive ? 1 : 0) - (moodDepressed ? 1 : 0);

  // roster target — C3 exact rule over the archetype band, shifted by the
  // L5 committed-posture lever: embrace expands (+1), counter contracts (−1).
  const band = rosterTargetBandOf(input.archetype, t);
  const shift = input.metaRosterTargetShift ?? 0;
  const rosterTargetLo = Math.max(1, band.lo + shift);
  const rosterTargetHi = Math.max(rosterTargetLo, band.hi + shift);

  // trainingRiskPosture — mood adjustment (+0.15 furious/obsessed) before clamp.
  const furiousMood = input.mood === "furious" || input.mood === "obsessed";
  const trainingRiskPosture = clamp01(
    0.5 * t.riskTolerance +
      0.3 * t.starBias -
      0.4 * t.welfareSensitivity +
      0.3 * input.rivalryHeatPressure +
      (furiousMood ? 0.15 : 0)
  );

  // foreignPursuit — replaces the dead quirk/trait mashup.
  const foreignPursuit = foreignPursuitOf(t, input.pipelineOpen === true);

  // metaReactivity — mood adjustment (+0.2 inspired, −0.2 defeated) before clamp.
  const metaReactivity = clamp01(
    1 -
      t.identityRigidity * 0.7 -
      t.patience * 0.3 +
      (input.archetype === "gambler" ? 0.3 : 0) +
      (input.mood === "inspired" ? 0.2 : 0) -
      (input.mood === "defeated" ? 0.2 : 0)
  );

  const spendingPosture = transitionSpendingPosture(input, reserveTargetMonths);

  // legacyInfluence — cultural momentum scaled by remaining duration.
  const legacyInfluence =
    input.legacyCulturalMomentum !== undefined && input.legacyBashoRemaining !== undefined
      ? input.legacyCulturalMomentum * (input.legacyBashoRemaining / 3)
      : 0;

  return {
    reserveTargetMonths,
    riskAppetite,
    attentionBudget,
    rosterTargetLo,
    rosterTargetHi,
    trainingRiskPosture,
    foreignPursuit,
    metaReactivity,
    spendingPosture,
    loyaltyWeight: t.loyalty,
    legacyInfluence,
  };
}

/**
 * The trait-derived foreign-pursuit posture — single source for both the
 * policy projection and the L4A mission/recruitment evaluation callsites.
 * `pipelineOpen` doubles the dual-citizen preference term: a live foreign
 * pipeline makes dual-citizen fluency actionable.
 */
export function foreignPursuitOf(
  traits: Pick<ManagerTraits, "foreignSlotAggression" | "dualCitizenPreference">,
  pipelineOpen: boolean
): number {
  return clamp01(
    traits.foreignSlotAggression + 0.2 * traits.dualCitizenPreference * (pipelineOpen ? 1 : 0)
  );
}

/**
 * The trait-derived roster-target band — single source for the policy
 * projection and the L4A organic-demand/mission intent generation. C3 exact
 * rule over the archetype band: pipeline bias widens both ends, star bias
 * trims the ceiling.
 */
export function rosterTargetBandOf(
  archetype: OyakataArchetype,
  traits: Pick<ManagerTraits, "pipelineBias" | "starBias">
): { lo: number; hi: number } {
  const band = ARCHETYPE_ROSTER_BANDS[archetype];
  const lo = band.lo + Math.round(4 * (traits.pipelineBias - 0.5));
  const hi =
    band.hi + Math.round(6 * (traits.pipelineBias - 0.5)) - Math.round(4 * (traits.starBias - 0.5));
  const rosterTargetLo = Math.max(ROSTER_TARGET_LO_FLOOR, lo);
  return { lo: rosterTargetLo, hi: Math.max(rosterTargetLo, hi) };
}
