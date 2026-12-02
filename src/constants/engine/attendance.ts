/**
 * src/constants/engine/attendance.ts
 * ==================================
 * Tournament attendance model constants.
 *
 * Calibration provenance — these are MODEL constants, not claims of exact
 * official figures:
 *
 * - Kokugikan spectator capacity 11,098 is the official figure; the 10,816
 *   ticketed capacity reflects the reported 2018 sellout line — not every
 *   physical seat is sold.
 * - Osaka's 7,500 is a rounded sumo-configuration value: the building is
 *   officially ~8,000 but sumo-specific accounts put the configured house
 *   around 7,400–7,500.
 * - Nagoya's 8,100 reflects the IG Arena 2026 configuration (~7,800 sumo
 *   seats in 2025 plus ~300 additional seats opened for 2026).
 * - Fukuoka's 6,976 is the published sumo configuration.
 * - Blended ticket yields are calibrated to aggregate JSA admission income
 *   (~¥6.257B in FY2019, ~¥5.91B in FY2023 — roughly ¥7,800/attendee
 *   blended). They are NOT claims that every seat costs that amount.
 * - The 80% full-house threshold is the game's explicit current-era rule:
 *   recent reporting describes man'in onrei as a visual operations decision
 *   at roughly 80% occupancy, with no exact public standard.
 */

import type { BashoName } from "@/engine/types/basho";

export interface VenueAttendanceProfile {
  /** Physical spectator capacity in sumo configuration. */
  spectatorCapacity: number;
  /** Sellable ticket inventory — at/below spectator capacity. */
  ticketedCapacity: number;
  /**
   * Venue demand bias in latent-demand fraction (negative = softer).
   * Kyushu is structurally hardest: it lacks the Tokyo-style chaya /
   * ticket-agency distribution base. This bias shrinks in strong booms
   * (applied damped in the service) rather than being a flat malus.
   */
  venueBias: number;
  /** Blended realized ticket yield before the 2027 pricing revision (yen). */
  yieldPre2027: number;
  /** Blended realized ticket yield after the 2027 pricing revision (yen). */
  yieldPost2027: number;
}

export const VENUE_ATTENDANCE_PROFILES: Record<BashoName, VenueAttendanceProfile> = {
  hatsu: {
    spectatorCapacity: 11_098,
    ticketedCapacity: 10_816,
    venueBias: 0,
    yieldPre2027: 8_500,
    yieldPost2027: 9_800,
  },
  haru: {
    spectatorCapacity: 7_500,
    ticketedCapacity: 7_500,
    venueBias: -0.03,
    yieldPre2027: 7_500,
    yieldPost2027: 8_600,
  },
  natsu: {
    spectatorCapacity: 11_098,
    ticketedCapacity: 10_816,
    venueBias: 0,
    yieldPre2027: 8_500,
    yieldPost2027: 9_800,
  },
  nagoya: {
    spectatorCapacity: 8_100,
    ticketedCapacity: 8_100,
    venueBias: -0.02,
    yieldPre2027: 7_000,
    yieldPost2027: 7_000,
  },
  aki: {
    spectatorCapacity: 11_098,
    ticketedCapacity: 10_816,
    venueBias: 0,
    yieldPre2027: 8_500,
    yieldPost2027: 9_800,
  },
  kyushu: {
    spectatorCapacity: 6_976,
    ticketedCapacity: 6_976,
    venueBias: -0.08,
    yieldPre2027: 5_500,
    yieldPost2027: 5_500,
  },
};

/** Year of the JSA ticket-pricing revision the era system keys on. */
export const ATTENDANCE_PRICE_REVISION_YEAR = 2027;

/**
 * Current-era man'in onrei rule: occupancy at/above this percentage of
 * spectator capacity earns the full-house banner. Explicit simulation rule,
 * not an official standard.
 */
export const FULL_HOUSE_THRESHOLD_PCT = 80;

/** The all-time real-world full-house record (Waka-Taka boom, 1989–1997). */
export const FULL_HOUSE_RECORD_DAYS = 666;

// ── Opening 2026 scenario canon ─────────────────────────────────────────────
// Real-world initial conditions for a 2026 new game — documented scenario
// canon, never backfilled into fabricated BashoResult rows.

/** Modern commercial boom interest level at game start. */
export const OPENING_PUBLIC_INTEREST = 90;
/** All 180 tournament days of 2024–2025 were sellouts. */
export const OPENING_SELLOUT_STREAK_DAYS = 180;
/** Modern full-house streak entering Hatsu 2026 (began Hatsu 2023 day 6). */
export const OPENING_FULL_HOUSE_STREAK_DAYS = 265;
/** 12 consecutive 15/15 sellout tournaments across 2024–2025. */
export const OPENING_SELLOUT_BASHO_STREAK = 12;

/**
 * Reference annual gate income (yen) — anchored to FY2023's ~¥5.91B real
 * admission income. The gate redistribution ratio is measured against this.
 */
