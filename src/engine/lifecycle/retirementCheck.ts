/**
 * Retirement evaluation logic (extracted from the legacy lifecycle.ts flat file).
 * Implements retirement based on Age, Injury, and Rank performance.
 */

import { rngFromSeed } from "@/engine/core/rng";
import type { Rikishi } from "@/engine/types/rikishi";
import {
  RETIREMENT_MIN_AGE,
  RETIREMENT_MANDATORY_AGE,
  RETIREMENT_YOKOZUNA_MANDATORY_AGE,
  RETIREMENT_NATURAL_AGE_START,
  RETIREMENT_STAGNANT_AGE,
  RETIREMENT_WEAK_AGE,
  RETIREMENT_CRITICAL_WEAK_AGE,
  RETIREMENT_INJURY_WEEKS_THRESHOLD,
  RETIREMENT_COUNCIL_WARNINGS_FORCED,
  RETIREMENT_CONSECUTIVE_MAKE_KOSHI_WEAK,
  RETIREMENT_CONSECUTIVE_KYUJO_TOO_LONG,
  RETIREMENT_PRESSURE_BASE,
  RETIREMENT_PRESSURE_PER_WARNING,
  RETIREMENT_PRESSURE_MAX,
  RETIREMENT_NATURAL_RATE_PER_YEAR,
  RETIREMENT_PROB_STAGNANT,
  RETIREMENT_PROB_WEAK,
  RETIREMENT_PROB_CRITICAL,
  RETIREMENT_STAT_WEAK_POWER,
  RETIREMENT_STAT_CRITICAL_POWER,
  RETIREMENT_STAT_DIMINISHING_POWER,
  RETIREMENT_DEFAULT_POWER,
  RETIREMENT_STALL_MIN_AGE,
  RETIREMENT_STALL_DEEP_AGE,
  RETIREMENT_STALL_PROB,
  RETIREMENT_STALL_WINDOW_BASHO,
  RETIREMENT_CEILING_MIN_AGE,
  RETIREMENT_CEILING_PROB,
  RETIREMENT_FALLEN_MIN_AGE,
  RETIREMENT_FALLEN_PROB,
} from "@/constants/engine/career";
import { countsAsForeign } from "@/engine/utils/citizenshipUtils";
import { FOREIGN_STALL_DIVISIONS, FOREIGN_STALL_BASHO } from "@/constants/engine/recruitment";
import {
  DROPOUT_MIN_AGE,
  DROPOUT_MAX_AGE,
  DROPOUT_PROB,
  DROPOUT_DIVISIONS,
  DROPOUT_GOOD_ABILITY,
  DROPOUT_ELITE_ABILITY,
  DROPOUT_GOOD_FACTOR,
  DROPOUT_ELITE_FACTOR,
} from "@/constants/engine/illness";

/**
 * Evaluates whether a rikishi should retire based on age, injuries, rank pressure, and performance.
 * Implements mandatory retirement at age 45 and Yokozuna-specific retirement rules.
 *
 * @param {Rikishi} rikishi - The rikishi to evaluate.
 * @param {number} currentYear - The current simulation year.
 * @param {string} seed - Seed for deterministic random generation.
 * @param {string | number} evaluationSalt - Evaluation-cadence identity (callers
 *   pass `world.dayIndexGlobal`). Required: the seed historically keyed on
 *   year alone, so every evaluation within a calendar year drew the identical
 *   rng stream — the weekly cadence was illusory and each rikishi got one
 *   effective Bernoulli draw per year, a fixed annual lottery rather than a
 *   hazard process (measured: ~4%/yr turnover vs real-world ~15%). Salting
 *   by evaluation moment makes each draw independent so hazard accumulates
 *   with exposure; same inputs still produce the identical verdict within a
 *   single evaluation moment (determinism).
 * @returns {string | null} A string describing the retirement reason, or null if the rikishi continues their career.
 */
