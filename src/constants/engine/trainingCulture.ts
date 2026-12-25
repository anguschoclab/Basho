/**
 * Training-culture synthesis constants — the numeric heart of the
 * personality + stable-tradition intensity model (W6.5).
 *
 * Design intent (user-directed): NPC training intensity is a synthesis of
 * stable tradition (the institutional baseline, emergent from the stable's
 * success/failure history) and oyakata personality (deviation from the house
 * line, weighted by tenure and validated success — young masters inherit,
 * proven masters imprint). Crisis response is tradition-coupled: grueling
 * houses are institutionally slow to ease off, scientific houses retreat
 * early. EVERY numeric parameter of the synthesis lives here.
 */
import type { OyakataArchetype } from "@/engine/types/oyakata";
import type { TrainingIntensity } from "@/engine/types/training";

/** Tradition baseline — the institutional default intensity a stable trains
 *  at when the master's personality is perfectly neutral. Grueling culture
 *  means hard keiko as the house norm; scientific culture means managed load. */
export const TRADITION_INTENSITY_BASELINE: Record<
  "grueling" | "moderate" | "scientific",
  TrainingIntensity
> = {
  grueling: "intensive",
  moderate: "balanced",
  scientific: "conservative",
};

/** Personality deviation in intensity levels (integer steps on the
 *  conservative/balanced/intensive/punishing ladder) before imprint-weight
 *  scaling. Positive = harsher than the house line, negative = milder. */
export const ARCHETYPE_INTENSITY_DEVIATION: Record<OyakataArchetype, number> = {
  tyrant: 2,
  strict: 1,
  traditionalist: 1,
  gambler: 1,
  strategist: 0,
  scientist: -1,
  nurturer: -1,
  indulgent: -1,
};

/** Risk appetite value treated as personality-neutral — deviations measure
 *  distance from this midpoint of the 0-1 scale. */
export const RISK_APPETITE_NEUTRAL_POINT = 0.5;

/** Transition-progress fraction past which the target culture leads the
 *  intensity baseline instead of the outgoing one (regime handover midpoint). */
export const TRANSITION_TARGET_LEAD_PROGRESS = 0.5;

/** Continuous fine-tuning from risk appetite: deviation contribution is
 *  (riskAppetite - 0.5) × this scale — a fully risk-loving master pushes up
 *  to half a level harsher, a fully risk-averse one half a level milder. */
export const RISK_APPETITE_DEVIATION_SCALE = 1.0;

/** Imprint weight — how much of the personality deviation actually reaches
 *  the decision. Young-in-reign masters inherit the house line (low weight);
 *  seasoned masters imprint (high weight). */
export const IMPRINT_WEIGHT_BASE = 0.3;
export const IMPRINT_WEIGHT_PER_YEAR_IN_CHARGE = 0.04;
export const IMPRINT_WEIGHT_MIN = 0.3;
export const IMPRINT_WEIGHT_MAX = 0.85;
/** Validated methods amplify imprinting: scaled by the accumulated drift
 *  sign/magnitude — a master whose approach is being confirmed by results
 *  gains confidence to deviate from inherited tradition. */
export const IMPRINT_VALIDATION_SCALE = 0.3;

/** Crisis-response coupling: shift applied to the critical-band retreat
 *  threshold (WELFARE_DISCIPLINE_CRITICAL_THRESHOLD in npcStrategy.ts) by
 *  tradition. Grueling houses demand MORE discipline before a master eases
 *  off — institutional inertia is the second negligence axis; scientific
 *  houses retreat even at modest discipline. */
export const TRADITION_CRISIS_THRESHOLD_MODIFIER: Record<
  "grueling" | "moderate" | "scientific",
  number
> = {
  grueling: 0.15,
  moderate: 0,
  scientific: -0.15,
};

/** Emergence — basho-feedback drift writes. Attribution model: the outcome
 *  sign (winning/losing) multiplies the practice direction (harsh/mild) —
 *  winning validates the methods actually used, losing indicts them. */
export const FEEDBACK_DRIFT_RATE = 0.06;
/** Bonus drift magnitude for a stable yusho/jun-yusho — the discrete
 *  confirmation event (combo-C of the emergence design). */
export const YUSHO_CONFIRMATION_WRITE = 0.15;
/** Negative write when the stable enters sanction or a welfare scandal
 *  breaks — the forced reckoning. Large enough to typically trigger a
 *  regime shift on its own. */
export const SANCTION_RECKONING_WRITE = -0.5;
/** Accumulated drift magnitude at which a one-step regime transition
 *  (grueling↔moderate↔scientific) initiates through the existing succession
 *  machinery; the drift is consumed on trigger. */
export const REGIME_SHIFT_THRESHOLD = 0.4;

/** Yearly regime-transition advance fraction — a succession- or drift-initiated
 *  transition completes in 1/this years (currently a four-year handover). */
export const TRANSITION_YEARLY_ADVANCE = 0.25;

/** Yearly decay multiplier applied to unreinforced drift accumulators —
 *  eras fade when results stop confirming them. */
export const DRIFT_YEARLY_DECAY = 0.85;

/** Genesis initialization: share of stables whose founding culture deviates
 *  from the founder-archetype default by one step (genesis texture variance,
 *  seeded) — the league should not be a pure archetype lookup table. */
export const GENESIS_CULTURE_DEVIATION_CHANCE = 0.25;
