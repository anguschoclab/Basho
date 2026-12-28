/**
 * Kimarite Selection Constants
 * =============================
 * Constants governing kimarite (winning technique) selection and success probability.
 */

// Weight multipliers for kimarite categories
export const KIMARITE_NAGE_HINERI_BOOST = 1.3;
export const KIMARITE_KIHON_PENALTY = 0.8;
export const KIMARITE_KIHON_DEFENSE_BOOST = 1.5;
export const KIMARITE_OFF_AXIS_PENALTY = 0.4;

// Tone-tactical family matching boosts
export const KIMARITE_TONE_MATCH_BOOST = 1.15;

// Favorite fighter boost
export const KIMARITE_FAVORITE_BOOST = 1.5;

// Success probability bounds
export const KIMARITE_SUCCESS_MIN = 0.1;
export const KIMARITE_SUCCESS_MAX = 0.97;
export const KIMARITE_SUCCESS_BASE_SCALE = 0.8;

// Division-specific adjustments
export const KIMARITE_MAKUUCHI_BOOST = 0.1;
export const KIMARITE_LOWER_DIVISION_PENALTY = 0.15;

// Favorite fighter success boost
export const KIMARITE_FAVORITE_SUCCESS_BOOST = 0.08;

// Hard minimum success probability
export const KIMARITE_SUCCESS_HARD_MIN = 0.05;

// ─────────────────────────────────────────
// Archetype family bias record
// ─────────────────────────────────────────

/** Archetype-based kimarite family weight biases */
export const ARCHETYPE_FAMILY_BIAS: Record<string, Record<string, number>> = {
  oshi: { push: 1.3, belt: 0.7 },
  yotsu: { belt: 1.3, push: 0.7 },
  tsuppari: { push: 1.4 },
  trickster: { trick: 1.3, push: 0.8 },
  speedster: { speed: 1.3, trick: 1.1 },
  giant: { belt: 1.2, push: 1.1 },
  hybrid: {},
  defensive: { trick: 1.2, push: 0.9 },
};

// ─────────────────────────────────────────
// Grip advantage constants
// ─────────────────────────────────────────

/** Grip advantage threshold for belt technique boost */
export const GRIP_ADVANTAGE_THRESHOLD = 5;

/** Grip advantage weight scaling factor */
export const GRIP_ADVANTAGE_WEIGHT = 0.02;

/** Grip advantage cap */
export const GRIP_ADVANTAGE_CAP = 0.3;

// ─────────────────────────────────────────
// Opponent vulnerability constants
// ─────────────────────────────────────────

/** Low balance threshold for speed technique boost */
export const LOW_BALANCE_THRESHOLD = 40;

/** Low technique threshold for push technique boost */
export const LOW_TECHNIQUE_THRESHOLD = 40;

/** Speed family low balance weight boost */
export const SPEED_LOW_BALANCE_BOOST = 1.2;

/** Push family low technique weight boost */
export const PUSH_LOW_TECH_BOOST = 1.15;

// ─────────────────────────────────────────
// Execution success constants
// ─────────────────────────────────────────

/** Default difficulty when not specified */
export const DEFAULT_DIFFICULTY = 5;

/** Difficulty scaling factor for success probability */
export const DIFFICULTY_SCALE = 10;

/** D13 momentum-capture gate: victim forward-momentum magnitude (velocity
 * units) above which pulldown techniques (hatakikomi/hikiotoshi/tsukiotoshi
 * family) become selectable. Replaces the dead balance<=0 gate — balance()
 * bottoms out only at |cog| >= 0.5, two-to-three times beyond the collapse
 * threshold, so those conditions could never fire in live play. Physical
 * truth: the pulldown victim is caught by their own committed momentum —
 * the momentum itself is the overextension. */
export const PULLDOWN_OVERCOMMIT_MOMENTUM = 0.3;
/** Victim drive-commitment window gate — the dimensionless 0..1 integrated
 * forward-investment scale. 0.3 = the victim has leaned meaningfully into a
 * sustained drive; coincidentally numeric-equal to the momentum gate but
 * independently dimensioned (integrated posture, not instantaneous velocity). */
export const PULLDOWN_OVERCOMMIT_COMMITMENT = 0.3;

