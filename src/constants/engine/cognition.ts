/**
 * cognition.ts — calibration baselines for the NPC managerial cognition
 * architecture (plan-d4440296c7a233a4 §3). All cognition tuning lives here so
 * logic never carries magic numbers. Binding contract source: the plan's
 * contract library C1/C1a/C1b — deviations are defects, not choices.
 */

import type { OyakataArchetype } from "@/engine/types/oyakata";
import type { ManagerTraits, ManagerQuirkId } from "@/engine/types/oyakata";

/** All typed manager quirk ids (C1) — the closed enum quirks are drawn from. */
export const MANAGER_QUIRK_IDS = [
  "old_school_stickler",
  "gamblers_instinct",
  "welfare_hawk",
  "discipline_hawk",
  "media_operator",
  "sleeper_scout",
  "nepotist",
  "weight_cutter",
  "keiko_romantic",
  "cold_pragmatist",
  "family_first",
  "numbers_guy",
  "foreign_talent_believer",
  "domestic_only_traditionalist",
  "regional_loyalist",
  "contrarian",
  "injury_paranoid",
  "prospect_hoarder",
  "facility_maximalist",
] as const satisfies readonly ManagerQuirkId[];

/**
 * Archetype anchor matrix (C1a — binding calibration baseline). Generation is
 * `clamp(anchor + u, 0.02, 0.98)` with `u ~ uniform(-0.08, +0.08)` per trait
 * independently. Column order follows the C1a table exactly.
 */
export const ARCHETYPE_TRAIT_ANCHORS: Record<OyakataArchetype, ManagerTraits> = {
  traditionalist: {
    riskTolerance: 0.25,
    patience: 0.8,
    pipelineBias: 0.55,
    starBias: 0.4,
    recoveryBias: 0.45,
    identityRigidity: 0.85,
    financeDiscipline: 0.65,
    facilityAmbition: 0.4,
    scoutingConfidence: 0.55,
    upsideChasing: 0.3,
    varianceAversion: 0.75,
    loyalty: 0.8,
    foreignSlotAggression: 0.25,
    dualCitizenPreference: 0.3,
    governanceDeference: 0.8,
    welfareSensitivity: 0.55,
  },
  scientist: {
    riskTolerance: 0.4,
    patience: 0.6,
    pipelineBias: 0.55,
    starBias: 0.5,
    recoveryBias: 0.85,
    identityRigidity: 0.25,
    financeDiscipline: 0.6,
    facilityAmbition: 0.7,
    scoutingConfidence: 0.8,
    upsideChasing: 0.55,
    varianceAversion: 0.6,
    loyalty: 0.55,
    foreignSlotAggression: 0.45,
    dualCitizenPreference: 0.55,
    governanceDeference: 0.5,
    welfareSensitivity: 0.8,
  },
  gambler: {
    riskTolerance: 0.9,
    patience: 0.2,
    pipelineBias: 0.45,
    starBias: 0.75,
    recoveryBias: 0.3,
    identityRigidity: 0.35,
    financeDiscipline: 0.25,
    facilityAmbition: 0.6,
    scoutingConfidence: 0.5,
    upsideChasing: 0.85,
    varianceAversion: 0.15,
    loyalty: 0.35,
    foreignSlotAggression: 0.65,
    dualCitizenPreference: 0.45,
    governanceDeference: 0.3,
    welfareSensitivity: 0.25,
  },
  nurturer: {
    riskTolerance: 0.2,
    patience: 0.9,
    pipelineBias: 0.8,
    starBias: 0.25,
    recoveryBias: 0.8,
    identityRigidity: 0.5,
    financeDiscipline: 0.6,
    facilityAmbition: 0.35,
    scoutingConfidence: 0.55,
    upsideChasing: 0.25,
    varianceAversion: 0.8,
    loyalty: 0.9,
    foreignSlotAggression: 0.3,
    dualCitizenPreference: 0.4,
    governanceDeference: 0.65,
    welfareSensitivity: 0.95,
  },
  tyrant: {
    riskTolerance: 0.7,
    patience: 0.3,
    pipelineBias: 0.4,
    starBias: 0.85,
    recoveryBias: 0.2,
    identityRigidity: 0.75,
    financeDiscipline: 0.45,
    facilityAmbition: 0.55,
    scoutingConfidence: 0.6,
    upsideChasing: 0.65,
    varianceAversion: 0.35,
    loyalty: 0.2,
    foreignSlotAggression: 0.55,
    dualCitizenPreference: 0.35,
    governanceDeference: 0.35,
    welfareSensitivity: 0.1,
  },
  strategist: {
    riskTolerance: 0.45,
    patience: 0.7,
    pipelineBias: 0.6,
    starBias: 0.5,
    recoveryBias: 0.55,
    identityRigidity: 0.4,
    financeDiscipline: 0.65,
    facilityAmbition: 0.55,
    scoutingConfidence: 0.7,
    upsideChasing: 0.5,
    varianceAversion: 0.55,
    loyalty: 0.6,
    foreignSlotAggression: 0.45,
    dualCitizenPreference: 0.5,
    governanceDeference: 0.6,
    welfareSensitivity: 0.55,
  },
  strict: {
    riskTolerance: 0.3,
    patience: 0.45,
    pipelineBias: 0.5,
    starBias: 0.55,
    recoveryBias: 0.4,
    identityRigidity: 0.8,
    financeDiscipline: 0.7,
    facilityAmbition: 0.4,
    scoutingConfidence: 0.55,
    upsideChasing: 0.35,
    varianceAversion: 0.7,
    loyalty: 0.6,
    foreignSlotAggression: 0.25,
    dualCitizenPreference: 0.3,
    governanceDeference: 0.85,
    welfareSensitivity: 0.45,
  },
  indulgent: {
    riskTolerance: 0.2,
    patience: 0.7,
    pipelineBias: 0.55,
    starBias: 0.35,
    recoveryBias: 0.6,
    identityRigidity: 0.3,
    financeDiscipline: 0.35,
    facilityAmbition: 0.3,
    scoutingConfidence: 0.4,
    upsideChasing: 0.3,
    varianceAversion: 0.65,
    loyalty: 0.85,
    foreignSlotAggression: 0.3,
    dualCitizenPreference: 0.4,
    governanceDeference: 0.45,
    welfareSensitivity: 0.9,
  },
};

