/**
 * Development curves and potential-ability tables for rikishi lifecycle.
 *
 * Models how Current Ability (CA) approaches Potential Ability (PA) with age,
 * and how physical size develops over a career. All values tunable here —
 * the engine reads them as data.
 */

import type { Rank } from "@/engine/types/banzuke";

export type DevelopmentProfile =
  "prodigy" | "standard" | "late_bloomer" | "journeyman" | "early_peaker";

export type AttributeGroup = "size_height" | "size_weight" | "physical" | "technical" | "mental";

/** Weighted picker for development profile at generation. */
export const DEVELOPMENT_PROFILE_WEIGHTS: Record<DevelopmentProfile, number> = {
  prodigy: 0.05,
  standard: 0.65,
  late_bloomer: 0.15,
  journeyman: 0.1,
  early_peaker: 0.05,
};

/** Preset modifiers per profile. Underlying system is continuous. */
export const PROFILE_PRESETS: Record<
  DevelopmentProfile,
  { developmentSpeed: number; peakAgeOffset: number; ceilingFraction: number }
> = {
  // ceilingFraction = max fraction of PA actually reachable (journeymen never max out)
  prodigy: { developmentSpeed: 1.4, peakAgeOffset: -3, ceilingFraction: 1.0 },
  standard: { developmentSpeed: 1.0, peakAgeOffset: 0, ceilingFraction: 1.0 },
  late_bloomer: { developmentSpeed: 0.75, peakAgeOffset: 2, ceilingFraction: 1.0 },
  journeyman: { developmentSpeed: 0.7, peakAgeOffset: 0, ceilingFraction: 0.75 },
  early_peaker: { developmentSpeed: 1.35, peakAgeOffset: -4, ceilingFraction: 0.9 },
};

/**
 * Peak ages per attribute group. Speed peaks early, mental late.
 * `rise` = years from debut-age (15) to peak; `fall` = years past peak to age-40 floor.
 */
export const ATTRIBUTE_PEAK: Record<
  AttributeGroup,
  {
    peakAge: number;
    riseYears: number;
    declinePerYear: number;
    earlyFraction: number;
    declineAccelerationStartYears: number;
    declineAccelerationPerYearSquared: number;
  }
> = {
  // earlyFraction = fraction of PA expressed at age 15 (before development)
  // H1 convex decline: post-peak loss = declinePerYear*y +
  // declineAccelerationPerYearSquared * max(0, y - declineAccelerationStartYears)^2.
  // size rows carry zero acceleration — size_height never declines, size_weight
  // keeps its exact legacy linear shape.
  size_height: {
    peakAge: 19, riseYears: 4, declinePerYear: 0.0, earlyFraction: 0.88,
    declineAccelerationStartYears: 0, declineAccelerationPerYearSquared: 0,
  },
  size_weight: {
    peakAge: 27, riseYears: 12, declinePerYear: 0.005, earlyFraction: 0.55,
    declineAccelerationStartYears: 0, declineAccelerationPerYearSquared: 0,
  },
  physical: {
    peakAge: 26, riseYears: 11, declinePerYear: 0.008, earlyFraction: 0.6,
    declineAccelerationStartYears: 4, declineAccelerationPerYearSquared: 0.0025,
  },
  technical: {
    peakAge: 30, riseYears: 15, declinePerYear: 0.004, earlyFraction: 0.5,
    declineAccelerationStartYears: 6, declineAccelerationPerYearSquared: 0.002,
  },
  mental: {
    peakAge: 32, riseYears: 17, declinePerYear: 0.003, earlyFraction: 0.45,
    declineAccelerationStartYears: 6, declineAccelerationPerYearSquared: 0.0015,
  },
};

/** Which attribute group each RikishiStats key belongs to. */
export const STAT_GROUP: Record<
  | "power"
  | "speed"
  | "stamina"
  | "technique"
  | "balance"
  | "adaptability"
  | "mental"
  | "aggression",
  AttributeGroup
> = {
  power: "physical",
  speed: "physical",
  stamina: "physical",
  technique: "technical",
  balance: "technical",
  adaptability: "technical",
  mental: "mental",
  aggression: "physical",
};

/**
 * PA distribution by rank. Mean and σ — biased high for top ranks but with
 * fat-tail sampling to allow sleeper makushita with ozeki-level PA, and
 * maegashira plateauing below their potential.
 */
export const PA_BY_RANK: Record<Rank, { mean: number; stdDev: number }> = {
  yokozuna: { mean: 88, stdDev: 5 },
  ozeki: { mean: 82, stdDev: 6 },
  sekiwake: { mean: 76, stdDev: 7 },
  komusubi: { mean: 72, stdDev: 7 },
  maegashira: { mean: 64, stdDev: 9 },
  juryo: { mean: 58, stdDev: 9 },
  makushita: { mean: 54, stdDev: 10 },
  sandanme: { mean: 50, stdDev: 10 },
  jonidan: { mean: 46, stdDev: 11 },
  jonokuchi: { mean: 44, stdDev: 12 },
};

/**
 * Elite ceiling tail — the share of recurring candidates whose potential is
 * drawn from sekitori-tier means instead of the jonokuchi row. Measured
 * (probe-sanyaku-tenure, 6yr + 400-candidate sample): the fat-tail roll
 * supplies juryo/maegashira material (79/400 ≥58, 16/400 ≥64) but ZERO
 * sanyaku-calibre ceilings (0/400 ≥72), so the S/K ranks have no elite
 * pipeline. A 3% tail re-rolls the ceiling from the tiers below —
 * ~1.65%/0.75%/0.45%/0.15% per cohort — enough to staff the elite ranks
 * without flooding them.
 */