export function checkRetirement(
  rikishi: Rikishi,
  currentYear: number,
  seed: string,
  evaluationSalt: string | number
): string | null {
  const rng = rngFromSeed(
    seed,
    "lifecycle",
    `retirement::${rikishi.id}::${currentYear}::${evaluationSalt}`
  );
  const age = currentYear - rikishi.birthYear;

  // Youth dropout — must run before the under-28 block: real sumo loses a
  // large share of un-salaried recruits inside their first few years, and
  // the blanket MIN_AGE gate was suppressing that churn entirely.
  const dropoutReason = checkYouthDropout(rikishi, age, currentYear, rng);
  if (dropoutReason) return dropoutReason;

  // Lower-division stall attrition — runs ahead of the MIN_AGE gate: a
  // prospect who never rose and keeps losing is not a live career, so the
  // under-28 protection only applies once he shows he's going somewhere.
  const stallReason = checkLowerDivisionStall(rikishi, age, rng);
  if (stallReason) return stallReason;

  // Mid-tier ceiling attrition — a career makushita man past ~30 with a
  // proven ceiling and no salary walks (real sumo's unsalaried-veteran
  // exodus); the stall check above stops at never-rose prospects.
  const ceilingReason = checkCeilingStall(rikishi, age, rng);
  if (ceilingReason) return ceilingReason;

  // Fallen-from-salary attrition — an ex-sekitori demoted back to unsalaried
  // on a losing season faces the classic intai trigger (salary, tsukebito,
  // status all gone). Runs pre-MIN_AGE: the channel exists for 27–33.
  const fallenReason = checkFallenFromSalary(rikishi, age, rng);
  if (fallenReason) return fallenReason;

  // Defensive: block impossible young retirements
  if (age < RETIREMENT_MIN_AGE) {
    // Check injury retirement — the only plausible path for young rikishi
    const hasCareerEndingInjury =
      rikishi.injured &&
      rikishi.injuryStatus?.severity === "serious" &&
      (rikishi.injuryWeeksRemaining ?? 0) > RETIREMENT_INJURY_WEEKS_THRESHOLD;

    if (hasCareerEndingInjury) {
      return "Career-Ending Injury";
    }

    // Block all non-injury retirements for rikishi under 28
    return null;
  }

  // 1. Mandatory Retirement
  if (age >= RETIREMENT_MANDATORY_AGE) return "Mandatory Age Retirement";

  // 1.5. Yokozuna Mandatory Retirement (earlier due to intense pressure)
  // Real sumo: Yokozuna often retire earlier due to the pressure of maintaining their status
  if (rikishi.rank === "yokozuna" && age >= RETIREMENT_YOKOZUNA_MANDATORY_AGE)
    return "Yokozuna Mandatory Retirement";

  // 2. Injury Forced Retirement
  // Career-ending: serious injury (from weekly health phase) with >20 weeks remaining
  if (
    rikishi.injured &&
    rikishi.injuryStatus?.severity === "serious" &&
    (rikishi.injuryWeeksRemaining ?? 0) > RETIREMENT_INJURY_WEEKS_THRESHOLD
  ) {
    return "Career-Ending Injury";
  }

  // 3. Yokozuna Retirement Pressure (Council Recommendations)
  if (rikishi.rank === "yokozuna") {
    const warnings = rikishi.councilWarnings || 0;

    // 3.1 Council Warning Trigger (Binary)
    // 3 warnings = mandatory retirement
    if (warnings >= RETIREMENT_COUNCIL_WARNINGS_FORCED)
      return "Council Forced Retirement (Lack of Dignity)";

    // 3.2 Performance/Kyujo Pressure
    // Real sumo: Yokozuna who miss 3 consecutive basho or are consistently weak face pressure
    const isWeak =
      rikishi.consecutiveMakeKoshi &&
      rikishi.consecutiveMakeKoshi >= RETIREMENT_CONSECUTIVE_MAKE_KOSHI_WEAK;
    const isAbsentTooLong =
      (rikishi.consecutiveKyujo || 0) >= RETIREMENT_CONSECUTIVE_KYUJO_TOO_LONG;

    if (isWeak || isAbsentTooLong) {
      // Base chance increases by 30% per warning level
      const pressureChance = RETIREMENT_PRESSURE_BASE + warnings * RETIREMENT_PRESSURE_PER_WARNING;
      if (rng.bool(bashoProb(Math.min(RETIREMENT_PRESSURE_MAX, pressureChance)))) {
        return isAbsentTooLong
          ? "Yokozuna Chronic Injury Retirement"
          : "Yokozuna Performance Retirement";
      }
    }
  }

  // 3b. Foreign Stall-Attrition — a foreign-slot consumer who stalls below
  // makushita for a sustained stretch faces intai pressure a domestic
  // rikishi doesn't (the beya's single slot is a scarce resource; it does
  // not stay parked on a stalled foreign prospect).
  if (countsAsForeign(rikishi, currentYear) && FOREIGN_STALL_DIVISIONS.has(rikishi.division)) {
    const recent = (rikishi.careerHistory ?? []).slice(-FOREIGN_STALL_BASHO);
    if (
      recent.length >= FOREIGN_STALL_BASHO &&
      recent.every((h) => FOREIGN_STALL_DIVISIONS.has(h.division) && h.wins <= h.losses)
    ) {
      return "Foreign Prospect Stagnation";
    }
  }

  // 4. Natural Aging Curve (Probability increases with age)
  const baseRetireChance = Math.max(
    0,
    (age - RETIREMENT_NATURAL_AGE_START) * RETIREMENT_NATURAL_RATE_PER_YEAR
  );
  const roll = rng.next();

  if (roll < bashoProb(baseRetireChance)) {
    return "Age & Fatigue";
  }

  // 5. Performance Drop (Rank & Stat based)
  const isStagnant = rikishi.rank === "jonokuchi" && age > RETIREMENT_STAGNANT_AGE;
  const isWeak =
    (rikishi.stats?.power ?? RETIREMENT_DEFAULT_POWER) < RETIREMENT_STAT_WEAK_POWER &&
    age > RETIREMENT_WEAK_AGE;
  const isCriticallyWeak =
    (rikishi.stats?.power ?? RETIREMENT_DEFAULT_POWER) < RETIREMENT_STAT_CRITICAL_POWER &&
    age > RETIREMENT_CRITICAL_WEAK_AGE;

  if (isStagnant || isWeak || isCriticallyWeak) {
    let retireProb = RETIREMENT_PROB_STAGNANT;
    if (isWeak) retireProb = RETIREMENT_PROB_WEAK;
    if (isCriticallyWeak) retireProb = RETIREMENT_PROB_CRITICAL;

    if (rng.bool(bashoProb(retireProb))) {
      return (rikishi.stats?.power ?? RETIREMENT_DEFAULT_POWER) < RETIREMENT_STAT_DIMINISHING_POWER
        ? "Diminishing Physicality"
        : "Lack of Performance";
    }
  }

  return null;
}