/** okurigake scramble-velocity floor — only a fast scrambling backward retreat
 * scissors the victim's legs into hookable positions. Twice the base retreat
 * floor: ordinary controlled retreats must never qualify. */
export const OKURIGAKE_SCRAMBLE_VELOCITY = 1.0;

/** tsukitaoshi victim-pressure gate — the thrust-down overwhelms a pressured
 * victim; deep pre-collapse lean was never the physics (the thrust itself
 * produces the fall). 74 = visibly buckling forward (cog ~0.13) — calibrated
 * down from 80 after the wider gate overshot production 3×. */
export const TSUKITAOSHI_VICTIM_PRESSURE_BALANCE = 77;

/** Pulldown-family commitment-depth gate — techniques that exploit the victim's
 * forward investment directly (arm-twists, head-pulls, pull-backs) need genuine
 * commitment, deeper than the mere window-open threshold: they convert committed
 * weight, not incidental forward motion. */
export const PULLDOWN_COMMITMENT_DEPTH = 0.45;

/** D13 live-band victim-lean gate for push-down techniques (oshitaoshi):
 * balance() = 100 - |cog| x 200, so 65 corresponds to |cog| ~0.175 — the
 * victim visibly leaning over their base but not yet collapsed. The legacy
 * balance<=0 gate required |cog| >= 0.5, two-plus times beyond the collapse
 * threshold, and could never fire in live play. */
export const PUSHDOWN_VICTIM_LEAN_BALANCE = 65;

/** oshitaoshi window-open lean gate — deliberately wider than the lean depth
 * at which conversion becomes reliable (the graduation ceiling is cog 0.22). Validated by the victim cog × position census: victims only
 * reach cog 0.125 when already at the rope (79% nearedge/14% atedge), making
 * a near-center window at that depth geometrically near-impossible (5 windows
 * per basho measured). But real oshitaoshi is the winner's downward press
 * CAUSING the fall, not exploiting an ongoing collapse — the victim need only
 * be visibly bent forward (cog 0.06, balance 88) for the geometry to be
 * honest. Conversion then graduates with lean depth so shallow-lean victims
 * resist — see OSHITAOSHI_LEAN_GRADUATION below. */
export const OSHITAOSHI_WINDOW_LEAN_BALANCE = 88;

/** oshitaoshi conversion graduation over victim lean depth: conversion scales
 * from MIN_SCALE at the window-open cog (0.06) to full at the deep-lean cog
 * (FULL_COG). The downward press physically cannot fold a victim who is only
 * perturbed; a deeply bent victim has no posture left to resist with. */
export const OSHITAOSHI_LEAN_GRADUATION_MIN_SCALE = 0.6;
export const OSHITAOSHI_LEAN_GRADUATION_FULL_COG = 0.18;

/** hineri (twist) family victim-lean gate — same dead-window defect class as
 * oshitaoshi: at the generic 65 the victim is already collapsing and the fall
 * resolution fires first (census: zero windows opening in vivo). 74 opens at
 * cog 0.13 — visibly leaning while the contest still lives. Kept a notch
 * tighter than oshitaoshi's 75 because twists need the victim's weight
 * genuinely committed, not merely perturbed. */
export const HINERI_VICTIM_LEAN_BALANCE = 74;

/** Abisetaoshi winner forward-investment floor — the JSA crush-down requires
 * pouring one's ENTIRE body weight over the victim. Lead-leg load ≥ this is
 * committed forward weight; neutral/backward weight cannot crush. Census of
 * in-vivo window-opens: 62% pass — the volume correction the 2.1x overshoot
 * needs. */
export const ABISETAOSHI_WINNER_FORWARD_LOAD = 0.65;

/** Abisetaoshi victim backward-arch ceiling — JSA: the victim is arched
 * backward LIKE A BOW (or hips broken low). Lead-leg load below this is the
 * deep bow-arch: weight driven onto the trailing leg, upper body arched back
 * — the utchari-attempt/edge-resist failure posture. An upright victim being
 * walked out is yorikiri/yoritaoshi territory, not a crush-down. Census: 60%
 * of window-open victims pass. Engine note: belt victims structurally never
 * lean forward pre-terminally, so the backward arch is the substrate's only
 * deep-compromise representation. */
export const ABISETAOSHI_VICTIM_BACK_ARCH_MAX = 0.45;