export const ELITE_CEILING_TAIL_CHANCE = 0.045;
export const ELITE_CEILING_TIERS: [Rank, number][] = [
  ["maegashira", 0.54],
  ["komusubi", 0.24],
  ["sekiwake", 0.14],
  ["ozeki", 0.06],
  // Yokozuna-tier ceilings must exist for dominance to emerge: 14-yr probe
  // measured elite CA compressing to ~62–74 because the tail stopped one
  // rank short. ~0.09% of recruits (≈1 per ~6 cohort-years across pools).
  ["yokozuna", 0.02],
];

/** Age distribution by rank — Gaussian, biased but not hard-gated. */
export const AGE_BY_RANK: Record<Rank, { mean: number; stdDev: number; min: number; max: number }> =
  {
    yokozuna: { mean: 29, stdDev: 3.5, min: 20, max: 34 },
    ozeki: { mean: 27, stdDev: 3.5, min: 20, max: 32 },
    sekiwake: { mean: 26, stdDev: 3, min: 19, max: 31 },
    komusubi: { mean: 25, stdDev: 3, min: 19, max: 30 },
    maegashira: { mean: 26, stdDev: 4, min: 18, max: 31 },
    juryo: { mean: 24, stdDev: 3.5, min: 17, max: 29 },
    makushita: { mean: 22, stdDev: 3, min: 16, max: 27 },
    sandanme: { mean: 20, stdDev: 2.5, min: 15, max: 25 },
    jonidan: { mean: 18, stdDev: 2, min: 15, max: 23 },
    jonokuchi: { mean: 17, stdDev: 1.5, min: 15, max: 21 },
  };

/**
 * Genesis-only age distribution — D16. Genesis mints a cross-sectional
 * snapshot of an ongoing ecosystem: survivors accumulate at rank, so the
 * means sit a year or two above the intake table and the max caps extend
 * into the real veteran span (active makuuchi veterans fight to ~38,
 * juryo grinders to mid-30s). The intake table (AGE_BY_RANK) stays narrow
 * because recruits genuinely are young — the two channels must not share
 * a distribution (register warning: rollAgeForRank serves both).
 */
export const GENESIS_AGE_BY_RANK: Record<Rank, { mean: number; stdDev: number; min: number; max: number }> =
  {
    yokozuna: { mean: 30, stdDev: 3.5, min: 22, max: 36 },
    ozeki: { mean: 28.5, stdDev: 3.5, min: 21, max: 36 },
    sekiwake: { mean: 27.5, stdDev: 3, min: 20, max: 35 },
    komusubi: { mean: 27, stdDev: 3, min: 20, max: 34 },
    maegashira: { mean: 28, stdDev: 4, min: 19, max: 38 },
    juryo: { mean: 26, stdDev: 3.5, min: 18, max: 36 },
    makushita: { mean: 23, stdDev: 3, min: 16, max: 32 },
    sandanme: { mean: 21, stdDev: 2.5, min: 15, max: 28 },
    jonidan: { mean: 19, stdDev: 2, min: 15, max: 25 },
    jonokuchi: { mean: 18, stdDev: 1.5, min: 15, max: 23 },
  };

/** Size potential ranges (post-maturity ceiling). */
export const SIZE_POTENTIAL = {
  heightCm: { mean: 183, stdDev: 7, min: 165, max: 208 },
  weightKg: { mean: 155, stdDev: 22, min: 95, max: 230 },
};

/**
 * Returns a 0–1 maturity multiplier for a given attribute group at a given age.
 * Applied as: CA = PA * ceilingFraction * maturity(age, group).
 *
 * Shape: earlyFraction at age 15 → 1.0 at peakAge (shifted by peakAgeOffset) →
 * declining past peak. Development speed stretches/compresses the rise phase.
 */
/** Hard floor on the maturity curve — decline never erases more than 60% of PA. */
export const MATURITY_MIN_FACTOR = 0.4;

export function maturityFactor(args: {
  age: number;
  group: AttributeGroup;
  developmentSpeed: number;
  peakAgeOffset: number;
}): number {
  const { age, group, developmentSpeed, peakAgeOffset } = args;
  const curve = ATTRIBUTE_PEAK[group];
  const effectivePeak = curve.peakAge + peakAgeOffset;
  const debutAge = 15;

  if (age <= debutAge) return curve.earlyFraction;

  if (age <= effectivePeak) {
    // Smooth rise from earlyFraction → 1.0
    const effectiveRise = curve.riseYears / developmentSpeed;
    const progress = Math.min(1, (age - debutAge) / effectiveRise);
    // Ease-out curve: sqrt gives fast early growth, slower near peak
    const eased = Math.sqrt(progress);
    return curve.earlyFraction + (1 - curve.earlyFraction) * eased;
  }

  // Decline phase — H1 convex shape: a gentle linear base in the first
  // veteran years, then a quadratic acceleration once the grace window ends.
  // The base rate alone governs early post-peak years; the squared term
  // produces the late-career cliff. Floor-bound at MATURITY_MIN_FACTOR.
  const y = Math.max(0, age - effectivePeak);
  const lateYears = Math.max(0, y - curve.declineAccelerationStartYears);
  const loss =
    curve.declinePerYear * y +
    curve.declineAccelerationPerYearSquared * lateYears * lateYears;
  return Math.max(MATURITY_MIN_FACTOR, 1 - loss);
}
