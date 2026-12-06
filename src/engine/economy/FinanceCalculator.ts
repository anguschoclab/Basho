/**
 * FinanceCalculator.ts
 * ====================
 * Pure financial calculation for a single heya's weekly finances.
 *
 * Both economics.ts (weekly mutating tick) and phase01_economy.ts
 * (immutable pipeline phase) delegate to this shared implementation.
 * No side effects — returns computed values only.
 */

import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import { getRikishi } from "@/engine/core/queries";
import { calculateKoenkaiIncome, SPONSOR_TIER_INCOME } from "@/engine/economy/SponsorshipService";
import { getHeyaStaffBonuses } from "@/engine/economy/staff";
import { type FacilityId } from "@/engine/types/infrastructure";
import { FACILITY_REGISTRY } from "@/engine/economy/facilityRegistry";
import {
  RECRUITMENT_BUDGET_WEEKLY,
  FACILITY_UPKEEP,
  STAFF_UPKEEP_PER_MEMBER,
  JSA_PER_WRESTLER_SUBSIDY_MONTHLY,
  KOENKAI_INCOME_SPLIT,
  OYAKATA_SALARY_MONTHLY,
  DEBT_LIMIT,
  RUNWAY_INFINITE_SENTINEL,
  FIXED_OPERATING_OVERHEAD_BASE_WEEKLY,
  FIXED_OPERATING_OVERHEAD_PER_RIKISHI_WEEKLY,
} from "@/constants/engine/economic";
import { RUNWAY_THRESHOLDS, RUNWAY_BANDS } from "@/constants/engine/economy";
import { JSA_FIXED_OPERATIONAL_GRANT_WEEKLY } from "@/constants/engine/attendance";
import {
  computeGateRatio,
  gateDistributionMultiplier,
  gateSubsidyMultiplier,
  weeklyGateDistribution,
} from "@/engine/attendance/gateDistribution";
import type { RunwayBand } from "@/engine/types/narrative";
import { monthlyWageBill } from "@/engine/economy/staffPosts";

/**
 * Canonical runway banding (months of burn → RunwayBand).
 * Single implementation shared by the weekly/monthly tick phases and the
 * finance presenter — previously triplicated with hardcoded thresholds.
 */
export function runwayMonthsToBand(runwayMonths: number): RunwayBand {
  if (runwayMonths >= RUNWAY_THRESHOLDS.SECURE) return RUNWAY_BANDS.SECURE;
  if (runwayMonths >= RUNWAY_THRESHOLDS.COMFORTABLE) return RUNWAY_BANDS.COMFORTABLE;
  if (runwayMonths >= RUNWAY_THRESHOLDS.TIGHT) return RUNWAY_BANDS.TIGHT;
  if (runwayMonths >= RUNWAY_THRESHOLDS.CRITICAL) return RUNWAY_BANDS.CRITICAL;
  return RUNWAY_BANDS.DESPERATE;
}

export interface HeyaFinanceResult {
  /** Effective weekly income after survival floor. */
  revenue: number;
  /** Effective weekly expenses after solvency clamping. */
  expenses: number;
  /** Theoretical total burn (before solvency adjustment). */
  totalBurn: number;
  /** Runway in months at current burn rate (999 if no burn). */
  runwayMonths: number;
  /** New funds after applying net (heya.funds + net). */
  nextFunds: number;
  /** Itemized weekly income composition — sums to `revenue`. */
  income: {
    /** Kōenkai support (heya portion after sekitori split). */
    koenkai: number;
    /** JSA per-wrestler subsidy, rank-keyed. */
    jsaSubsidy: number;
    /** Sponsor tier income across the heya's kōenkai members. */
    sponsorTier: number;
    /** JSA fixed weekly operational grant. */
    jsaGrant: number;
    /** Gate-linked JSA redistribution — scales with trailing six-tournament
     *  centralized gate health. */
    gateDistribution: number;
    /** Oyakata salary paid to the heya by JSA. */
    oyakataSalary: number;
  };
  /** Itemized weekly expense composition — sums to `totalBurn` (pre-clamp). */
  outgoings: {
    /** Facility upkeep after administration discount. */
    facilityUpkeep: number;
    /** Staff upkeep after administration discount. */
    staffUpkeep: number;
    /** Fixed operating overhead (never clamped). */
    fixedOverhead: number;
    /** Discretionary recruitment budget (clamped away when insolvent). */
    recruitment: number;
    /** Named-facility (infrastructure) maintenance — buildings the heya
     *  chose to commission; always paid, never clamped. */
    infrastructureUpkeep: number;
  };
  /** Centralized gate-funding metadata so UI/tests never reverse-engineer
   *  the calculation. League-wide — identical for every heya. */
  funding?: {
    gateRatio: number;
    gateDistributionMultiplier: number;
    subsidyMultiplier: number;
  };
}

