/**
 * rescueObligations.ts
 * ====================
 * C12 obligation-modeled rescue — the pure modeling layer (plan
 * plan-d4440296c7a233a4 §3 C12). Every rescue cash injection creates its
 * modeled obligation; nothing is free. This module owns the exact terms
 * arithmetic and the crisis-menu logic; execution wiring lives in
 * execution.ts / dramaGenerator.ts.
 *
 * The invariant the lane enforces: Σ cashIn events without obligation == 0.
 */

import type { Heya } from "@/engine/types/heya";

// ── C12 exact constants ─────────────────────────────────────────────────────

/** Bridge loan principal ceiling/floor and buffer (C12.1). */
export const BRIDGE_LOAN_MAX_PRINCIPAL = 10_000_000;
export const BRIDGE_LOAN_MIN_PRINCIPAL = 2_000_000;
export const BRIDGE_LOAN_DEFICIT_BUFFER = 2_000_000;
export const BRIDGE_LOAN_MONTHS = 24;
/** 8% APR-equivalent as the simple-amortization total fraction the Loan
 *  machinery consumes (`createLoanObject` computes interest = principal × rate). */
export const BRIDGE_LOAN_INTEREST = 0.08;

/** Faction solidarity obligation schedule (C12.2). */
export const FACTION_CAPITAL_DEBT_TOTAL = 15;
export const FACTION_CAPITAL_AMORTIZE_PER_MONTH = 3;
export const FACTION_CAPITAL_AMORTIZE_MONTHS = 5;
export const FACTION_FAVOR_EXPIRY_WEEKS = 104; // 2 years

/** Emergency supporter drive costs (C12.3). */
export const SPONSOR_DRIVE_EROSION_RATE = 0.1;
export const SPONSOR_DRIVE_FATIGUE_MONTHS = 6;

/** Predatory emergency loan terms (C12.4). */
export const PREDATORY_LOAN_INTEREST = 0.3;
export const PREDATORY_LOAN_MONTHS = 12;

/** Merger-solicitation predicate bar (C12.6): obligations strictly greater
 *  than this many months of burn. */
export const MERGER_OBLIGATION_MONTHS_BAR = 24;

// ── Terms modeling ──────────────────────────────────────────────────────────

export interface RescueLoanTerms {
  principal: number;
  months: number;
  interestRate: number;
  creditorType: "jsa" | "private";
  /** false when the mutual-exclusion rule bars issuance (C12.1: no stacking
   *  onto an existing canonical loan — one rescue per crisis window). */
  eligible: boolean;
}

/**
 * C12.1 — association bridge loan terms. Principal covers the deficit plus
 * a small operating buffer, floored at ¥2M and capped at ¥10M. The JSA is
 * the creditor; failure-to-pay feeds governance review downstream.
 */
export function modelAssociationBridgeLoan(funds: number, heya?: Heya): RescueLoanTerms {
  const principal = Math.min(
    BRIDGE_LOAN_MAX_PRINCIPAL,
    Math.max(BRIDGE_LOAN_MIN_PRINCIPAL, -funds + BRIDGE_LOAN_DEFICIT_BUFFER)
  );
  const eligible = !(heya?.activeLoans && heya.activeLoans.length > 0);
  return {
    principal,
    months: BRIDGE_LOAN_MONTHS,
    interestRate: BRIDGE_LOAN_INTEREST,
    creditorType: "jsa",
    eligible,
  };
}

/** C12.4 — predatory emergency loan terms (the loan-shark path). */
export function modelPredatoryLoanTerms(principal: number): RescueLoanTerms {
  return {
    principal,
    months: PREDATORY_LOAN_MONTHS,
    interestRate: PREDATORY_LOAN_INTEREST,
    creditorType: "private",
    eligible: true,
  };
}

export interface FactionObligation {
  /** negative — the debt applied to political capital. */
  capitalDebt: number;
  amortizePerMonth: number;
  monthsRemaining: number;
  favorOwed: boolean;
  favorExpiresWeek: number;
}

/**
 * C12.2 — faction solidarity obligation: the ichimon's cash is never a gift.
 * −15 political capital amortized −3/month for 5 months (negative capital is
 * legal and blocks favor usage until repaid), plus a tagged favor the
 * ichimon may call within 2 years.
 */
export function modelFactionObligation(currentWeek: number): FactionObligation {
  return {
    capitalDebt: -FACTION_CAPITAL_DEBT_TOTAL,
    amortizePerMonth: -FACTION_CAPITAL_AMORTIZE_PER_MONTH,
    monthsRemaining: FACTION_CAPITAL_AMORTIZE_MONTHS,
    favorOwed: true,
    favorExpiresWeek: currentWeek + FACTION_FAVOR_EXPIRY_WEEKS,
  };
}

export interface SponsorDriveErosion {
  membersLost: number;
  fatigueMonths: number;
}

/**
 * C12.3 — emergency supporter drive erosion: the koenkai's patience is a
 * real cost. −10% member count rounded down, minimum −1 (when any members
 * exist), plus a 6-month donor-fatigue cooldown halving sponsor recruitment
 * utility.
 */
export function modelSponsorDriveErosion(memberCount: number): SponsorDriveErosion {
  if (memberCount <= 0) return { membersLost: 0, fatigueMonths: SPONSOR_DRIVE_FATIGUE_MONTHS };
  const membersLost = Math.max(1, Math.floor(memberCount * SPONSOR_DRIVE_EROSION_RATE));
  return { membersLost, fatigueMonths: SPONSOR_DRIVE_FATIGUE_MONTHS };
}

// ── Crisis menu logic (C12.5/C12.6) ─────────────────────────────────────────

export interface RescueMenuInput {
  crisisKind: string;
  archetype: string;
  runwayBand: string;
  governanceStatus: string;
}

/**
 * The monetary rescue paths an insolvency crisis can offer. Association and
 * private credit always exist institutionally; the faction/drive paths are
 * listed here and eligibility-filtered at execution time (a heya without an
 * ichimon or koenkai cannot use them).
 */
const INSOLVENCY_MONETARY_PATHS = [
  "bridge_loan",
  "faction_solidarity",
  "supporter_drive",
  "emergency_loan",
] as const;

/**
 * C12.5 — the crisis-response menu. seek_pardon is a governance-relief
 * response: it appears only when the crisis's primary driver is governance,
 * NEVER for financial_insolvency. Insolvency crises always offer at least
 * one monetary path.
 */
export function rescueMenuForCrisis(input: RescueMenuInput): string[] {
  if (input.crisisKind === "financial_insolvency") {
    return [...INSOLVENCY_MONETARY_PATHS];
  }
  const menu: string[] = [];
  if (input.crisisKind.startsWith("governance") || input.crisisKind.startsWith("scandal")) {
    menu.push("seek_pardon");
  }
  return menu;
}

export interface MergerSolicitationInput {
  runwayBand: string;
  monthlyBurn: number;
  totalObligations: number;
  anyRescueAffordable: boolean;
}

/**
 * C12.6 — merger-solicitation appears exactly when the stable is past the
 * point where credit can save it: desperate runway AND total obligations
 * strictly exceeding 24 months of burn AND no affordable rescue path.
 */
export function shouldOfferMergerSolicitation(input: MergerSolicitationInput): boolean {
  return (
    input.runwayBand === "desperate" &&
    input.totalObligations > input.monthlyBurn * MERGER_OBLIGATION_MONTHS_BAR &&
    !input.anyRescueAffordable
  );
}
