/**
 * Youth attrition (dropout) + serious illness / death constants (W AA16).
 * Values target the 25-yr diagnostic churn figures: real sumo loses a large
 * share of un-salaried recruits within their first few years, and rare
 * illness deaths (the Kaizen precedent) should register ~1 per decade-scale
 * worlds without swamping the roster.
 */

// ── Youth dropout ──────────────────────────────────────────────────────────
/** Youngest age at which a struggling prospect can walk away. */
export const DROPOUT_MIN_AGE = 16;
/** Oldest age in the dropout window (past this, normal retirement rules apply). */
export const DROPOUT_MAX_AGE = 20;
/** Per-check quit probability for a struggling un-salaried youth (~6 checks/yr). */
export const DROPOUT_PROB = 0.035;
/** Divisions whose members can dropout — the three un-salaried tiers. */
export const DROPOUT_DIVISIONS: ReadonlySet<string> = new Set([
  "jonokuchi",
  "jonidan",
  "sandanme",
]);
/**
 * Ability modulation (user spec): high-CA or high-PA youth are far less
 * likely to quit — the beya and the boy himself both see the upside.
 * Thresholds on the 0–100 stat scale (mean of combat stats); a promising
 * potential counts even while current ability lags.
 */
export const DROPOUT_GOOD_ABILITY = 55;
export const DROPOUT_ELITE_ABILITY = 70;
export const DROPOUT_GOOD_FACTOR = 0.55;
export const DROPOUT_ELITE_FACTOR = 0.3;

// ── Serious illness ────────────────────────────────────────────────────────
/** Weekly onset probability per rikishi (age-scaled) — ~0.4 diagnoses per
 *  world-year across a ~700-man roster, matching the real-world rarity. */
export const ILLNESS_ONSET_WEEKLY_P = 1e-5;
/** Onset multiplier growth per year of age over the flat baseline. */
export const ILLNESS_ONSET_AGE_STEP = 0.08;
/** Age below which no age-scaling applies (youngest = base rate). */
export const ILLNESS_ONSET_AGE_BASELINE = 20;
/** Weekly recovery probability while ill (non-terminal). */
export const ILLNESS_RECOVER_WEEKLY_P = 0.08;
/** Weeks of illness before the condition turns terminal. */
export const ILLNESS_WEEKS_TO_TERMINAL = 26;
/** Weekly death probability once terminal. */
export const ILLNESS_FATAL_WEEKLY_P = 0.12;
/** Weekly worsening probability (accelerates the terminal clock). */
export const ILLNESS_WORSEN_WEEKLY_P = 0.15;
/** Diagnosis pool — labelled in events and memorial text. */
export const ILLNESS_TYPES = [
  "cancer",
  "cardiac condition",
  "kidney disease",
  "autoimmune disorder",
] as const;