/**
 * Convert an ANNUAL hazard to the per-evaluation probability for the canonical
 * basho-end evaluation cadence — exactly 6 evaluation moments per year,
 * uniform across interactive/AutoSim and player/NPC rosters (W5.1). All
 * retirement probability constants are calibrated as annual hazards, so
 * per-evaluation independent draws at this converted rate reproduce exactly
 * the same annual hazard for a rikishi exposed all year, and proportionally
 * less for partial exposure — correct hazard semantics. Hazards at or above
 * 1 clamp to certainty.
 *
 * The pre-W5.1 conversion divided by 52 on a weekly cadence that never
 * existed anywhere in the engine — structural reality was 6-12 evaluations
 * per year depending on mode and roster ownership — so realized annual
 * hazard ran at 12-23% of design, the root mechanic underneath D24's
 * half-rate league metabolism (docs/audit/d24-attrition-decomposition.md).
 */
export function bashoProb(annualHazard: number): number {
  if (annualHazard >= 1) return 1;
  if (annualHazard <= 0) return 0;
  return 1 - Math.pow(1 - annualHazard, 1 / 6);
}

/**
 * Mean of the combat-stat fields (0–100 scale) — the CA/PA composite used to
 * modulate dropout pressure. Excludes weight (a body attribute, not skill)
 * and experience (accrues with time, not talent).
 */
function meanCombatStats(stats: Rikishi["stats"] | undefined): number {
  if (!stats) return 0;
  const keys = [
    "power",
    "technique",
    "speed",
    "stamina",
    "mental",
    "adaptability",
    "balance",
    "aggression",
  ] as const;
  let sum = 0;
  for (const k of keys) sum += stats[k] ?? 0;
  return sum / keys.length;
}

/**
 * Youth dropout (W AA16) — a 16–20-year-old in the un-salaried divisions who
 * just posted a non-winning basho (or has fallen off the banzuke entirely)
 * may walk away from the sport. High-ability youth quit at a sharply reduced
 * rate: both the boy and the beya see the upside worth enduring for, so the
 * roll is scaled by the better of current vs potential ability (hidden PA
 * counts — the stablemaster knows what the boy can become even while the
 * kid is losing on the dohyo).
 */
