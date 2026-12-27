/**
 * Presenter calculation constants.
 */

/** Rank score tier multiplier (see presenters/rikishi/transformers/career.ts) */
export const RANK_SCORE_TIER_MULTIPLIER = 1000;

/** Rank score position multiplier */
export const RANK_SCORE_POSITION_MULTIPLIER = 2;

/** Rank score west side bonus */
export const RANK_SCORE_WEST_BONUS = 0.5;

/**
 * Canonical momentum radar-spirit tier thresholds (inclusive, ordered) — the
 * legacy 85/65/45/25 bands mapped through the affine scale change (x-50)/10.
 * Consumed only by the spirit row of formatRadarData; the generic 0-100 stat
 * ladder is unchanged for genuine stat rows.
 */
export const MOMENTUM_RADAR_TIER5_MIN = 3.5;
export const MOMENTUM_RADAR_TIER4_MIN = 1.5;
export const MOMENTUM_RADAR_TIER3_MIN = -0.5;
export const MOMENTUM_RADAR_TIER2_MIN = -2.5;