/** Roster-target institutional bands per archetype (C1a final column). */
export const ARCHETYPE_ROSTER_TARGET_BANDS: Record<
  OyakataArchetype,
  { lo: number; hi: number }
> = {
  traditionalist: { lo: 12, hi: 18 },
  scientist: { lo: 12, hi: 18 },
  gambler: { lo: 14, hi: 20 },
  nurturer: { lo: 16, hi: 24 },
  tyrant: { lo: 10, hi: 16 },
  strategist: { lo: 14, hi: 20 },
  strict: { lo: 12, hi: 18 },
  indulgent: { lo: 12, hi: 18 },
};

/** Per-trait generation variance half-range (C1a: u ~ uniform(±0.08)). */
export const TRAIT_GENERATION_VARIANCE = 0.08;

/** Trait clamp bounds — never exact 0/1 (canon: biased, not binary). */
export const TRAIT_CLAMP_LO = 0.02;
export const TRAIT_CLAMP_HI = 0.98;

/** rivalrySensitivity generation range before situational bonuses. */
export const RIVALRY_SENSITIVITY_BASE_LO = 0.2;
export const RIVALRY_SENSITIVITY_BASE_HI = 0.8;
/** Absolute clamp for rivalrySensitivity after bonuses (C1 test contract). */
export const RIVALRY_SENSITIVITY_CLAMP_HI = 0.9;
/** Bonus when the heya is in a heated-or-fierce institutional rivalry (C1b.3). */
export const RIVALRY_SENSITIVITY_HEATED_BONUS = 0.1;

/**
 * Quirk-affinity weight table (C1b.4). Rows: archetype; columns: quirk.
 * Effective weight for any (archetype, quirk) pair is max(1, affinity) —
 * the contract's minimum-weight-1 floor keeps every quirk reachable from
 * every archetype, so sub-1 "anti-affinity" values are structurally
 * impossible and therefore absent from this table by design.
 */