function checkYouthDropout(
  rikishi: Rikishi,
  age: number,
  currentYear: number,
  rng: { bool(p: number): boolean }
): string | null {
  // Eligibility window: the 16–20 youth band, OR any struggling un-salaried
  // rikishi still inside his first two years of career regardless of age —
  // a 22-year-old sophomore recruit quits for the same reasons. Without the
  // debut-window clause the initial youth cohort drains once and the churn
  // channel dies (probe-attrition: 0 dropouts/yr after the first ~6 sim-years).
  const inAgeWindow = age >= DROPOUT_MIN_AGE && age <= DROPOUT_MAX_AGE;
  const debutAge =
    rikishi.debutYear !== undefined && rikishi.debutYear <= currentYear
      ? currentYear - rikishi.debutYear
      : undefined;
  const inDebutWindow = debutAge !== undefined && debutAge <= 2 && age <= DROPOUT_MAX_AGE + 4;
  if (!inAgeWindow && !inDebutWindow) return null;
  if (!DROPOUT_DIVISIONS.has(rikishi.division)) return null;

  const last = rikishi.careerHistory?.at(-1);
  const struggling = last ? last.wins <= last.losses : false;
  if (!struggling && !rikishi.isBanzukeGai) return null;

  const ability = Math.max(
    meanCombatStats(rikishi.stats),
    meanCombatStats(rikishi.potential?.stats)
  );
  const factor =
    ability >= DROPOUT_ELITE_ABILITY
      ? DROPOUT_ELITE_FACTOR
      : ability >= DROPOUT_GOOD_ABILITY
        ? DROPOUT_GOOD_FACTOR
        : 1;
  return rng.bool(bashoProb(DROPOUT_PROB * factor)) ? "Left the sport (youth attrition)" : null;
}

/** Stall set for 21–23 — bottom two un-salaried divisions only. */
const STALL_DIVISIONS = new Set(["jonokuchi", "jonidan"]);
/** Stall set for 24+ — a career sandanme is a washout too. */
const STALL_DIVISIONS_DEEP = new Set(["jonokuchi", "jonidan", "sandanme"]);

/**
 * Domestic prospect stall-attrition — the counterpart to the foreign-slot
 * stall rule above. A rikishi who has never risen past the un-salaried
 * tiers (lifetime peak, not current slump) and just finished a full season
 * of non-winning records down there is a washout: the beya cuts him or he
 * quits — real sumo's ~50%-within-5-years churn, which the blanket under-28
 * gate was suppressing (25-yr diagnostic: median career 19y, retire age 36).
 *
 * Gated on careerPeakDivision so a former makushita man on a slump season
 * is not mistaken for a stalled prospect, and requires a full recent window
 * so debutants without a season under them can't trigger.
 */
function checkLowerDivisionStall(
  rikishi: Rikishi,
  age: number,
  rng: { bool(p: number): boolean }
): string | null {
  if (age < RETIREMENT_STALL_MIN_AGE) return null;

  const stallDivisions = age >= RETIREMENT_STALL_DEEP_AGE ? STALL_DIVISIONS_DEEP : STALL_DIVISIONS;
  // Never-rose gate — legacy entries without the lifetime counter fall back
  // to current division (a jonidan regular reads as peak=jonidan, correct).
  const peakDivision = rikishi.careerPeakDivision ?? rikishi.division;
  if (!peakDivision || !stallDivisions.has(peakDivision)) return null;

  const recent = (rikishi.careerHistory ?? []).slice(-RETIREMENT_STALL_WINDOW_BASHO);
  if (recent.length < RETIREMENT_STALL_WINDOW_BASHO) return null;
  if (!recent.every((h) => stallDivisions.has(h.division))) return null;
  // Deep band (24+): a .500-or-worse aggregate season is itself the stall —
  // requiring every basho losing let alternating 3-4/4-3 hoverers dodge the
  // channel and ride to the natural curve. Young band keeps the strict
  // every-basho-losing test (a 22yo can still be developing).
  const stalledAllSeason =
    age >= RETIREMENT_STALL_DEEP_AGE
      ? recent.reduce((s, h) => s + h.wins, 0) <= recent.reduce((s, h) => s + h.losses, 0)
      : recent.every((h) => h.wins <= h.losses);
  if (!stalledAllSeason) return null;

  return rng.bool(bashoProb(RETIREMENT_STALL_PROB)) ? "Lower-Division Stagnation" : null;
}