export const REFERENCE_ANNUAL_GATE_REVENUE = 5_910_000_000;

/**
 * Split of the legacy ¥120,000/week JSA stable grant:
 * - fixed operational support (below)
 * - gate-linked redistribution baseline (at neutral gate ratio 1.0)
 * Opening economy is exactly neutral: 70k + 50k = the old ¥120k.
 */
export const JSA_FIXED_OPERATIONAL_GRANT_WEEKLY = 70_000;
export const GATE_DISTRIBUTION_BASELINE_WEEKLY = 50_000;

/** Bounds on the gate-linked redistribution multiplier. */
export const GATE_DISTRIBUTION_MIN_MULT = 0.5;
export const GATE_DISTRIBUTION_MAX_MULT = 1.15;

/** Bounds on the damped rank-subsidy multiplier (half-strength coupling). */
export const GATE_SUBSIDY_MIN_MULT = 0.75;
export const GATE_SUBSIDY_MAX_MULT = 1.08;

/**
 * Fixed 15-day demand shape, in latent-demand fraction. Honbasho opens and
 * closes on Sunday: day 1 strong, midweek soft, nakabi weekend strong,
 * second week dipping, senshuraku strongest. Applied damped by market
 * strength — hot markets sell weekday tickets in advance.
 */
export const ATTENDANCE_DAY_SHAPE: readonly number[] = [
  0.05, // 1  Sunday — opening day
  -0.06, // 2  Monday
  -0.08, // 3  Tuesday
  -0.08, // 4  Wednesday
  -0.06, // 5  Thursday
  -0.02, // 6  Friday
  0.05, // 7  Saturday
  0.06, // 8  Sunday — nakabi
  -0.07, // 9  Monday
  -0.07, // 10 Tuesday
  -0.06, // 11 Wednesday
  -0.04, // 12 Thursday
  0.0, // 13 Friday
  0.05, // 14 Saturday
  0.08, // 15 Sunday — senshuraku
];

/** Demand coefficients — calibration hypotheses tuned by measure-attendance. */
export const ATTENDANCE_DEMAND_MODEL = {
  baseIntercept: 0.2,
  interestCoeff: 0.0058,
  starPowerCoeff: 0.0024,
  marketPowerCoeff: 0.0012,
  /** Scandal pressure conversion: mean heya scandalScore → demand fraction. */
  scandalCoeff: 0.002,
  /** Tournament noise amplitude (±fraction) at basho initialization. */
  tournamentNoiseAmplitude: 0.03,
  /** Daily noise amplitude (±fraction). */
  dailyNoiseAmplitude: 0.02,
  /** Close-race bonus in the final five days (fraction). */
  raceBonusClose: 0.05,
  raceBonusOpen: 0.015,
  /** Per-elite-bout card bonus, capped. */
  cardBonusPerEliteBout: 0.008,
  cardBonusCap: 0.03,
  /** Withdrawal severity → same-day sales penalty scale. */
  withdrawalSalesCoeff: 0.0015,
  /** Withdrawal severity → additional no-show scale (stronger than sales). */
  withdrawalNoShowCoeff: 0.004,
  /** Base show rate for sold tickets. */
  baseShowRate: 0.95,
  /** Weekday no-show addition in weak/moderate markets. */
  weekdayNoShowPenalty: 0.02,
  minShowRate: 0.8,
  maxShowRate: 0.99,
} as const;

/** Interest-drift coefficients — calibration hypotheses. */
export const ATTENDANCE_INTEREST_MODEL = {
  // Intercept raised to compensate for removing the circular sell-through
  // term: realized sales are DOWNSTREAM of interest, so feeding them back
  // into the interest target was a positive-feedback ratchet (measured:
  // interest 90 → 97.8 in 3 years, saturating demand at every venue).
  // Interest in the sport responds to the product — stars, drama, market
  // power, scandal — not to how many tickets the interest itself sold.
  intercept: 37,
  starCoeff: 0.45,
  qualityCoeff: 0.25,
  marketCoeff: 0.1,
  scandalCoeff: 0.15,
  /** Partial-adjustment rate toward the target (per basho). */
  adjustmentRate: 0.3,
  /** Seeded drift amplitude (±points). */
  driftAmplitude: 1.5,
  min: 10,
  max: 98,
} as const;

/** Milestone day-streaks worth narrative attention. */
export const ATTENDANCE_MILESTONE_DAYS: readonly number[] = [
  15, 30, 60, 90, 150, 265, 300, 333, 500, 666,
];

/** Milestone consecutive-sellout-basho counts worth narrative attention. */
export const ATTENDANCE_MILESTONE_BASHO: readonly number[] = [6, 12, 17, 24, 30];

/** Streak length at which a streak ENDING becomes newsworthy. */
export const ATTENDANCE_STREAK_END_MIN_DAYS = 30;
