/**
 * officials.ts — gyoji/yobidashi constants.
 *
 * W AB13 — the officials-scandal pipeline. League-wide target: roughly
 * one incident per 2-4 years, weighted toward low-integrity officials
 * below the top ranks (the real exposure pattern — the Christmas 2026
 * embezzlement dismissal was the second in consecutive years).
 */

/** Base period in years for the incident-rate denominator: per-gyoji
 *  weekly chance = 1 / (N x 52 x THIS) scaled by (100 - integrity)/65. */
export const GYOJI_SCANDAL_BASE_PERIOD_YEARS = 3;

/** Concealment window bounds (weeks) between incident and discovery. */
export const GYOJI_SCANDAL_CONCEAL_MIN_WEEKS = 2;
export const GYOJI_SCANDAL_CONCEAL_MAX_WEEKS = 8;