export const QUIRK_ARCHETYPE_AFFINITY: Record<
  OyakataArchetype,
  Partial<Record<ManagerQuirkId, number>>
> = {
  traditionalist: {
    old_school_stickler: 6,
    domestic_only_traditionalist: 4,
    keiko_romantic: 3,
    regional_loyalist: 2,
  },
  scientist: {
    numbers_guy: 6,
    cold_pragmatist: 4,
    injury_paranoid: 2,
    weight_cutter: 2,
  },
  gambler: {
    gamblers_instinct: 6,
    contrarian: 3,
    foreign_talent_believer: 2,
    cold_pragmatist: 2,
  },
  nurturer: {
    family_first: 6,
    welfare_hawk: 5,
    injury_paranoid: 3,
    prospect_hoarder: 2,
  },
  tyrant: {
    discipline_hawk: 6,
    weight_cutter: 3,
    cold_pragmatist: 3,
    nepotist: 2,
  },
  strategist: {
    numbers_guy: 3,
    sleeper_scout: 4,
    media_operator: 3,
    cold_pragmatist: 2,
    prospect_hoarder: 2,
  },
  strict: {
    discipline_hawk: 5,
    old_school_stickler: 3,
    keiko_romantic: 2,
    domestic_only_traditionalist: 2,
  },
  indulgent: {
    family_first: 4,
    welfare_hawk: 3,
    regional_loyalist: 2,
    keiko_romantic: 2,
  },
};

/**
 * Quirk-effects registry (C1 red-gate: every quirk has a registered consumer
 * entry). Each entry documents which cognition channel consumes the quirk and
 * the direction of its influence. Behavioral wiring of the channels lands in
 * the lanes that own them (L2–L7); the registry is the static guarantee that
 * no quirk is decorative-by-omission. `channel` values name the consumer
 * subsystem; `summary` is player-legible design intent.
 */
export const QUIRK_EFFECT_REGISTRY: Record<
  ManagerQuirkId,
  { channel: string; summary: string }
> = {
  old_school_stickler: {
    channel: "training",
    summary: "Resists meta adaptation; favors traditional high-volume keiko.",
  },
  gamblers_instinct: {
    channel: "finance",
    summary: "Accepts negative-runway risk for high-upside signings and yusho pushes.",
  },
  welfare_hawk: {
    channel: "welfare",
    summary: "Intervenes early on welfare risk; keys on welfareSensitivity >= 0.70.",
  },
  discipline_hawk: {
    channel: "governance",
    summary: "Cracks down on scandal exposure; keys on governanceDeference >= 0.60.",
  },
  media_operator: {
    channel: "media",
    summary: "Actively shapes press narrative around the stable's rikishi.",
  },
  sleeper_scout: {
    channel: "scouting",
    summary: "Invests in long-shot scouting missions others pass on.",
  },
  nepotist: {
    channel: "recruitment",
    summary: "Favors family/affiliated recruits and staff continuity.",
  },
  weight_cutter: {
    channel: "health",
    summary: "Manages weight-class boundaries aggressively for size advantages.",
  },
  keiko_romantic: {
    channel: "training",
    summary: "Believes in spirit and repetition; resists rest-period optimization.",
  },
  cold_pragmatist: {
    channel: "personnel",
    summary: "Releases or reshuffles without sentiment when windows close.",
  },
  family_first: {
    channel: "personnel",
    summary: "Protects roster members like family; very slow to release.",
  },
  numbers_guy: {
    channel: "scouting",
    summary: "Trusts measurement over intuition; weights perceived metrics heavily.",
  },
  foreign_talent_believer: {
    channel: "recruitment",
    summary: "Pursues foreign pipeline aggressively within slot constraints.",
  },
  domestic_only_traditionalist: {
    channel: "recruitment",
    summary: "Avoids foreign recruits entirely regardless of slot availability.",
  },
  regional_loyalist: {
    channel: "recruitment",
    summary: "Prioritizes recruits from the stable's traditional region.",
  },
  contrarian: {
    channel: "meta",
    summary: "Zigged when the meta zags; discounts prevailing meta reads.",
  },
  injury_paranoid: {
    channel: "health",
    summary: "Sits rikishi at the first injury signal; heavy recovery bias.",
  },
  prospect_hoarder: {
    channel: "recruitment",
    summary: "Stockpiles developmental prospects beyond immediate roster needs.",
  },
  facility_maximalist: {
    channel: "infrastructure",
    summary: "Pours discretionary capacity into facility axes before other spends.",
  },
};