// --- D18 state-conditional finish escalation ---
/** kimedashi escalation cap — the weight multiplier at full arm-lock
 * establishment. Sizing arithmetic (d18-lock-census.md): yorikiri's static
 * in-window advantage is ~47x (2960 target weight x 0.8 makuuchi kihon
 * penalty vs kimedashi's 50); ~90% head-to-head dominance needs an order
 * beyond it — 500x. The cap is large by necessity; the curve exponent is
 * what keeps marginal states frequency-ordered. */
export const KIMEDASHI_ESCALATION_CAP = 500;
/** kimedashi escalation curve exponent. D18.4 iteration 4: cubic was
 * measured too steep against in-vivo reality — the census-dominant
 * mid-establishment band (lock 0.15-0.4, the plurality of window states)
 * sat at 5-15x against yorikiri's 47x static edge, producing the persistent
 * 0.6x starvation. Quadratic lifts the mid-band to honest competitiveness
 * (a half-formed clamp pins one arm — the victim IS meaningfully
 * compromised) while the formation threshold keeps marginal states exactly
 * neutral. */
export const KIMEDASHI_ESCALATION_EXPONENT = 2;

/** Lock formation threshold: below this the victim's arm still moves freely —
 * physically there is no clamp — so both lock-state consumers (selection
 * escalation, conversion scaling) are exactly neutral. D18.4
 * iteration 4: the pure cubic both lacked the threshold (a 5% lock produced
 * nonzero lift) and under-lifted the census-dominant mid-establishment band.
 * The thresholded quadratic normalizes t over [threshold, 1] so full
 * establishment still yields the full cap. Renamed from
 * KIMEDASHI_ESCALATION_LOCK_THRESHOLD when the conversion channel became a
 * second consumer — the threshold is a property of the lock itself. */
export const KIMEDASHI_LOCK_FORMATION_THRESHOLD = 0.1;
/** abisetaoshi escalation cap at full victim arch. The crush-family static
 * gap is small (kimetaoshi 40 vs abisetaoshi 25 — 1.6x) so the cap sits an
 * order below kimedashi's. D18.4 iteration 2: the initial 80x overshot
 * production to 1.7x target — the arching band dominates accepted windows
 * 4:1 and even moderate escalation there admits too much. 25x keeps deep
 * arch dominant (625 vs kimetaoshi's 40) while moderate arch stays
 * competitive rather than overwhelming. */
export const ABISETAOSHI_ESCALATION_CAP = 25;
/** abisetaoshi escalation curve exponent — ramping through the arching
 * band (census: moderate arch outnumbers deep arch 4:1 inside accepted
 * windows) while keeping barely-arched victims honest. */
export const ABISETAOSHI_ESCALATION_EXPONENT = 3;
/** Victim backward-lean (negative forwardLean) at which arch escalation
 * begins — lighter arches stay near-neutral. */
export const ABISETAOSHI_ARCH_START = 0.03;
/** Victim backward-lean at which arch escalation saturates — the census
 * deeparch threshold. */
export const ABISETAOSHI_ARCH_FULL = 0.1;
// Refinement history: 0.3 → 0.45 after the 20-basho deep run measured 0.5x
// target production and the near-miss joint census (abjoint_*) showed the
// rejected mass concentrated at victim load 0.3-0.45 — the hips-breaking-low
// failure mode the JSA definition admits alongside the full bow-arch. The
// winner-forward floor (0.65) remains the primary crush-press discriminator.

/** D13 victim-lean gate scale correction. The balance() helper is
 * 100 - |cog| x 200 and bodies collapse at |cog| ~0.175-0.25 (footSpread/2),
 * i.e. balance ~50-65 at the fall. The legacy gates (<=0, or the kake ladder
 * 40/35/30/25/20) all required the victim already past collapse — dead
 * conditions that made the entire mid-fight throw/trip attempt system
 * unselectable, leaving terminal classification as the only producer.
 * Live-band values: victims pass through this window on their way to the
 * collapse or the rope, so technique attempts can fire while the victim is
 * visibly leaning but still standing. */
export const VICTIM_LEAN_BALANCE = 70;

/** Kake (leg-trip) graduated victim-lean ladder, rescaled into the live band
 * preserving the original strictness ordering: basic picks need only a
 * moderate lean; rare trips require the victim deep over their base. */
