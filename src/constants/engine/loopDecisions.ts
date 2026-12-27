/**
 * loopDecisions.ts — tuning constants for player-facing loop decisions.
 */

/** Momentum delta applied to an at-risk rikishi rested before a basho (canonical [-5,+5] integrator). */
export const PRE_BASHO_REST_MOMENTUM_DELTA = -0.5;

/** Momentum delta applied when pushing the roster into a basho (canonical [-5,+5] integrator). */
export const PRE_BASHO_PUSH_MOMENTUM_DELTA = 0.8;