/** Player-legible display labels for typed quirks (replaces the legacy bard identity-passthrough templates). */
export const MANAGER_QUIRK_LABELS: Record<ManagerQuirkId, string> = {
  old_school_stickler: "Old-School Stickler",
  gamblers_instinct: "Gambler's Instinct",
  welfare_hawk: "Welfare Hawk",
  discipline_hawk: "Discipline Hawk",
  media_operator: "Media Operator",
  sleeper_scout: "Sleeper Scout",
  nepotist: "Nepotist",
  weight_cutter: "Weight-Cutter",
  keiko_romantic: "Keiko Romantic",
  cold_pragmatist: "Cold Pragmatist",
  family_first: "Family First",
  numbers_guy: "Numbers Guy",
  foreign_talent_believer: "Foreign Talent Believer",
  domestic_only_traditionalist: "Domestic-Only Traditionalist",
  regional_loyalist: "Regional Loyalist",
  contrarian: "Contrarian",
  injury_paranoid: "Injury-Paranoid",
  prospect_hoarder: "Prospect Hoarder",
  facility_maximalist: "Facility Maximalist",
};

/** Quirk count roll: 2 with this probability, else 1 (C1b.4). */
export const QUIRK_COUNT_TWO_PROBABILITY = 0.6;

/** Career-inheritance deltas (C1b.2 — binding). */
export const INHERITANCE_LONG_CAREER_BASHO = 24;
export const INHERITANCE_LONG_CAREER_PATIENCE = 0.1;
export const INHERITANCE_INJURY_CAREER_COUNT = 3;
export const INHERITANCE_INJURY_RECOVERY_BIAS = 0.15;
export const INHERITANCE_STAR_STAR_BIAS = 0.15;
export const INHERITANCE_JOURNEYMAN_PIPELINE_BIAS = 0.1;
export const INHERITANCE_FOREIGN_DUAL_CITIZEN = 0.2;
export const INHERITANCE_FOREIGN_SLOT_AGGRESSION = 0.1;
export const INHERITANCE_PREDECESSOR_CHAMPIONSHIPS_STAR_BIAS = 0.05;
export const INHERITANCE_PREDECESSOR_CHAMPIONSHIPS_MIN = 3;
export const INHERITANCE_PREDECESSOR_SCANDAL_GOV_DEFERENCE = 0.1;
export const INHERITANCE_PREDECESSOR_INSOLVENCY_FINANCE_DISCIPLINE = 0.1;
export const INHERITANCE_PREDECESSOR_INSOLVENCY_MIN = 2;

/** Archetype roll weight multipliers for succession (C1b.1). */
export const SUCCESSION_WEIGHT_BASE = 1.0;
export const SUCCESSION_WEIGHT_PREDECESSOR_ARCHETYPE = 2.0;
export const SUCCESSION_WEIGHT_INJURY_NURTURER = 1.5;
export const SUCCESSION_WEIGHT_STAR_TYRANT = 1.5;
export const SUCCESSION_WEIGHT_SCANDAL_TRADITIONALIST = 1.5;

/** Domain cooldown weeks (C5 — moved verbatim from execution.ts). */
export const DOMAIN_COOLDOWN_WEEKS: Record<string, number> = {
  myoseki: 12,
  facilities: 8,
  scandal: 2,
  favor: 4,
  rivalry: 2,
  // C11.4 — the canonical cooldown is the basho-scoped registration state;
  // this memory cooldown only damps weekly re-execution spam after success.
  torikumi_influence: 4,
  narrative: 4,
  staff: 8,
  staff_release: 8,
  academy: 12,
  rescue: 4,
  culture: 4,
  retirement: 4,
  exodus: 4,
  sabotage: 8,
  sponsor: 12,
  loan_prepayment: 12,
  scouting: 2,
  transfer_offer: 3,
};

/**
 * Posture-class action kinds (C5 step 8) — the only intents subject to
 * hysteresis: training intensity, diet, scouting posture, spending posture.
 */
