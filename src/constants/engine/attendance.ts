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
  // Lifted 0.2 → 0.25 after measurement: at equilibrium interest (~87) the
  // Tokyo base demand sat ~0.86, so even senshuraku with race+card bonuses
  // peaked ~0.96-0.99 and sellouts nearly vanished (1-5% of days vs the
  // "common but not guaranteed" target). +0.05 lifts strong-day peaks past
  // capacity in healthy markets while weekday texture and venue softness
  // are preserved — weak-era collapse behavior is unchanged because the
  // interest-driven terms dominate at low interest.
  baseIntercept: 0.25,
  // Raised 0.0058 → 0.0062 after v5 measurement: peak-venue sellouts sat at
  // 7% of days — occasional rather than the plan's "common but not
  // guaranteed". This lever is proportional to interest, so it lifts
  // boom-era peak demand past capacity on strong days while preserving the
  // collapse spread at low interest (unlike a flat intercept lift).
  interestCoeff: 0.0062,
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
  /** Latent-demand cap (fraction of capacity) — overflow demand is demand
   *  beyond a full house, retained for the demandPct diagnostic. */
  demandCapFraction: 2,
  /** First day the close-race bonus can apply (final-five-day run-in). */
  raceBonusStartDay: 10,
  /** Win gap within which a rikishi counts as a yūshō contender. */
  raceContenderWinGap: 1,
  /** Contenders required for the close-race bonus. */
  raceCloseMinContenders: 2,
  /** Shape-damping pivot: scale = pivot − baseDemand, so soft-day damping
   *  strengthens as latent demand climbs past capacity. */
  shapeDampingPivot: 1.15,
  shapeDampingFloor: 0.35,
  /** Interest below this level adds no-shows on top of the base rate. */
  weakMarketInterestThreshold: 50,
  weakMarketNoShowScale: 0.02,
} as const;

/** Interest-drift coefficients — calibration hypotheses. */
export const ATTENDANCE_INTEREST_MODEL = {
  // Intercept raised to compensate for removing the circular sell-through
  // term: realized sales are DOWNSTREAM of interest, so feeding them back
  // into the interest target was a positive-feedback ratchet (measured:
  // interest 90 → 97.8 in 3 years, saturating demand at every venue).
  // Interest in the sport responds to the product — stars, drama, market
  // power, scandal — not to how many tickets the interest itself sold.
  // Rebalanced after measurement: with diminishing returns the typical
  // healthy elite field scores ~40-45 star power, and coeff 0.45 gave too
  // little leverage — equilibrium fell to ~80, sellouts vanished (0-1% of
  // days). Star power is the historically dominant boom driver (Waka-Taka,
  // Hakuho, Onosato eras), so it carries the strongest coefficient:
  //   typical healthy field (star ~42): equilibrium ≈ 85-86
  //   exceptional superstardom (star ~55+): mid-90s rare boom
  //   weak/scandal era (star ~25): low 70s collapse
  intercept: 42,
  starCoeff: 0.65,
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

/**
 * Elite star-power model — yokozuna/ozeki drawing weight. Ceilings are per
 * rikishi, scaled by marketability, plus a small media-heat share.
 */
export const ATTENDANCE_STAR_POWER_MODEL = {
  yokozunaCeiling: 30,
  ozekiCeiling: 20,
  /** Media-heat bonus cap per rikishi. */
  heatBonusCap: 5,
  /** Heat points needed per bonus point. */
  heatPerPoint: 20,
  /** Marketability assumed when a rikishi carries no rating. */
  defaultMarketability: 50,
  /**
   * Diminishing-returns factor across the elite field, applied to sorted
   * contributions (1st ×1, 2nd ×factor, 3rd ×factor²…). Star power is not
   * additive — one dominant yokozuna drives a boom, but a fifth ozeki adds
   * little extra draw. Without this every mature world saturates the cap
   * and public interest pins at maximum (measured: star=100 in all seeds).
   */
  diminishingFactor: 0.5,
  maxPower: 100,
} as const;

/** Broad league market-power model — sekitori marketability blended with heya prestige. */
export const ATTENDANCE_MARKET_POWER_MODEL = {
  defaultMarketability: 50,
  /** Mean assumed when no sekitori exist (degenerate world guard). */
  fallbackMarketabilityMean: 40,
  defaultPrestige: 50,
  fallbackPrestigeMean: 50,
  marketabilityWeight: 0.7,
  prestigeWeight: 0.3,
  maxPower: 100,
} as const;

/**
 * Tournament-quality signal model — drama drives interest drift: kinboshi
 * upsets, close yūshō races, and mean bout excitement.
 */
export const ATTENDANCE_QUALITY_MODEL = {
  base: 30,
  perKinboshi: 5,
  closeFinishBonus: 15,
  excitementWeight: 0.25,
  /** Mean excitement assumed when no bouts carry scores. */
  fallbackMeanExcitement: 40,
  maxQuality: 100,
} as const;

/**
 * Venue-bias damping in strong markets: a true boom sells tickets
 * nationwide, so regional penalties shrink as interest climbs past the pivot.
 */
export const ATTENDANCE_VENUE_DAMPING = {
  interestPivot: 60,
  interestScale: 80,
  floor: 0.4,
} as const;

/** Midweek days whose no-show rate rises in weak/moderate markets. */
export const ATTENDANCE_WEEKDAY_SOFT_DAYS: readonly number[] = [2, 3, 4, 5, 9, 10, 11, 12];

/** Basho window of trailing gate revenue tracked for redistribution. */
export const TRAILING_GATE_WINDOW_BASHO = 6;

/** Coupling strength of the gate ratio onto the rank subsidy (half-strength). */
export const GATE_SUBSIDY_COUPLING = 0.5;

/** Day-streak total at which a milestone upgrades to headline importance. */
export const ATTENDANCE_MILESTONE_HEADLINE_DAYS = 300;

/** Fallen-streak length at which a streak ending upgrades to headline importance. */
export const ATTENDANCE_STREAK_END_HEADLINE_DAYS = 100;

/** Milestone day-streaks worth narrative attention. */
export const ATTENDANCE_MILESTONE_DAYS: readonly number[] = [
  15, 30, 60, 90, 150, 265, 300, 333, 500, 666,
];

/** Milestone consecutive-sellout-basho counts worth narrative attention. */
export const ATTENDANCE_MILESTONE_BASHO: readonly number[] = [6, 12, 17, 24, 30];

/** Streak length at which a streak ENDING becomes newsworthy. */
export const ATTENDANCE_STREAK_END_MIN_DAYS = 30;