export const KAKE_LEAN_BASIC = 75;
export const KAKE_LEAN_STANDARD = 72;
export const KAKE_LEAN_ADVANCED = 68;
export const KAKE_LEAN_RARE = 64;
export const KAKE_LEAN_EXTREME = 60;

/** Winner-self desperation gate for sorite (backward-bending sacrifice
 * throws): the thrower is genuinely being beaten — leaning near their own
 * collapse — and sacrifices posture for the throw. The legacy desperation
 * threshold (balance < 20, cog 0.4) was past collapse and dead. */
export const DESPERATION_BALANCE = 60;

/** Scale multiplier converting fractional real-world frequency targets
 * (0.07 = 7%) into integer-weight units for the weighted strategy draw. */
export const KIMARITE_FREQUENCY_WEIGHT_SCALE = 10000;

/** Fallback stat value when a rikishi lacks an explicit combat stat —
 * population-average competence. */
export const KIMARITE_DEFAULT_STAT = 50;

// ─────────────────────────────────────────
// Strategy condition thresholds (D13 extraction)
// ─────────────────────────────────────────

/** Near-edge band (m of edge distance) inside which a fighter counts as
 * atEdge for technique conditions — matches the okuridashi/rear-push window. */
export const KIMARITE_AT_EDGE_BAND_M = 2.0;

/** Balance-scale shaping: balance() = BASE - |cog| x COG_SCALE, clamped at 0.
 * Collapse physics puts the fall at balance ~50-65. */
export const KIMARITE_BALANCE_BASE = 100;
export const KIMARITE_BALANCE_COG_SCALE = 200;

/** Lateral engagement thresholds (m): off-axis beyond the first, significantly
 * displaced beyond the second. */
export const KIMARITE_LATERAL_SIGNIFICANT_M = 0.4;

/** Victim lateral velocity (m/tick) at which the pivot/evasion motion itself
 * exposes the leg to a diving pick — positions need not have separated yet.
 * Slip impulse is 0.5 decaying 0.6/tick, so 0.2 captures the first ~2 ticks
 * of an evasive slip. */
export const KIMARITE_LATERAL_VELOCITY_EXPOSED = 0.2;

/** susotori backward-retreat window: the victim must be backpedaling fast
 * enough that the retreating ankle is light mid-step (floor), but below the
 * panic-scramble ceiling where tumbling victims are okurigake's rear-trip
 * niche instead. Ceiling matches OKURIGAKE_SCRAMBLE_VELOCITY's partition. */
/** Winner speed floor for the ankle-pick: the exposure window is transient
 * (mid-step weight transfer) and only a fast low-diving attacker can exploit
 * it. Interim honest volume discriminator until the step-cadence substrate
 * keys the window on the victim's foot-light phase directly. */
export const SUSOTORI_AGILITY_FLOOR = 70;

/** Step-phase window in which the victim's stepping foot is genuinely light —
 * liftoff completed, plant not yet begun. Biomechanical swing-phase geometry:
 * outside this band the foot bears weight and the ankle cannot be picked.
 * First consumer of the per-leg step-cadence substrate. */
export const STEP_LIGHT_PHASE_MIN = 0.2;
export const STEP_LIGHT_PHASE_MAX = 0.8;

/** Lead-leg load fraction above which the leg is genuinely weight-bearing —
 * the reap-target condition for the trip family (sotogake/uchigake). At zero
 * lean the load is 0.5; 0.65 requires real forward weight commitment. */
export const TRIP_LOADED_LEG_FRACTION = 0.65;
export const SUSOTORI_RETREAT_VELOCITY_MIN = 0.3;
export const SUSOTORI_RETREAT_VELOCITY_MAX = 1.0;

/** Angular-authority magnitude above which a fighter counts as rotating. */
export const KIMARITE_ROTATING_ANGULAR_THRESHOLD = 0.005;

/** Power requirement tiers for stat-gated techniques. */
export const KIMARITE_POWER_TIER_LOW = 65;
export const KIMARITE_POWER_TIER_MID = 70;
export const KIMARITE_POWER_TIER_HIGH = 75;
export const KIMARITE_POWER_TIER_ELITE = 80;
export const KIMARITE_POWER_TIER_FLOOR = 60;