/**
 * Fallen-from-salary attrition — a former sekitori (lifetime peak ≥ juryo)
 * currently back in the unsalaried divisions who just finished a losing
 * season faces real sumo's classic intai trigger: demotion from salary
 * means the tsukebito, the pay, and the status are all gone, and the climb
 * back through makushita is steep. Most fallers retire rather than grind —
 * the few who rebuild (Terunofuji) are the exception the min-age gate
 * protects (recovery runway through the mid-20s).
 */
function checkFallenFromSalary(
  rikishi: Rikishi,
  age: number,
  rng: { bool(p: number): boolean }
): string | null {
  if (age < RETIREMENT_FALLEN_MIN_AGE) return null;

  // Peak must be salaried: anything NOT in the unsalaried set means he once
  // held a juryo-or-better rank (division names are lifetime peaks here).
  const peakDivision = rikishi.careerPeakDivision ?? rikishi.division;
  if (!peakDivision || CEILING_DIVISIONS.has(peakDivision)) return null;
  if (!CEILING_DIVISIONS.has(rikishi.division)) return null;

  const recent = (rikishi.careerHistory ?? []).slice(-RETIREMENT_STALL_WINDOW_BASHO);
  if (recent.length < RETIREMENT_STALL_WINDOW_BASHO) return null;
  // Whole window spent unsalaried and losing on aggregate — a faller still
  // posting winning makushita records is genuinely climbing back.
  if (!recent.every((h) => CEILING_DIVISIONS.has(h.division))) return null;
  const losingSeason =
    recent.reduce((s, h) => s + h.wins, 0) <= recent.reduce((s, h) => s + h.losses, 0);
  if (!losingSeason) return null;

  return rng.bool(bashoProb(RETIREMENT_FALLEN_PROB)) ? "Demotion from salary" : null;
}

/** Ceiling set — anywhere a never-salaried veteran can be sitting. */
const CEILING_DIVISIONS = new Set(["jonokuchi", "jonidan", "sandanme", "makushita"]);

/**
 * Mid-tier ceiling attrition — the counterpart to the prospect stall rule.
 * A rikishi whose lifetime peak is makushita (rose past sandanme, never
 * earned a juryo salary) and who posts a full losing season past ~30 has a
 * proven ceiling and no pension to protect: real unsalaried veterans walk
 * en masse to start families rather than linger to 38 on the natural curve.
 *
 * Gated on careerPeakDivision === "makushita" exactly — a former juryo man
 * earned salary and rides the natural aging curve instead.
 */
function checkCeilingStall(
  rikishi: Rikishi,
  age: number,
  rng: { bool(p: number): boolean }
): string | null {
  if (age < RETIREMENT_CEILING_MIN_AGE) return null;

  const peakDivision = rikishi.careerPeakDivision ?? rikishi.division;
  if (peakDivision !== "makushita") return null;
  if (!CEILING_DIVISIONS.has(rikishi.division)) return null;

  const recent = (rikishi.careerHistory ?? []).slice(-RETIREMENT_STALL_WINDOW_BASHO);
  if (recent.length < RETIREMENT_STALL_WINDOW_BASHO) return null;
  // W5.2 semantics alignment: aggregate losing season, matching the stall
  // channel — the pre-fix every-basho-individually-losing gate was a
  // ~(0.5)^6 ≈ 1.6% exposure gauntlet that left the channel near-dead
  // (0.20%/yr measured vs the unsalaried-veteran churn texture it models).
  // The whole-window-unsalaried divisional condition stays per-basho; a
  // veteran still posting winning makushita records has not proven his ceiling.
  if (!recent.every((h) => CEILING_DIVISIONS.has(h.division))) return null;
  const losingSeason =
    recent.reduce((sum, h) => sum + h.wins, 0) <= recent.reduce((sum, h) => sum + h.losses, 0);
  if (!losingSeason) return null;

  return rng.bool(bashoProb(RETIREMENT_CEILING_PROB)) ? "Career Ceiling (unsalaried veteran)" : null;
}
