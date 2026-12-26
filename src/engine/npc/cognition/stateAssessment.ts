/**
 * stateAssessment.ts — canonical NPC state-evaluation derivations (L1, C2).
 *
 * The FinanceAssessment is the single financial truth every NPC decision
 * module consumes: derived exactly from calculateHeyaWeeklyFinances — never
 * a locally recomputed approximation. Plan-d4440296c7a233a4 §3 C2 binding.
 */

import type { WorldState } from "@/engine/types/world";
import { getHeya } from "@/engine/core/queries";
import {
  calculateHeyaWeeklyFinances,
  runwayMonthsToBand,
} from "@/engine/economy/FinanceCalculator";
import type { RunwayBand } from "@/engine/types/narrative";

export type { RunwayBand };
export type FinanceTrajectory = "improving" | "stable" | "declining";

/** Canonical unified financial truth for one heya at one point in time (C2). */
export interface FinanceAssessment {
  /** Exact own-stable ledger truth. */
  funds: number;
  /** calculateHeyaWeeklyFinances.totalBurn (theoretical, incl. discretionary recruitment). */
  weeklyBurn: number;
  /** calculateHeyaWeeklyFinances.revenue. */
  weeklyRevenue: number;
  /** weeklyBurn × WEEKS_PER_MONTH (4). */
  monthlyBurn: number;
  /** weeklyRevenue × 4. */
  monthlyRevenue: number;
  /** funds / monthlyBurn; negative when funds negative; 999 sentinel when monthlyBurn <= 0. */
  runwayMonths: number;
  /** Band mapping of runwayMonths — thresholds in MONTHS. */
  band: RunwayBand;
  /** monthlyRevenue − monthlyBurn — sign drives trajectory. */
  netMonthly: number;
  /** improving: netMonthly > +5% of monthlyBurn; declining: < −5%; else stable. */
  trajectory: FinanceTrajectory;
  /** Σ activeLoans monthlyPayment + facility maintenance monthly total. */
  episodicObligationsMonthly: number;
  /** The manager's own reserve policy (C4), echoed — never a constant. */
  reserveTargetMonths: number;
  /** max(0, funds − monthlyBurn × reserveTargetMonths − episodicObligationsMonthly). */
  discretionaryCapacityYen: number;
  /** Own-stable ledger quality — never banded for the own heya. */
  informationQuality: "exact";
}

/** Sentinel runway when monthly burn is zero/negative — effectively infinite. */
export const RUNWAY_ZERO_BURN_SENTINEL = 999;

const WEEKS_PER_MONTH = 4;

/**
 * Exact band thresholds in months — delegates to the single canonical
 * implementation in FinanceCalculator (secure ≥12, comfortable ≥6, tight ≥3,
 * critical ≥1, else desperate) so there is exactly one arithmetic source.
 */
/**
 * L1-interim uniform reserve policy input. The canonical source is the C4
 * PolicyProfile projection (L2) — until then no consumer may read
 * discretionaryCapacityYen for trait-differentiated behavior, and the only
 * consumer (execution floor) applies min(reserve, 2) = 2 uniformly. Documented
 * interim, deleted in L2.
 */
export const L1_INTERIM_RESERVE_TARGET_MONTHS = 3;

export interface FinanceDerivationInput {
  funds: number;
  weeklyBurn: number;
  weeklyRevenue: number;
  episodicObligationsMonthly: number;
  reserveTargetMonths: number;
}

/**
 * Pure derivation kernel — the arithmetic core of FinanceAssessment,
 * separated from world reads so edge behavior is exactly testable.
 */
export function deriveFinanceAssessment(input: FinanceDerivationInput): FinanceAssessment {
  const monthlyBurn = input.weeklyBurn * WEEKS_PER_MONTH;
  const monthlyRevenue = input.weeklyRevenue * WEEKS_PER_MONTH;
  const runwayMonths = monthlyBurn > 0 ? input.funds / monthlyBurn : RUNWAY_ZERO_BURN_SENTINEL;
  const netMonthly = monthlyRevenue - monthlyBurn;
  const trajectory: FinanceTrajectory =
    monthlyBurn > 0 && netMonthly > monthlyBurn * 0.05
      ? "improving"
      : monthlyBurn > 0 && netMonthly < -monthlyBurn * 0.05
        ? "declining"
        : "stable";
  const discretionaryCapacityYen = Math.max(
    0,
    input.funds - monthlyBurn * input.reserveTargetMonths - input.episodicObligationsMonthly
  );
  return {
    funds: input.funds,
    weeklyBurn: input.weeklyBurn,
    weeklyRevenue: input.weeklyRevenue,
    monthlyBurn,
    monthlyRevenue,
    runwayMonths,
    band: runwayMonthsToBand(runwayMonths),
    netMonthly,
    trajectory,
    episodicObligationsMonthly: input.episodicObligationsMonthly,
    reserveTargetMonths: input.reserveTargetMonths,
    discretionaryCapacityYen,
    informationQuality: "exact",
  };
}

/**
 * Build the canonical FinanceAssessment for a heya from world state.
 * Pure: identical inputs produce byte-identical output. Returns undefined
 * when the heya does not exist (caller decides the no-heya policy).
 */
export function buildFinanceAssessment(
  world: WorldState,
  heyaId: string,
  opts: { reserveTargetMonths: number }
): FinanceAssessment {
  const heya = getHeya(world, heyaId);
  if (!heya) {
    throw new Error(`buildFinanceAssessment: heya not found: ${heyaId}`);
  }
  const canonical = calculateHeyaWeeklyFinances(heya, world);
  const loanMonthly = (heya.activeLoans ?? []).reduce(
    (sum, loan) => sum + (loan.monthlyPayment ?? 0),
    0
  );
  const maintenanceMonthly =
    (canonical.outgoings.facilityUpkeep + canonical.outgoings.infrastructureUpkeep) *
    WEEKS_PER_MONTH;
  return deriveFinanceAssessment({
    funds: heya.funds,
    weeklyBurn: canonical.totalBurn,
    weeklyRevenue: canonical.revenue,
    episodicObligationsMonthly: loanMonthly + maintenanceMonthly,
    reserveTargetMonths: opts.reserveTargetMonths,
  });
}