/** tsuridashi lift-out weight-dominance margin — the lifter must outweigh the
 * victim decisively: lifting a same-sized opponent bodily off the clay is a
 * near-impossibility even for the strongest rikishi (the real-world technique
 * is the big-vs-small mismatch finish). Units are the normalized weight stat
 * (population spread roughly 5-45); 18 ≈ the upper third of the mismatch
 * spectrum — a clear size gap without restricting to freak pairings. */
export const TSURIDASHI_WEIGHT_DOMINANCE = 12;
export const TSURIDASHI_EXIT_TABLE_BOOST = 150;
export const TSURIDASHI_EXIT_GATE = 0.3;
export const KIMARITE_POWER_TIER_MINIMAL = 55;

/** Victim power below this counts as physically overmatched for power-mismatch
 * techniques (mitokorozeme etc.). */
export const KIMARITE_POWER_VICTIM_WEAK = 40;

// ─────────────────────────────────────────
// Terminal classification tuning (D13 extraction)
// ─────────────────────────────────────────

/** Fallback frequency weight for techniques missing from the targets table —
 * near-zero so untargeted exotics appear only when nothing else applies. */
export const TERMINAL_FALLBACK_WEIGHT = 0.0001;

/** Grip-class plausibility multipliers in belt-fall classification: how
 * strongly the winner's grip biases the throw family draw. */
export const GRIP_UWATE_UWATENAGE_MULT = 2.2;
export const GRIP_UWATE_DASHINAGE_MULT = 1.8;
export const GRIP_UWATE_SUKUINAGE_MULT = 1.8;
export const GRIP_UWATE_SHITATE_MULT = 0.4;
export const GRIP_SHITATE_SHITATENAGE_MULT = 2.0;
export const GRIP_SHITATE_DASHINAGE_MULT = 1.8;
export const GRIP_SHITATE_HINERI_MULT = 1.8;
export const GRIP_SHITATE_UWATE_MULT = 0.5;
// kimedashi (arm-lock force-out) grip keying: the lock immobilizes the
// victim's arms — inside control only. Overarm uwate attacks belt/back.
export const GRIP_UWATE_KIMEDASHI_MULT = 0.3;
export const GRIP_SHITATE_KIMEDASHI_MULT = 1.3;
export const GRIP_MOROZASHI_KIMEDASHI_MULT = 1.8;
export const GRIP_MOROZASHI_UWATENAGE_MULT = 1.6;
export const GRIP_MOROZASHI_SHITATENAGE_MULT = 1.3;
export const GRIP_MOROZASHI_YORITAOSHI_MULT = 1.4;

/** Desperation-tail boosts: sorite unicorns register as occasional real
 * outcomes rather than never-seen entries; utchari is mostly a desperation
 * counter at the rope. */
export const SORI_DESPERATION_BOOST = 8;
export const UTCHARI_DESPERATION_BOOST = 30;

/** Stamina requirement tiers (victim exhausted / winner enduring). */
export const KIMARITE_STAMINA_TIER_MID = 50;

/** Torque differential above which the winner's grip dominance enables
 * torque-driven throws. */
export const KIMARITE_TORQUE_DOMINANCE_THRESHOLD = 20;

/** Winner lead-foot ring position (m) gates for force-out techniques — the
 * winner must be driving forward through the center, not already at the rope. */
export const KIMARITE_OSHIDASHI_WINNER_MAX_X = 3.5;
export const KIMARITE_TSUKIDASHI_WINNER_MAX_X = 3.8;
export const KIMARITE_FORCEOUT_WINNER_MAX_X = 4.0;

/** Victim forward-lean confirmation (cog offset, m) for techniques that
 * specifically exploit a victim already tipping forward. */
export const KIMARITE_VICTIM_FORWARD_LEAN_COG_DEEP = 0.18;

/** Sorite (sacrifice-throw) windows: victim edge distance within which the
 * backward-bending finish can reach the rope, and the victim momentum
 * magnitude required for the counter-family sorite. */
export const KIMARITE_SORITE_VICTIM_EDGE_M = 5;
export const KIMARITE_SORITE_OVERCOMMIT_MOMENTUM = 4;

/** Utchari attempt window: winner edge distance (m) — backed almost onto the
 * straw — for the pivot-reversal attempt. */
export const KIMARITE_UTCHARI_WINNER_EDGE_M = 0.5;

