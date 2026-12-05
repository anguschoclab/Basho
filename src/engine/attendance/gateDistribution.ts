/**
 * src/engine/attendance/gateDistribution.ts
 * =========================================
 * Dependency-light gate-money redistribution ratios.
 *
 * Kept separate from AttendanceService so FinanceCalculator does not import
 * the full attendance lifecycle module (circular-dependency hygiene). Pure
 * functions of `world.competition.attendanceState` — neutral when the state is absent,
 * so legacy-shaped test worlds degrade to the opening economy.
 *
 * Real-world grounding: JSA admission income is centralized and redistributed
 * through grants/subsidies — no heya receives venue-specific "home gate"
 * money, and this module mirrors that: one league-wide ratio for everyone.
 */

import type { WorldState } from "@/engine/types/world";
import {
  GATE_DISTRIBUTION_BASELINE_WEEKLY,
  GATE_DISTRIBUTION_MAX_MULT,
  GATE_DISTRIBUTION_MIN_MULT,
  GATE_SUBSIDY_COUPLING,
  GATE_SUBSIDY_MAX_MULT,
  GATE_SUBSIDY_MIN_MULT,
  REFERENCE_ANNUAL_GATE_REVENUE,
  TRAILING_GATE_WINDOW_BASHO,
} from "@/constants/engine/attendance";

function clamp(x: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, x));
}

const NEUTRAL_BASHO_GATE = REFERENCE_ANNUAL_GATE_REVENUE / TRAILING_GATE_WINDOW_BASHO;

/**
 * Annualized trailing gate revenue as a ratio of the reference annual gate
 * (FY2023's ~¥5.91B scale). Missing trailing entries pad with the neutral
 * baseline rather than collapsing the ratio; absent state is exactly 1.0.
 */
export function computeGateRatio(world: WorldState): number {
  const trailing = world.competition.attendanceState?.trailingGateRevenue ?? [];
  const padded = [...trailing];
  while (padded.length < TRAILING_GATE_WINDOW_BASHO) padded.push(NEUTRAL_BASHO_GATE);
  const annualized = padded.slice(-TRAILING_GATE_WINDOW_BASHO).reduce((sum, v) => sum + v, 0);
  return annualized / REFERENCE_ANNUAL_GATE_REVENUE;
}

/**
 * Weekly gate-linked redistribution amount (yen). Baseline ¥50,000 at the
 * neutral ratio, clamped to [0.5×, 1.15×] so collapse hurts and boom helps
 * modestly without breaking stable economics.
 */
export function weeklyGateDistribution(world: WorldState): number {
  const ratio = computeGateRatio(world);
  const mult = clamp(ratio, GATE_DISTRIBUTION_MIN_MULT, GATE_DISTRIBUTION_MAX_MULT);
  return Math.round(GATE_DISTRIBUTION_BASELINE_WEEKLY * mult);
}

/** Raw clamped distribution multiplier (for metadata exposure). */
export function gateDistributionMultiplier(world: WorldState): number {
  return clamp(computeGateRatio(world), GATE_DISTRIBUTION_MIN_MULT, GATE_DISTRIBUTION_MAX_MULT);
}

/**
 * Damped multiplier applied to the rank-keyed per-wrestler JSA subsidy —
 * half-strength coupling so the gate environment is economically visible
 * without making stable income volatile.
 */
export function gateSubsidyMultiplier(world: WorldState): number {
  const ratio = computeGateRatio(world);
  return clamp(
    1 + (ratio - 1) * GATE_SUBSIDY_COUPLING,
    GATE_SUBSIDY_MIN_MULT,
    GATE_SUBSIDY_MAX_MULT
  );
}
