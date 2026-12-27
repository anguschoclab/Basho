/**
 * avatar.ts — constants for avatar derivation (engine-side visual logic).
 */

/**
 * Canonical momentum at or above which a rikishi's expression reads confident.
 * The legacy 0-100 scale threshold 65 maps through the affine scale change to
 * (65-50)/10 = +1.5.
 */
export const AVATAR_CONFIDENT_MOMENTUM_MIN = 1.5;