/**
 * Per-tick chance that an eligible mid-fight kimarite attempt is actually
 * launched. Without a gate, the first broadly-eligible strategy wins the
 * bout outright (attempts roll every tick once conditions match) and the
 * calibrated terminal classifiers never get to distribute endings.
 */
export const KIMARITE_MIDFIGHT_ATTEMPT_RATE = 0.15;

// ─── WS1 momentum-capture conversion graduation (D13-residuals) ─────────────
// Victim-vulnerability scaling for the momentum-capture family (pulldowns and
// kin). Census evidence: victim forward momentum at selection is low-band at
// 71% of selections — barely-moving victims were converting at the same rate
// as genuinely overextended chargers because conversion was victim-blind.
// The graduation multiplies conversion probability by victim commitment:
// marginal overcommit almost never converts; deep overcommit preserves it.

/** Victim forward momentum below this is a incidental lean, not a committed
 * charge — conversion is heavily suppressed. Units match the selvicmom census
 * buckets: low band is [0.05, 1.5). */
export const MOMENTUM_CAPTURE_GRADUATION_FLOOR = 0.3;
/** Victim momentum at which conversion reaches full strength — deep commit. */
export const MOMENTUM_CAPTURE_GRADUATION_FULL = 1.2;
/** Conversion multiplier at zero victim momentum — rare but nonzero: a victim
 * shifting weight forward at the wrong moment can be pulled down even without
 * a run-up. */
export const MOMENTUM_CAPTURE_MIN_SCALE = 0.1;
/** Victim live-balance resistance: conversion scales by (1 - victimLiveBalance
 * × this) where live balance derives from momentary cog offset. A victim who
 * is already stumbling cannot ride out the pull. */
export const MOMENTUM_CAPTURE_BALANCE_RESISTANCE = 0.004;
/** Victim balance-stat resistance: conversion scales by (1 - victimStat/100 ×
 * this × 100) — the victim's trained balancing skill lets composed victims
 * recover even from a well-timed pull, independent of momentary posture. */
export const MOMENTUM_CAPTURE_STAT_RESISTANCE = 0.004;

/** The momentum-capture family — techniques whose physics is redirecting the
 * victim's own forward commitment. Membership gates both the conversion
 * graduation and the failed-pull cost. */
export const MOMENTUM_CAPTURE_FAMILY: ReadonlySet<string> = new Set([
  "hatakikomi",
  "hikiotoshi",
  "tsukiotoshi",
  "tsukihiza",
  "kainahineri",
  "kotehineri",
  "yobimodoshi",
  "sakatottari",
  "kubiotoshi",
  "makiotoshi",
  "kubihineri",
  "sotomusou",
  "uchimusou",
]);

/** Failed-pull cost: fraction of the victim's forward momentum transferred
 * into puller backward displacement on a failed momentum-capture attempt.
 * The whiffed pull offers no resistance — the victim's charge crashes through
 * and the puller gives ground. Zero victim momentum → zero cost, so belt
 * battles (victim momentum structurally zero) are unaffected. */
export const FAILED_PULL_DISPLACEMENT_SHARE = 0.5;
/** Cap on failed-pull backward displacement per attempt (meters) — bound so
 * a single whiff cannot teleport the puller across the ring. */
export const FAILED_PULL_DISPLACEMENT_CAP = 0.8;

/** WS2 retreat exceedance: the okuri- (rear) mid-fight window keys on the
 * victim backing out — victim backward velocity exceeding the winner's
 * forward momentum by this margin. In the push shared-velocity model the two
 * are always equal, so the window correctly closes there (no disengagement
 * signal exists); in belt battles the loser-only retreat velocity makes the
 * exceedance test exactly the victim-backpedaling appearance. Static victims
 * (backward velocity zero) never satisfy it — closing the leak that duplicated
 * the base force-outs and inflated okuritaoshi 4.5x. */
export const OKURI_RETREAT_EXCEEDANCE_MARGIN = 0.05;
/** WS2 visible-flight floor: the victim's backward velocity must also clear
 * this magnitude — slow grinding retreats are the generic dominated state
 * (yorikiri/oshidashi geometry); continuous fast backpedaling is the
 * backing-out appearance the okuri- family names. Belt retreat velocity is
 * |torqueAdvantage| × 0.05, so 0.5 selects hard-driven victims only. */
export const OKURI_RETREAT_VELOCITY_FLOOR = 0.5;
