/**
 * rikishiAgency.ts — tuning constants for WS4 rikishi-level agency.
 * All values are deterministic thresholds/probabilities; no hidden inputs.
 */

/** Minimum weeks between two requests from the same rikishi. */
export const REQUEST_COOLDOWN_WEEKS = 4;

export const REST_FATIGUE_THRESHOLD = 70;
export const INTENSITY_MOTIVATION_THRESHOLD = 75;
export const INTENSITY_FATIGUE_MAX = 35;
export const TRANSFER_SATISFACTION_MAX = 30;
export const TRANSFER_RESTLESSNESS_THRESHOLD = 70;
export const RETIREMENT_AGE_MIN = 34;
export const RETIREMENT_SATISFACTION_MAX = 30;
export const MENTOR_MAX_AGE = 23;
/**
 * Tactic-dispute momentum gate on the canonical [-5,+5] integrator: only a
 * rikishi in a genuine losing spiral (momentum <= -2.5) disputes tactics.
 * The pre-canonicalization value 25 on the extinct 0-100 scale let every
 * canonical-negative wrestler dispute spuriously while legacy-scale wrestlers
 * never could — the gate measured scale confusion, not design intent.
 */
export const DISPUTE_MOMENTUM_MAX = -2.5;
export const DISPUTE_RESTLESSNESS_THRESHOLD = 55;

/** Incident escalation gates + per-week trigger probability. */
export const INCIDENT_RESTLESSNESS_THRESHOLD = 80;
export const INCIDENT_STRESS_THRESHOLD = 70;
export const INCIDENT_PROBABILITY = 0.3;
/** Below this discipline, unrest escalates to a scandal; otherwise welfare pressure. */
export const INCIDENT_DISCIPLINE_SCANDAL_MAX = 40;
export const INCIDENT_WELFARE_RISK_DELTA = 4;
export const INCIDENT_STRESS_RELIEF = 15;
export const INCIDENT_MOTIVATION_DELTA = 10;

/** Outcome deltas. */
export const DENY_STRESS_DELTA = 10;
export const DENY_RESTLESSNESS_DELTA = 15;
export const DENY_MOTIVATION_DELTA = 5;
export const REST_FATIGUE_RELIEF = 25;
export const GRANT_MOTIVATION_DELTA = 5;
export const GRANT_STRESS_RELIEF = 10;
export const GRANT_SATISFACTION_DELTA = 10;

/**
 * Satisfaction coupling scale: satisfaction points per canonical momentum
 * point. Exactly the affine legacy-equivalent of the extinct (m-50)x0.2
 * coupling under m_legacy = m x 10 + 50 — neutral momentum contributes
 * exactly zero.
 */
export const SATISFACTION_MOMENTUM_SCALE = 2;

/** Momentum delta granted when a request_intensity or tactic_dispute request is honored. */
export const AGENCY_GRANT_MOMENTUM_DELTA = 0.8;

/**
 * Form-driven stress dynamics (W4) — the vestigial stress system's natural
 * source and sink. Weekly, inside the agency evaluation: losing form
 * accrues, winning form relieves, the deadband keeps the median rikishi
 * flat. Magnitudes are deliberately small — the incident gate sits at
 * stress ≥ 70, so a chronically losing rikishi (momentum <= -2 on the
 * canonical integrator) reaches the pressure zone only after a sustained
 * season-scale losing run, and a single strong basho meaningfully heals.
 */
export const FORM_STRESS_LOSS_THRESHOLD = -2;
export const FORM_STRESS_WIN_THRESHOLD = 2;
export const FORM_STRESS_MAX_DELTA = 2;