export const POSTURE_ACTION_KINDS: ReadonlySet<string> = new Set([
  "set_intensity",
  "set_diet",
  "set_bid_posture",
  "set_spending_posture",
]);

/** Hysteresis: challenger must beat incumbent re-evaluated score by this margin. */
export const HYSTERESIS_SCORE_MARGIN = 15;
/** Hysteresis: or this many weeks must have elapsed since the last posture change. */
export const HYSTERESIS_WEEKS_ELAPSED = 4;
/** Selection floor: utility strictly below this is never selected (C5 step 7). */
export const UTILITY_SELECTION_FLOOR = 20;
/** Urgency at or above this bypasses the attention budget (C5 step 9). */
export const CRISIS_URGENCY_THRESHOLD = 90;

/** Cadence: routine rotation divisor (C6). */
export const ROTATION_DIVISOR_WEEKS = 3;
/** Cadence: injured share of roster triggering a cluster wakeup (C6.4). */
export const WAKEUP_INJURED_SHARE = 0.3;
/** Cadence: succession-forcing oyakata age without a designated successor (C6.6). */
export const WAKEUP_SUCCESSION_AGE = 64;
/** Cadence: pending rikishi-request expiry window in weeks (C6.7). */
export const WAKEUP_REQUEST_EXPIRY_WEEKS = 2;

/** Replan: extension is one-shot per plan at +50% of estimatedWeeks (C7.2). */
export const REPLAN_EXTENSION_FRACTION = 0.5;
/** Replan: trailing-basho window for the extension improvement test (C7.2). */
export const REPLAN_EXTENSION_IMPROVEMENT_BASHO = 2;
/** Replan: a non-status-quo template must score at least this to displace status_quo (C7.4). */
export const STATUS_QUO_DISPLACEMENT_SCORE = 25;
/** Replan: commitment margin — challenger must outscore incumbent re-evaluation by this (C7). */
export const PLAN_DISPLACEMENT_MARGIN = 10;
/** Replan: roster-collapse structural trigger — demographic floor minus this (C7.3). */
export const REPLAN_ROSTER_COLLAPSE_MARGIN = 4;

/**
 * Replan exemption classifications (C7.3): a crisis trigger does not interrupt
 * a plan that already addresses that crisis.
 */
export const REPLAN_RUNWAY_EXEMPT_PLAN_IDS: ReadonlySet<string> = new Set([
  "financial_consolidation",
]);
export const REPLAN_GOVERNANCE_ORIENTED_PLAN_IDS: ReadonlySet<string> = new Set([
  "governance_rehabilitation",
  "faction_ascension",
]);

/** Archetype roster-target bands (C1a final column — institutional target range). */
export const ARCHETYPE_ROSTER_BANDS: Record<OyakataArchetype, { lo: number; hi: number }> = {
  traditionalist: { lo: 12, hi: 18 },
  scientist: { lo: 12, hi: 18 },
  gambler: { lo: 14, hi: 20 },
  nurturer: { lo: 16, hi: 24 },
  tyrant: { lo: 10, hi: 16 },
  strategist: { lo: 14, hi: 20 },
  strict: { lo: 12, hi: 18 },
  indulgent: { lo: 12, hi: 18 },
};

/** Roster-target derivation clamps (C3): lo never below the demographic floor. */
export const ROSTER_TARGET_LO_FLOOR = 6;

/** Governance pressure scores feeding reserveTargetMonths (C4). */
export const GOVERNANCE_PRESSURE_SCORES: Record<string, number> = {
  none: 0,
  watch: 0.5,
  active: 1,
  crisis: 1.5,
};

/**
 * L2 intent calibration baselines — utility/urgency per action kind where the
 * existing evaluators emit boolean decisions without intrinsic scores. These
 * are calibration STARTING points (lane L5 tunes quality); arbitration order
 * of magnitude is what matters mechanically: crisis rescue dominates,
 * governance/reactive actions sit mid-band, discretionary investment lower.
 */
/**
 * C9 scouting-mission utility baselines (plan-d4440296c7a233a4 §3 C9 —
 * exact): the NPC mission-dispatch utility composes from these terms and is
 * then scaled by `(0.5 + 0.5 × scoutingConfidence)`.
 */
