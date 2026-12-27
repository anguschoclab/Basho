/**
 * Extended recruitment system constants.
 */

/**
 * Total active rikishi threshold — safety-net floor for emergency full-dump
 * in TalentPoolMaintenance. Under the gap controller, replacement runs every
 * weekly tick above this floor, so this only triggers if the controller itself
 * fails to hold the population. Must stay comfortably below the ~585 NPC
 * equilibrium (Σ per-heya rosterTargets) to avoid fighting the controller.
 */
export const TOTAL_ACTIVE_THRESHOLD = 450;

/**
 * Unsigned-candidate withdrawal — age thresholds (world.year - birthYear).
 * Real recruits apply out of high school (~15-18) or not at all; without a
 * withdrawal channel the visible pool accumulates ~10x the annual signing
 * flow and the talent-sort lands on aged residue, pushing debut age to
 * ~20 and debut physiques to adult size (25-yr diagnostic).
 */
export const CANDIDATE_WITHDRAW_SOFT_AGE = 19;
export const CANDIDATE_WITHDRAW_MID_AGE = 21;

/** Weekly withdrawal probabilities per age band — roughly 15%/yr at 19-20,
 *  37%/yr at 21-22, 79%/yr past 22 (the eligibility tail ahead of
 *  NEW_APPRENTICE_MAX_AGE=23). Applies to "available" candidates only —
 *  in_talks candidates are being actively recruited. */
export const CANDIDATE_WITHDRAW_P_SOFT = 0.003;
export const CANDIDATE_WITHDRAW_P_MID = 0.009;
export const CANDIDATE_WITHDRAW_P_HARD = 0.03;

/**
 * Passive weekly discovery inflow per pool (hidden → visible). L4A repair:
 * the pre-L4A baseline rng.int(20,30) drained each pool's entire hidden
 * reserve in 13-19 weeks — visibility saturated within one basho of
 * worldgen, which made scout missions structurally worthless for every
 * actor (player included) and rendered the C9 coverage-band utility model
 * dead-on-arrival. The trickle below models ambient amateur-circuit
 * publicity: names surface on their own, but slowly enough that missions
 * are the dominant reveal channel and coverage bands stay meaningful.
 * Demographic protection is unchanged — the gap-driven perPoolFloor bump
 * and the catastrophic emergency full-dump both remain in force.
 */
export const PASSIVE_DISCOVERY_MIN = 1;
export const PASSIVE_DISCOVERY_MAX = 3;

/** Interim duration in days */
export const INTERIM_DURATION_DAYS = 42;

/** Recruitment window closes after weeks */
export const RECRUITMENT_WINDOW_CLOSES_WEEKS = 2;

/** Primary recruitment window week */
export const PRIMARY_RECRUITMENT_WINDOW_WEEK = 3;

/** Secondary recruitment window week */
export const SECONDARY_RECRUITMENT_WINDOW_WEEK = 0;

/** Scouting bias maximum value */
export const SCOUTING_BIAS_MAX = 20;

/** Scouting bias decay factor at 20 observations */
export const SCOUTING_BIAS_DECAY_OBSERVATIONS = 20;

/** Scouting bias decay factor at 100 observations */
export const SCOUTING_BIAS_DECAY_MAX_OBSERVATIONS = 100;

/** Passive scouting base multiplier */
export const PASSIVE_SCOUTING_MULTIPLIER = 2;

/** Passive scouting maximum base */
export const PASSIVE_SCOUTING_MAX_BASE = 30;

/** Fog of war certainty threshold */
export const FOG_OF_WAR_CERTAIN_THRESHOLD = 95;

/** Fog of war high threshold */
export const FOG_OF_WAR_HIGH_THRESHOLD = 70;

/** Fog of war medium threshold */
export const FOG_OF_WAR_MEDIUM_THRESHOLD = 40;

/** Fog of war low threshold */
export const FOG_OF_WAR_LOW_THRESHOLD = 15;

/** Fog of war investment bonus high */
export const FOG_OF_WAR_INVESTMENT_HIGH = 75;

/** Fog of war investment bonus medium */
export const FOG_OF_WAR_INVESTMENT_MEDIUM = 50;

/** Fog of war investment bonus low */
export const FOG_OF_WAR_INVESTMENT_LOW = 25;

/** Fog of war error range low */
export const FOG_OF_WAR_ERROR_RANGE_LOW = 35;

/** Fog of war error range medium */
export const FOG_OF_WAR_ERROR_RANGE_MEDIUM = 20;

/** Fog of war probability threshold */
export const FOG_OF_WAR_PROBABILITY_THRESHOLD = 0.5;

/** Observation count limit for memory */
export const OBSERVATION_COUNT_LIMIT = 10;

/** Memory importance value */
export const MEMORY_IMPORTANCE = 10;

/** Max scouting level */
export const MAX_SCOUTING_LEVEL = 100;

/** Style high observations threshold */
export const STYLE_HIGH_OBSERVATIONS = 3;

/** Style medium observations threshold */
export const STYLE_MEDIUM_OBSERVATIONS = 1;

/** Potential high threshold */
export const POTENTIAL_HIGH_THRESHOLD = 95;

/** Potential medium threshold */
export const POTENTIAL_MEDIUM_THRESHOLD = 75;

/** Potential low threshold */
export const POTENTIAL_LOW_THRESHOLD = 50;

/** High error percentage */
export const HIGH_ERROR_PERCENTAGE = 9;

/** Full bias factor */
export const FULL_BIAS_FACTOR = 1.0;
