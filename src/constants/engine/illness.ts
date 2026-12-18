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
/**
 * ANNUAL hazard of quitting for a struggling un-salaried youth (before the
 * ability factors scale it down). Converted to per-evaluation probability
 * inside checkRetirement. Derived from the original per-check design
 * (0.035/check at ~6 basho-end checks/yr → 1-0.965^6 ≈ 0.19 annual) — the
 * year-keyed rng seed era made it one effective draw/yr, running the channel
 * ~6x colder than designed (probe-attrition-funnel: total pre-fix throughput
 * 26.3/yr across all paths vs real-world ~100/yr).
 * Real-world anchor: ~50% of recruits quit within 5 years, concentrated in
 * visibly struggling low-ability kids. Calibration iteration 2 (measured):
 * 0.19 produced 16/yr against a ~180-strong struggling pool — exposure
 * discounting (ability factors, rotating losing records) halves the naive
 * conversion; doubled to restore design-intent throughput.
 */
export const DROPOUT_PROB = 0.38;
/** Divisions whose members can dropout — the three un-salaried tiers. */
export const DROPOUT_DIVISIONS: ReadonlySet<string> = new Set(["jonokuchi", "jonidan", "sandanme"]);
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
/**
 * Weekly onset probability per rikishi (age-scaled). Tuned to the real-world
 * rate: documented active-rikishi deaths in modern ōzumō run ~1 per 5–7
 * years across ~650-700 actives — Shobushi (2020, COVID, 28), Wakatozakura
 * (Apr 2025, illness), Kaizen (Nov 2026, stomach cancer, 33; died
 * banzuke-gai while still under contract, matching our illness→kyūjō→
 * banzuke-gai flow), Saito (2007), Ryūkōzan (1990). At 3e-5 the pipeline
 * lands ≈1 death per ~5 world-years: onset ~1.5/yr, ~12% reach terminal,
 * fatal roll thereafter. (1e-5 gave ~1/25yr — unobservable.)
 */
export const ILLNESS_ONSET_WEEKLY_P = 3e-5;
/** Onset multiplier growth per year of age over the flat baseline. */
export const ILLNESS_ONSET_AGE_STEP = 0.08;
/** Age below which no age-scaling applies (youngest = base rate). */
export const ILLNESS_ONSET_AGE_BASELINE = 20;
/** Weekly recovery probability while ill (non-terminal). */
export const ILLNESS_RECOVER_WEEKLY_P = 0.1;
/** Weeks of illness before the condition turns terminal. */
export const ILLNESS_WEEKS_TO_TERMINAL = 24;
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