export const SCOUT_UTILITY_VACANCY_SUPPLY_GAP = 40;
export const SCOUT_UTILITY_FOREIGN_PURSUIT = 25;
export const SCOUT_UTILITY_UNCOVERED_POOL = 15;

/**
 * Coverage-band calibration: a visible+available candidate counts as
 * quality supply at or above this heya-perceived talent bar; a pool with
 * zero quality-visible candidates is UNCOVERED, 1–2 is thin, 3+ is covered.
 */
/** Planning expectation of a minted scout's monthly wage (canonical mint:
 *  40k + skill×30k + up-to-20k variance — mid-skill lands 200-250k). Used
 *  for hire-affordability evaluation, never for execution arithmetic. */
export const SCOUT_EXPECTED_MONTHLY_WAGE_YEN = 220_000;
/** Months of expected wage commitment the hiring evaluation requires the
 *  stable to carry inside discretionary capacity before employing a scout. */
export const SCOUT_HIRE_WAGE_HORIZON_MONTHS = 4;
export const SCOUT_COVERAGE_QUALITY_BAR = 55;
export const SCOUT_COVERAGE_COVERED_COUNT = 3;

/** Retirement-projection age floor for projectVacancies12mo — active
 *  rikishi at or above this age count as expected 12-month attrition. */
export const SCOUT_AGING_VACANCY_AGE = 33;

export const INTENT_UTILITY = {
  seek_rescue: 80,
  reduce_scandal: 55,
  use_favor: 40,
  rivalry_shift: 45,
  buy_myoseki: 45,
  upgrade_facility: 40,
  hire_staff: 35,
  academy_invest: 40,
  cultural_action: 30,
  narrative_event: 25,
  set_intensity: 40,
  set_bid_posture: 30,
  sabotage_rival: 35,
  force_retire: 30,
  insolvency_exodus: 70,
  recruit_sponsor: 45,
  prepay_loan: 30,
  fire_staff: 55,
  dispatch_scout: 35,
  transfer_offer: 40,
  transfer_list: 30,
  transfer_withdraw: 25,
} as const;

export const INTENT_URGENCY = {
  seek_rescue_desperate: 95,
  seek_rescue_critical: 80,
  reduce_scandal_base: 40,
  use_favor: 30,
  rivalry_shift: 35,
  rivalry_shift_vendetta_bonus: 10,
  buy_myoseki: 10,
  upgrade_facility: 15,
  hire_staff: 10,
  academy_invest: 10,
  cultural_action: 10,
  narrative_event: 10,
  set_intensity: 30,
  set_intensity_injury_cluster: 70,
  set_bid_posture: 15,
  sabotage_rival: 20,
  force_retire: 15,
  recruit_sponsor: 12,
  prepay_loan: 15,
  fire_staff: 70,
  dispatch_scout: 20,
  transfer_offer: 18,
  transfer_list: 12,
  transfer_withdraw: 30,
  insolvency_exodus_desperate: 88,
  insolvency_exodus_critical: 75,
} as const;

/** Scandal urgency scales with score: urgency = base + scandalScore × this. */
export const SCANDAL_URGENCY_PER_POINT = 0.5;
/** Political-capital cost estimate carried on favor intents (ledger debit). */
export const FAVOR_POLITICAL_CAPITAL_COST = 30;

/** Political-capital debit for the sabotage channel — the exact
 *  monthly-stack cost, ported unchanged (L2 convergence). */
export const SABOTAGE_POLITICAL_CAPITAL_COST = 30;

/**
 * L5 meta-lever 4 — foreign-slot usage strategy bid weight: foreign
 * recruits whose dominant family matches the committed posture's target
 * draw this bid multiplier bonus (×1.3).
 */
export const META_FOREIGN_STYLE_BID_WEIGHT = 0.3;
/**
 * L5 — scouting-target family fit bonus in the NPC attention portfolio:
 * candidates of the committed posture target family rank measurably higher
 * in scouting attention (additive fit, same scale as the youth bonuses).
 */
export const META_SCOUTING_TARGET_FIT_BONUS = 0.2;
