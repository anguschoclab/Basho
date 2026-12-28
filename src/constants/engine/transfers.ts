/**
 * Transfer market constants (C10 contract — L4B).
 *
 * Exact arithmetic per the binding contract and the 2026-12-27 design
 * signoff. Deviations are defects, not choices.
 */

/** Asking-price base unit — ¥2,000,000 scaled by rank/age/potential multipliers. */
export const TRANSFER_ASK_BASE_YEN = 2_000_000;

/** Rank multipliers for the asking-price formula. */
export const TRANSFER_RANK_MULT: Record<string, number> = {
  yokozuna: 40,
  ozeki: 25,
  sekiwake: 15,
  komusubi: 10,
  maegashira: 6,
  juryo: 4,
  makushita: 1.5,
};
/** Divisions below makushita use this multiplier. */
export const TRANSFER_RANK_MULT_LOWER = 1.0;

/** Age multiplier bands — exact edges per contract: <23 / 23–27 / 28–31 / ≥32. */
export const TRANSFER_AGE_MULT_YOUNG = 1.3;
export const TRANSFER_AGE_MULT_PRIME = 1.0;
export const TRANSFER_AGE_MULT_VETERAN = 0.7;
export const TRANSFER_AGE_MULT_ELDER = 0.4;

/** Seller-perceived potential band multipliers. */
export const TRANSFER_POTENTIAL_MULT = { high: 1.5, medium: 1.0, low: 0.6 } as const;

/** Listing lifetime in weeks — one interim + basho cycle. */
export const TRANSFER_LISTING_LIFETIME_WEEKS = 12;

/** Maximum interested heyas per listing — attention scarcity. */
export const TRANSFER_INTEREST_CAP = 4;

/** League-wide active-listing cap. */
export const TRANSFER_ACTIVE_LISTING_CAP = 12;

/** Per-heya calendar-year completion caps. */
export const TRANSFER_YEAR_CAP_OUTGOING = 2;
export const TRANSFER_YEAR_CAP_INCOMING = 2;

/** Minimum career basho before a rikishi is listable — first-year bar. */
export const TRANSFER_MIN_CAREER_BASHO = 6;

/** Buyer hard cap — offers may not exceed this fraction of discretionary capacity. */
export const TRANSFER_BUYER_CAPACITY_FRACTION = 0.8;

/** Negotiation hard floor — no agreement possible below this fraction of asking. */
export const TRANSFER_OFFER_FLOOR_FRACTION = 0.7;

/** Acceptance-ratio arithmetic (signoff amendment 2026-12-27). */
export const TRANSFER_ACCEPT_BASE = 0.9;
export const TRANSFER_ACCEPT_RELUCTANCE_WEIGHT = 0.2;
export const TRANSFER_ACCEPT_DISTRESS_DISCOUNT = 0.15;
export const TRANSFER_ACCEPT_CLAMP_LO = 0.6;
export const TRANSFER_ACCEPT_CLAMP_HI = 1.1;

/** Loyalty-band → seller-reluctance mapping (quarter-step ladder). */
export const TRANSFER_RELUCTANCE_BY_LOYALTY = {
  loyal: 1.0,
  wavering: 0.5,
  restless: 0.25,
  discontent: 0,
} as const;

/** Withdrawal cost — seller's cold feet. */
export const TRANSFER_WITHDRAW_RESTLESSNESS = 10;
/** Expiry cost — unfulfilled desire to leave. */
export const TRANSFER_EXPIRY_RESTLESSNESS = 5;
/** Consent-refusal incident cost. */
export const TRANSFER_CONSENT_REFUSAL_RESTLESSNESS = 15;
/** Satisfaction threshold at/above which listing requires consent. */
export const TRANSFER_CONSENT_SATISFACTION_THRESHOLD = 40;

/** Completion resets — fresh-start arithmetic. */
export const TRANSFER_COMPLETION_SATISFACTION = 50;
export const TRANSFER_COMPLETION_RESTLESSNESS_RELIEF = 30;

/** Buyer utility arithmetic — implementation-designed within the contract's component list. */
export const TRANSFER_NEED_BELOW_LO = 2.0;
export const TRANSFER_NEED_WITHIN_BAND = 1.0;
export const TRANSFER_NEED_AT_HI_PLUS_ONE = -1.0;
/** Structural anti-siphon: roster at targetHi+2 excludes interest entirely. */
export const TRANSFER_SIPHON_EXCLUSION_MARGIN = 2;
export const TRANSFER_DIVISION_VALUE: Record<string, number> = {
  makuuchi: 2.0,
  juryo: 1.5,
  makushita: 1.0,
  sandanme: 0.5,
  jonidan: 0.5,
  jonokuchi: 0.5,
};
export const TRANSFER_PRICE_PRESSURE_WEIGHT = 7.0;
export const TRANSFER_LOYALTY_FIT = { loyal: 0.25, wavering: 0, restless: -0.25, discontent: -0.5 } as const;