/**
 * Compute weekly income, expenses, and resulting funds for a heya.
 * Pure — never reads or writes world state beyond the provided heya.
 *
 * Algorithm:
 * 1. Calculate income from koenkai, JSA subsidies, sponsor tiers, and base grants
 * 2. Calculate expenses from facilities, staff, and recruitment
 * 3. Apply administration discount from staff bonuses
 * 4. Apply solvency clamping to prevent debt spirals
 * 5. Calculate net change and apply debt floor
 * 6. Compute runway in months
 *
 * @param {Heya} heya - The heya to calculate finances for.
 * @param {WorldState} world - The world state for sponsor and staff data.
 * @returns {HeyaFinanceResult} The calculated finance result.
 *
 * @example
 * ```ts
 * const result = calculateHeyaWeeklyFinances(heya, world);
 * console.log(`Revenue: ${result.revenue}, Expenses: ${result.expenses}`);
 * console.log(`Runway: ${result.runwayMonths} months`);
 * ```
 */
export function calculateHeyaWeeklyFinances(heya: Heya, world: WorldState): HeyaFinanceResult {
  // --- Income ---
  const monthlyKoenkai = calculateKoenkaiIncome(heya.koenkaiBand ?? "none");
  // Only count heya portion (70%) - sekitori portion (30%) is distributed separately
  const weeklyKoenkai = (monthlyKoenkai * KOENKAI_INCOME_SPLIT.heyaPortion) / 4;

  // JSA per-wrestler subsidy (primary stable income from JSA) — keyed by rank
  const uniqueRosterIds = [...new Set(heya.rikishiIds ?? [])];
  let monthlyJsaSubsidy = 0;
  for (const rId of uniqueRosterIds) {
    const r = getRikishi(world, rId);
    if (!r) continue;
    const subsidy =
      JSA_PER_WRESTLER_SUBSIDY_MONTHLY[r.rank as keyof typeof JSA_PER_WRESTLER_SUBSIDY_MONTHLY] ||
      0;
    monthlyJsaSubsidy += subsidy;
  }
  // Gate-linked damped subsidy: the league-wide trailing-gate multiplier
  // scales the rank-keyed subsidy at half strength.
  const subsidyMult = gateSubsidyMultiplier(world);
  const weeklyJsaSubsidy = (monthlyJsaSubsidy / 4) * subsidyMult;

  // Add sponsor tier income (from all sponsors in koenkai)
  let monthlySponsorTierIncome = 0;
  const koenkai = world.economy.sponsorPool?.koenkais?.get(heya.koenkaiId ?? "");
  if (koenkai) {
    for (const member of koenkai.members) {
      const sponsor = world.economy.sponsorPool?.sponsors.get(member.sponsorId);
      if (sponsor && sponsor.active) {
        monthlySponsorTierIncome += SPONSOR_TIER_INCOME[sponsor.tier] || 0;
      }
    }
  }
  const weeklySponsorTierIncome = monthlySponsorTierIncome / 4;

  // JSA operational grant split (centralized redistribution model):
  // a fixed operational share plus the gate-linked redistribution share,
  // which floats with trailing six-tournament gate health. At the neutral
  // ratio the two sum to the legacy ¥120,000/week baseline.
  const jsaBaseGrant = JSA_FIXED_OPERATIONAL_GRANT_WEEKLY;
  const gateDistribution = weeklyGateDistribution(world);

  // Oyakata salary as heya income (real-world JSA model)
  const weeklyOyakataSalary = OYAKATA_SALARY_MONTHLY / 4;

  // Safety nets removed: no maintenance subsidy, no koenkai survival floor
  const effectiveIncome =
    weeklyKoenkai +
    weeklyJsaSubsidy +
    weeklySponsorTierIncome +
    jsaBaseGrant +
    gateDistribution +
    weeklyOyakataSalary;

  // --- Expenses ---
  // NOTE: Sekitori salaries are now paid by JSA directly to rikishi (not heya expense)
  // NOTE: Oyakata salary is now paid by JSA directly (not heya expense)
  // NOTE: Non-sekitori allowance is replaced by basho teate (paid by JSA per tournament)

  const staffBonuses = getHeyaStaffBonuses(world, heya.id);

  const facilityUpkeepRaw = heya.facilities
    ? heya.facilities.training * FACILITY_UPKEEP.training +
      heya.facilities.recovery * FACILITY_UPKEEP.recovery +
      heya.facilities.nutrition * FACILITY_UPKEEP.nutrition
    : 0;

  // Staff cost is the ACTUAL negotiated wage bill, amortized weekly — the
  // old flat per-member upkeep both understated true cost (wages ran
  // 4-5x higher) and double-charged it, because tickMonthlyStaffContracts
  // also deducted wages straight from funds invisibly. Staff without a
  // wageYen are legacy pre-wage-system hires; they cost the legacy flat
  // monthly equivalent so their carry cost is unchanged.
  const unwagedStaffCount = (heya.staffIds ?? []).filter(
    (sid) => world.staff.get(sid)?.wageYen == null
  ).length;
  const staffUpkeepRaw =
    (monthlyWageBill(world, heya.id) + unwagedStaffCount * STAFF_UPKEEP_PER_MEMBER * 4) / 4;

  // Named-facility (infrastructure) maintenance — each commissioned building
  // bills its registry maintenanceCost monthly; weekly share charged here.
  let infrastructureUpkeepMonthly = 0;
  if (heya.infrastructure) {
    for (const [id, state] of Object.entries(heya.infrastructure)) {
      if (state?.status !== "active") continue;
      infrastructureUpkeepMonthly += FACILITY_REGISTRY[id as FacilityId]?.maintenanceCost ?? 0;
    }
  }
  const infrastructureUpkeep = infrastructureUpkeepMonthly / 4;

  // Apply administration discount (Administrator role)
  const facilityUpkeep = facilityUpkeepRaw * staffBonuses.administration;
  const staffUpkeep = staffUpkeepRaw * staffBonuses.administration;

  // Food is charged daily by phase01_daily_economy — do not double-count here.
  // Fixed operating overhead is an unavoidable heya expense (NOT subject to admin discount)
  // and is exempt from the solvency clamp — net can go negative for thin-income stables.
  // Scales with roster: BASE for the building/JSA-dues footprint + per-body share.
  const fixedOverhead =
    FIXED_OPERATING_OVERHEAD_BASE_WEEKLY +
    uniqueRosterIds.length * FIXED_OPERATING_OVERHEAD_PER_RIKISHI_WEEKLY;
  const baseBurn = facilityUpkeep + staffUpkeep + infrastructureUpkeep + fixedOverhead;
  const recruitmentCost = heya.funds <= DEBT_LIMIT ? 0 : RECRUITMENT_BUDGET_WEEKLY;
  const totalBurn = baseBurn + recruitmentCost;

  // Solvency clamping: only the DISCRETIONARY recruitment cost is clamped away when
  // income is insufficient. baseBurn (facilities + staff + fixed overhead) is always
  // paid in full, even when net goes negative — this is what allows weak stables to
  // sink toward LOAN_ISSUANCE_THRESHOLD / MERGER_THRESHOLD.
  let effectiveBurn = totalBurn;
  if (effectiveIncome < totalBurn) {
    // Income can't cover everything — skip discretionary recruitment, pay baseBurn only.
    effectiveBurn = baseBurn;
  }

  const net = effectiveIncome - effectiveBurn;
  let nextFunds = heya.funds + net;

  // Strict Debt Floor (Inlined to prevent import failures)
  // DEBT_LIMIT = -15,500,000 as per EconomicConstants.ts
  if (nextFunds < DEBT_LIMIT) {
    nextFunds = DEBT_LIMIT;
  }

  const monthlyBurn = totalBurn * 4;
  const runwayMonths = monthlyBurn > 0 ? heya.funds / monthlyBurn : RUNWAY_INFINITE_SENTINEL;

  return {
    revenue: effectiveIncome,
    expenses: effectiveBurn,
    totalBurn,
    runwayMonths,
    nextFunds,
    income: {
      koenkai: weeklyKoenkai,
      jsaSubsidy: weeklyJsaSubsidy,
      sponsorTier: weeklySponsorTierIncome,
      jsaGrant: jsaBaseGrant,
      gateDistribution,
      oyakataSalary: weeklyOyakataSalary,
    },
    outgoings: {
      facilityUpkeep,
      staffUpkeep,
      fixedOverhead,
      recruitment: recruitmentCost,
      infrastructureUpkeep,
    },
    funding: {
      gateRatio: computeGateRatio(world),
      gateDistributionMultiplier: gateDistributionMultiplier(world),
      subsidyMultiplier: subsidyMult,
    },
  };
}
