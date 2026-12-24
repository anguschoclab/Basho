/**
 * Bout physics constants.
 */

/** Base mass calculation offset (kg) */
export const MASS_BASE_OFFSET = 80;

/** Mass calculation multiplier for weight stat */
export const MASS_WEIGHT_MULTIPLIER = 1.2;

/** Default weight stat for mass calculation (kg) */
export const DEFAULT_WEIGHT_STAT = 120;

/** Default height stat for CoG calculation (cm) */
export const DEFAULT_HEIGHT_STAT = 180;

/** Height to meters conversion factor */
export const HEIGHT_TO_METERS = 0.01;

/** CoG height as fraction of height */
export const COG_HEIGHT_FRACTION = 0.54;

/** Tachiai/force: power stat contribution multiplier */
export const FORCE_POWER_MULTIPLIER = 0.5;

/**
 * Tachiai/force: speed stat contribution multiplier.
 * (Renamed from FORCE_WEIGHT_MULTIPLIER — the live force formula uses the speed
 * stat here, not weight; the old name was inherited from a deleted engine.)
 */
export const FORCE_SPEED_MULTIPLIER = 0.3;

/** Tachiai/force: aggression stat contribution multiplier */
export const FORCE_AGGRESSION_MULTIPLIER = 0.2;

/** Fatigue penalty per fatigue point */
export const FATIGUE_PENALTY_PER_POINT = 0.004;

/** Minimum force after fatigue penalty */
export const MIN_FORCE_AFTER_FATIGUE = 0.6;

/** Minimum absolute force */
export const MIN_ABSOLUTE_FORCE = 1;

/** Momentum threshold for a "loser overcommitted" push-fall classification.
 * eastMomentum/westMomentum hold the rikishi's tachiai force (≈ power stat,
 * typically 20–95) — a low threshold would flag nearly every fall as an
 * overcommit and flood the momentum-capture techniques. 65 keeps the bias
 * to genuinely hard-charging losers. */
export const MOMENTUM_THRESHOLD_OSHITAOSHI = 65;

/** Torque threshold for moderate throws */
export const TORQUE_THRESHOLD_MODERATE = 10;

/** Torque threshold for high throws */
export const TORQUE_THRESHOLD_HIGH = 20;

/** Mass advantage force multiplier per kg */
export const MASS_ADVANTAGE_MULTIPLIER = 0.05;

/** Contest line jitter multiplier */
export const CONTEST_LINE_JITTER_MULTIPLIER = 0.01;

/** Displacement per force unit (meters per tick) */
export const DISPLACEMENT_PER_FORCE = 0.045;

/** Torque to velocity conversion multiplier */
export const TORQUE_VELOCITY_MULTIPLIER = 0.05;

/** Crisis opponent pressure to pressure increase multiplier */
export const CRISIS_PRESSURE_MULTIPLIER = 0.02;

/** Bounce force to bonus conversion divisor */
export const BOUNCE_FORCE_DIVISOR = 100;

/** Minimum tick decay in crisis */
export const MIN_TICK_DECAY = 0.1;

/** Tick decay per crisis tick */
export const TICK_DECAY_PER_CRISIS = 0.05;

/** Minimum foot spread for stability calculation */
export const MIN_FOOT_SPREAD = 0.01;

/** CoG offset threshold for edge detection */
export const COG_OFFSET_EDGE_THRESHOLD = 0.05;

/** Default arm reach (meters) */
export const DEFAULT_ARM_REACH = 0.08;

/** Arm reach threshold for deep grip */
export const ARM_REACH_DEEP_THRESHOLD = 0.12;

/** Base foot spread (meters) */
export const BASE_FOOT_SPREAD = 0.35;

/** Foot spread variation per balance stat */
export const FOOT_SPREAD_BALANCE_VARIATION = 0.15;

/** Toe position threshold for edge */

/** Edge distance when at toe position (meters) */

/** Velocity threshold for edge exit */
export const VELOCITY_EDGE_EXIT_THRESHOLD = 0.5;

/** Probability threshold for tsukidashi vs oshidashi */
export const TSUKIDASHI_PROBABILITY_THRESHOLD = 0.25;

/** Maximum bout ticks */
export const MAX_BOUT_TICKS = 120;

/** Bout duration seconds per tick */
export const BOUT_SECONDS_PER_TICK = 2;

/** Maximum bout duration (seconds) */
export const MAX_BOUT_DURATION_SECONDS = 240;

/** Belt threshold for grip calculation */
export const BELT_THRESHOLD_MAX = 0.7;

/** Belt bias divisor */
export const BELT_BIAS_DIVISOR = 110;
/** Per-tick base chance for an evenly-matched push battle to clinch into a
 * belt grapple (fighters lock up mid-fight). */
export const CLINCH_CONVERSION_BASE = 0.02;
/** Force differential under which a clinch transition can form. */
export const CLINCH_FORCE_DIFF_MAX = 30;
/** Scales the combined belt-preference of both rikishi into clinch chance. */
export const CLINCH_BELT_PREF_SCALE = 0.0006;

/** Cog offset to balance conversion multiplier */
export const COG_OFFSET_BALANCE_MULTIPLIER = 200;

/** CoG offset to balance divisor */
export const COG_OFFSET_BALANCE_DIVISOR = 200;

/** Grip jitter range */
export const GRIP_JITTER_RANGE = 0.1;

/** Kimarite weight multiplier for nage/hineri category */
export const KIMARITE_WEIGHT_NAGE_MULTIPLIER = 1.3;

/** Kimarite weight multiplier for kihon category (reduction) */
export const KIMARITE_WEIGHT_KIHON_REDUCTION = 0.8;

/** Kimarite weight multiplier for kihon category (boost) */
export const KIMARITE_WEIGHT_KIHON_BOOST = 1.5;

/** Kimarite weight multiplier for non-favored techniques */
export const KIMARITE_WEIGHT_NON_FAVORED = 0.4;

/** Kimarite weight multiplier for favored techniques */
export const KIMARITE_WEIGHT_FAVORED = 1.5;

/** Tone-specific weight multipliers */
export const TONE_WEIGHT_MULTIPLIERS = {
  explosive_push: 1.15,
  classic_belt: 1.15,
  technical_speed: 1.15,
  defensive_trick: 1.15,
} as const;

/** Minimum success probability */
export const MIN_SUCCESS_PROBABILITY = 0.05;

/** Maximum success probability */
export const MAX_SUCCESS_PROBABILITY = 0.97;

/** Base success probability divisor */
export const SUCCESS_PROBABILITY_DIVISOR = 10;

/** Makuuchi division probability bonus */
export const MAKUUCHI_PROBABILITY_BONUS = 0.1;

/** Jonidan/jonokuchi division probability penalty */
export const LOWER_DIVISION_PROBABILITY_PENALTY = 0.15;

/** Favored kimarite execution boost */
export const FAVORED_KIMARITE_BOOST = 0.08;

/** Division-specific probability adjustments */
export const DIVISION_PROBABILITY_ADJUSTMENTS = {
  makuuchi: 0.1,
  jonidan: -0.15,
  jonokuchi: -0.15,
} as const;

/** Aggression speed multiplier */
export const AGGRESSION_SPEED_MULTIPLIER = 1.5;

/** Aggression contribution multiplier */
export const AGGRESSION_CONTRIBUTION_MULTIPLIER = 0.5;

/** Stamina fatigue calculation divisor */
export const STAMINA_FATIGUE_DIVISOR = 0.02;

/** Minimum stamina fatigue divisor */
export const MIN_STAMINA_FATIGUE_DIVISOR = 0.5;

/** Technique margin for arm reach increase */
export const TECHNIQUE_MARGIN_ARM_REACH = 12;

/** Duration to closeness conversion divisor */
export const DURATION_TO_CLOSENESS_DIVISOR = 12;

/** Duration to domination conversion divisor */
export const DURATION_TO_DOMINATION_DIVISOR = 10;

/** Default closeness when no duration */
export const DEFAULT_CLOSENESS = 0.5;

/** Default domination when no duration */
export const DEFAULT_DOMINATION = 0.2;

/** Duration threshold for kinboshi bonus */
export const KINBOSHI_DURATION_THRESHOLD = 15;

// --- Bout geometry / edge (extracted from boutPhaseLoop.ts) ---

/** Destabilization per force differential (m/N) */
export const COG_OFFSET_PER_FORCE = 0.0028;

/** Belt grapples destabilise faster than push exchanges — a collapse in a
 * belt battle is a throw, and throws are a large share of real belt endings. */
export const BELT_COG_OFFSET_SCALE = 0.9;

/** Positional displacement from effective torque (m/N). D13 race repair:
 * doubled from the legacy 0.018 — the legacy displacement/instability ratio
 * (7.1) let center-mass collapse beat the rope race by ~2.2x even under
 * perfect noiseless dominance; ~14.2 is parity. Displacement is now driven
 * by the same signed effective torque as destabilization, so the race is
 * mechanically coherent rather than noise-arbitrated. */
export const TORQUE_DISPLACEMENT_MULTIPLIER = 0.036;

/** D13: fraction of the damage rate at which the UNPRESSURED fighter erodes
 * accumulated CoG offset per tick. Instability is a reversible race, not a
 * one-way ratchet — reversed pressure genuinely recovers composure. Sized by
 * the D13 mechanism spike (0.5); fatigue-driven convergence is unaffected
 * because it accumulates on both sides regardless of pressure sign. */
export const INSTABILITY_RECOVERY_RATIO = 0.5;

/** Escape resistance from available force (1/N) */
export const ESCAPE_RESISTANCE_MULTIPLIER = 0.008;

/** Maps overage to toePosition (m) */
export const TOE_OVERAGE_SCALE = 0.75;

/** Toe past this = forced out (dimensionless) */
export const TOE_POSITION_FORCED_OUT = 1.5;

/** ToePosition clamp upper bound (dimensionless) */
export const TOE_POSITION_MAX = 2.0;

/** D13 rope pivot development scale — the pivot at the bales is an explosive
 * committed move, not gradual rotation: the spike measured that escapes only
 * emerge when the pivot can complete inside the 1–3 tick stand window (~4x
 * the naive angular-velocity guess). Multiplied by ANGULAR_MAX_VELOCITY and
 * the defender's technique/balance composure. */
export const EDGE_PIVOT_RATE_SCALE = 4.0;

/** D13 attacker lean-in escalation per crisis tick — the driving fighter
 * commits forward as the stand continues, so even an exact force-parity
 * stand drifts toward resolution instead of stalling forever. Bounds the
 * rope phase without a hardcoded tick cap. */
export const EDGE_PRESSURE_ESCALATION = 0.04;

/** D13 maximum share of successful high-angle escapes that convert into a
 * reversal win (utchari) — scaled by defender technique/100. The pivot throw
 * is the hardest move in sumo; even elite technicians reverse only a
 * fraction of their rope escapes. */
export const EDGE_REVERSAL_MAX_SHARE = 0.5;

/** D13 cap on rope-pivot rotation magnitude (radians) — the pivot completes
 * rather than winding up unboundedly during long stands. */
export const PIVOT_ANGLE_CAP = 0.6;

/** D13 per-tick escape contest parameters: base probability scaled by pivot
 * completeness, modulated by the dimensionless force margin ratio, hard-capped
 * below certainty so even a fully developed pivot is a contest, not a gate —
 * the attacker reads and re-wraps. Sized so force-parity escapes are real but
 * rare (the spike measured automatic escapes as unphysical). */
export const EDGE_ESCAPE_TICK_BASE = 0.21;
export const EDGE_ESCAPE_MARGIN_SCALE = 0.5;
/** Escape execution-quality scaling — the per-tick escape probability
 * multiplies by the defender's technique+mental composure through this
 * base+scale pair. Validated defect: pre-repair, escape outcomes were
 * statistically INERT to defender quality (99-vs-1 stat spreads produced
 * identical escape counts in controlled fixtures) because pivot saturation
 * within 1-2 ticks erased the only stat-dependent channel. Physical meaning:
 * at the rope, composure is what converts a developed pivot into a clean
 * escape — the desperate lunge of a panicking defender fails where the
 * veteran's timed spin succeeds. */
export const EDGE_ESCAPE_COMPOSURE_BASE = 0.55;
export const EDGE_ESCAPE_COMPOSURE_SCALE = 0.9;

export const EDGE_ESCAPE_TICK_CAP = 0.5;

/** D13 ring-axis position (m) the pair recenters around after a rope escape —
 * the defender pivots inward off the tawara and the attacker's drive carries
 * past. Far enough inside the edge trigger (3.8m) that the next battle tick
 * does not instantly re-enter crisis, close enough that the escape reads as
 * a pivot-and-scramble rather than a full reset. */
export const EDGE_ESCAPE_INWARD_POSITION = 1.8;

/** D13 pivot development rate shaping: rotation rate scales with defender
 * technique+balance around this base — composure floor for even average
 * defenders at the rope. */
export const EDGE_PIVOT_STAT_BASE = 0.5;

/** D13 divisor normalizing (technique+balance) into the pivot-rate scaling —
 * at 100/100 stats the stat term adds 0.5 on top of the base. */
export const EDGE_PIVOT_STAT_DIVISOR = 400;

/** D13 rope dig-in quality shaping: balance+mentality determine how much of
 * the defender's force resists toe progression — composure at the rope. */
export const EDGE_DIGIN_STAT_BASE = 0.5;
export const EDGE_DIGIN_STAT_DIVISOR = 200;

/** D13 angular escape power shaping: escape force scales from half the
 * defender's available force (no rotation) up to base+scale (full pivot) —
 * the pivot-redirects-force amplification curve. */
export const EDGE_ESCAPE_POWER_BASE = 0.5;
export const EDGE_ESCAPE_POWER_PIVOT_SCALE = 0.7;

/** Edge-finishing body-type modifier cap sharing — thin lower body weakens
 * drive-through authority at the rope, strong lower body reinforces it. */
export const EDGE_FINISH_BONUS_SIGN_SHARE = 0.75;

/** D13 ring-axis position (m) beyond which a belt-fall winner counts as
 * backing over the tawara themselves — the edge-desperation gate for the
 * reversal tail. The legacy gate opened at 2.275m (mid-ring); reversals are
 * physically rope phenomena, so the threshold sits inside the near-edge band. */
export const EDGE_DESPERATION_FOOT_THRESHOLD = 3.0;

/** D13 plan-operational near-edge boundary (m): force-out attempts resolved
 * with the loser inside this ring-axis position count as rope-region endings
 * for geometry-aware edge involvement. 2.55 = boundary 4.55 minus the 2.0m
 * near-edge band the kimarite strategy geometry uses. */
export const NEAR_EDGE_MEASUREMENT_X = 2.55;

/** Clinch-position diagnostic boundary (m) between center and edge clinches. */
export const CLINCH_EDGE_DIAG_X = 2.8;

/**
 * Deadlock-breaker drift. A perfectly symmetric belt clinch is a stable
 * equilibrium — nothing evolves the torque gap, so evenly-matched bouts
 * stall to the MAX_TICKS timeout and resolve hikiwake at ~14% of all bouts
 * (v14 25-yr diagnostic; real rate ~0.1%). A seeded per-tick perturbation
 * random-walks the balance off zero until a throw attempt fires or the
 * edge-crisis threshold trips.
 *
 * Peak amplitude (torque units, applied as ±amplitude) once ramped in.
 */
export const BELT_DEADLOCK_DRIFT = 6;

/** Bout ticks over which the deadlock drift ramps from 0 to full amplitude. */
export const BELT_DEADLOCK_RAMP_TICKS = 40;

/** avgFoot > this = "rear" (m) */
export const POSITION_REAR_THRESHOLD = 3.5;

/** avgFoot > this = "lateral" (m) */
export const POSITION_LATERAL_THRESHOLD = 2.0;

/** Restored momentum multiplier after escape (dimensionless) */
export const EDGE_ESCAPE_MOMENTUM_RETENTION = 0.4;

/** Base chance for isamiashi/tsukite reversals (dimensionless) */
export const POST_RESOLUTION_REVERSAL_CHANCE = 0.015;

// --- Lever arms (extracted from boutGrip.ts) ---

/** Initial lever arm (m) */
export const LEVER_ARM_BASE = 0.24;

/** Tachiai winner inside arm (m) */
export const LEVER_ARM_TACHIAI_WIN = 0.29;

/** Tachiai winner partial inside arm (m) */
export const LEVER_ARM_TACHIAI_PARTIAL = 0.27;

/** Deep grip lever arm (m) */
export const LEVER_ARM_DEEP = 0.31;

/** Maemitsu grip lever arm (m) */
export const LEVER_ARM_MAEMITSU = 0.34;

// --- 1.75D Lateral & Angular DOF (TUNABLE) ---

/** Clamp for z displacement (m) */
export const LATERAL_MAX_OFFSET = 0.6;

/**
 * Per-tick z restoration toward 0 (dimensionless/tick).
 * The lateral integrator is two-stage (velocity then position), so steady-state
 * gain ≈ (d/(1-d))² — keep this well below 1 so a lateral nudge stays bounded and
 * self-centers in a few ticks instead of pegging the clamp every tick.
 */
export const LATERAL_RESTORING_DECAY = 0.6;

/**
 * Per-tick probability the retreating fighter attempts a lateral slip =
 * (defenderSpeed / 100) * this. Discrete (stochastic, seeded) rather than a
 * steady drift so even a sustained one-sided fast duel flickers between square
 * pushing and glancing instead of saturating to permanent off-axis.
 */
export const LATERAL_SLIP_CHANCE = 0.35;

/**
 * Lateral momentum added on a successful slip (m). Sized (with
 * LATERAL_RESTORING_DECAY) so one slip briefly pushes past
 * ENGAGEMENT_ANGLE_GLANCING_THRESHOLD then decays over a couple of ticks.
 */
export const LATERAL_SLIP_IMPULSE = 0.5;

/** Belt rotation → lateral drift: facingAngle * this feeds lateral momentum. */
export const LATERAL_ANGULAR_DRIFT_SCALE = 0.12;

/** x-force multiplier when engagement is glancing (dimensionless) */
export const OFF_AXIS_FORCE_FALLOFF = 0.7;

/** Above this = glancing blow (rad) */
export const ENGAGEMENT_ANGLE_GLANCING_THRESHOLD = 0.3;

/** Torque → angular velocity (rad/N) */
export const ANGULAR_TORQUE_SCALE = 0.002;

/** Per-tick angular clamp (rad/tick) */
export const ANGULAR_MAX_VELOCITY = 0.05;

/** Per-tick facingAngle restoration (dimensionless/tick) */
export const ANGULAR_RESTORING_DECAY = 0.9;

/** escapeAngle > this classifies as utchari (rad) */
export const UTCHARI_PIVOT_THRESHOLD = 0.25;
// yobimodoshi (pull-back reversal): fires in the extreme-angle tail of rope
// reversals — the attacker driven so deep past the defender that the finish
// is a haul-around rather than the utchari arch. Share of the reversal
// channel sized to the 0.03% vs 0.9% real-world frequency ratio.
export const YOBIMODOSHI_ANGLE_RATIO = 1.5;
export const YOBIMODOSHI_REVERSAL_SHARE = 0.35;

/** Engagement log entry every N ticks */
export const NARRATIVE_TICK_CADENCE = 5;

// --- Condition multiplier (from boutUtils.ts) ---
export const CONDITION_MULTIPLIER_FLOOR = 0.8;
export const CONDITION_MULTIPLIER_RANGE = 0.2;

// --- H2H confidence (from boutUtils.ts) ---
export const H2H_NEUTRAL_RECORD = 0.5;
export const H2H_CONFIDENCE_SCALE = 8;

// --- Style weakness penalty (from boutUtils.ts) ---
export const STYLE_WEAKNESS_PENALTY = 0.92;

// --- Edge crisis recovery (from boutUtils.ts) ---

// --- Stamina fatigue (from boutUtils.ts) ---
export const STAMINA_FATIGUE_MULTIPLIER = 0.02;
export const STAMINA_FATIGUE_FLOOR = 0.5;

// --- Tawara bounce resistance (from boutSpatial.ts) ---

// --- Utchari thresholds (from boutSpatial.ts) ---
export const UTCHARI_ESCAPE_ANGLE_THRESHOLD = 0.3;

// --- Okuridashi/Okuritaoshi thresholds (from boutSpatial.ts) ---
export const OKURIDASHI_PRESSURE_Z_THRESHOLD = 0.5;
export const OKURITAOSHI_PRESSURE_Z_THRESHOLD = 0.3;

// --- Grip constants (from boutGrip.ts) ---
export const INITIAL_ARM_REACH = 0.1;
export const GRIP_RANDOM_CHANCE = 0.5;
export const MAX_ARM_REACH = 0.15;
export const ARM_REACH_INCREMENT = 0.005;
export const GRIP_RNG_FACTOR_MIN = 0.9;
export const GRIP_RNG_FACTOR_RANGE = 0.2;
export const GRIP_DEEPEN_MARGIN = 12;
export const GRIP_DEEPEN_TECHNIQUE_MARGIN = 15;

// --- Bout resolution constants (from boutResolver.ts) ---
export const CONTENTION_WINDOW = 2;
export const FINAL_DAY = 15;
export const HENKA_MOMENTUM_PENALTY = 15;
export const KENSHO_BASE_COUNT_LOW = 2;
export const KENSHO_BASE_COUNT_MID = 5;
export const KENSHO_BASE_COUNT_HIGH = 12;
export const KENSHO_BASE_COUNT_PEAK = 25;
export const KENSHO_RNG_MIN = 0.8;
export const KENSHO_RNG_RANGE = 0.4;
export const RIVALRY_HEAT_AGGRESSION_MULTIPLIER = 0.15;
export const RIVALRY_SPITE_MENTAL_MULTIPLIER = 0.2;
export const DEFAULT_DAY = 1;
export const DEFAULT_BASHO_NUMBER = 1;

// ─────────────────────────────────────────
// Bout phase loop constants
// ─────────────────────────────────────────

/** Tachiai impact velocity */
export const TACHIAI_IMPACT_VELOCITY = 8.0;

/** Jitter magnitude for tachiai power calculation */
export const TACHIAI_JITTER_MAGNITUDE = 8;

/** Henka jitter magnitude */
export const HENKA_JITTER_MAGNITUDE = 8;

/** In-bout fatigue multiplier for effective fatigue */
export const BOUT_FATIGUE_MULTIPLIER = 0.4;

/**
 * How much accumulated bout fatigue erodes effective foot spread in the
 * fall check. boutFatigue ~0.5-1.0/tick → a long duel's stability halves
 * near the tick cap, so matched pairs converge to a fall rather than a
 * synthetic timeout ending.
 */
export const BOUT_FATIGUE_INSTABILITY_FACTOR = 0.01;

// ---------------------------------------------------------------------------
// forwardLean substrate — signed lean integration (v1)
// ---------------------------------------------------------------------------

/** Magnitude cap (m) on signed forward lean in either direction. Chosen
 * below typical footSpread (~0.35–0.5m) so extreme lean coexists with — and
 * feeds — the cog instability model rather than replacing it. */
export const FORWARD_LEAN_CAP = 0.3;
/** Lean integrated per unit of force/torque imbalance per tick. Sustained
 * dominance (diff ~15 over ~10 ticks) builds ~0.2m of lean — deep but not
 * instant, matching the timescale over which real drives develop posture. */
export const FORWARD_LEAN_RATE = 0.0015;
/** Fraction of lean recovered per tick when the exchange is uncontested. */
export const FORWARD_LEAN_RECOVERY = 0.06;

/** Step length (m) for the locomotion cadence accumulator — displacement per
 * grinding tick is 0.1–0.35m, so steps complete every ~1.5–5 ticks, matching
 * the visible shuffle cadence of a mawashi battle. */
export const STEP_LENGTH_M = 0.5;

/** Force differential jitter magnitude */
export const FORCE_DIFF_JITTER_MAGNITUDE = 3;

/** Velocity scaling factor for dominant fighter */
export const DOMINANT_VELOCITY_SCALE = 0.1;

/** Drive-commitment accumulation per unit of dominant force-diff per tick.
 * Calibration anchor: a moderate sustained dominance (diff ~5) reaches full
 * commitment in ~5 ticks of uninterrupted driving — the physical picture of a
 * rikishi leaning progressively further into a drive the victim keeps yielding to. */
export const DRIVE_COMMITMENT_RATE = 0.04;
/** Commitment decay per tick when the drive stalls — a rikishi whose push stops
 * moving straightens their posture within a few beats. */
export const DRIVE_COMMITMENT_DECAY = 0.12;
/** Commitment ceiling — dimensionless 0..1 scale. */
export const DRIVE_COMMITMENT_CAP = 1.0;

/** Arm-lock establishment rate per tick at full work quality (deep/maemitsu
 * depth, both hands inside, full grip-strength reserve). A lock is the
 * attacker progressively clamping the victim's arms against their body —
 * kimedashi's physical substrate. D18.4 iteration 2: the initial 0.03 was
 * calibrated against belt-bout durations, not establishment physics — real
 * clamping is a seconds-scale project once inside position is secured, and
 * the in-vivo census proved starvation (lock values never exceeded 0.4,
 * mass concentrated 0.02-0.15: windows closed long before establishment).
 * At 0.10, realistic single-inside mid-strength accrual (~0.025/tick)
 * reaches escalation territory in 10-15 sustained ticks. Scaled per tick by
 * depth tier (standard 0.25x, shallow 0x), inside-hand count (one hand
 * 0.5x), and mean grip-strength reserve. */
export const ARM_LOCK_ACCRUAL_RATE = 0.10;
/** Lock erosion per tick once the inside structure is gone — a lock whose
 * grips break collapses within a few beats, fast relative to the tens of
 * ticks establishment takes. The asymmetry is the physical truth of the
 * technique: breaking the clamp undoes in an instant what positioning built. */
export const ARM_LOCK_DECAY = 0.15;
/** Lock ceiling — dimensionless 0..1 scale. */
export const ARM_LOCK_CAP = 1.0;

/** Clock multiplier (ticks to seconds) */
export const CLOCK_MULTIPLIER = 2;

/** Belt battle velocity scaling factor */
export const BELT_BATTLE_VELOCITY_SCALE = 0.05;

/** Edge crisis recovery probability */

/** Tawara toe position max (normalized) */
export const TOE_POSITION_NORMALIZED_MAX = 1.0;

/** Opponent pressure Z multiplier */
export const OPPONENT_PRESSURE_Z_MULTIPLIER = 0.01;

/** Angular escape power scaling */
export const ANGULAR_ESCAPE_POWER_SCALE = 50;

/** Escape margin threshold */
export const ESCAPE_MARGIN_THRESHOLD = 2;

/** Escape base probability */
export const ESCAPE_BASE_PROBABILITY = 0.5;

/** Escape margin probability multiplier */
export const ESCAPE_MARGIN_PROBABILITY_MULTIPLIER = 0.05;

/** Instability threshold for isamiashi */
export const ISAMIASHI_INSTABILITY_THRESHOLD = 0.9;

/** Duration minimum (seconds) */
export const DURATION_MIN_SECONDS = 1;

/** Excitement score tick divisor */
export const EXCITEMENT_TICK_DIVISOR = 3;

/** Edge crisis escape excitement points */
export const EDGE_CRISIS_ESCAPE_EXCITEMENT_POINTS = 20;

/** Advantage threshold differential */
export const ADVANTAGE_THRESHOLD_DIFFERENTIAL = 0.05;

/** Balance calculation multiplier */
export const BALANCE_CALCULATION_MULTIPLIER = 10;

// ─────────────────────────────────────────
// Bout resolver constants
// ─────────────────────────────────────────

/** Rivalry heat/spite normalization divisor (convert 0-100 to 0-1) */
export const RIVALRY_NORMALIZATION_DIVISOR = 100;

/** Stat clamp minimum */
export const STAT_CLAMP_MIN = 0;

/** Stat clamp maximum */
export const STAT_CLAMP_MAX = 100;

// ─────────────────────────────────────────
// Edge crisis injury constants
// ─────────────────────────────────────────

/** Injury risk multiplier for edge crisis forced exits. D13: risk =
 * toeFraction x terminalOvermatch x this multiplier — overmatch is the
 * dimensionless force-imbalance ratio at the crossing, so values around
 * 0.35 keep injuries occasional even at maximum violence. */
export const EDGE_INJURY_RISK_MULT = 0.35;

/** Injury risk threshold to trigger injury check */
export const EDGE_INJURY_RISK_THRESHOLD = 0.15;

/** Injury severity threshold for moderate (vs minor) */
export const EDGE_INJURY_SEVERITY_MODERATE = 0.2;

/** Controversial toe position multiplier (close calls) */
/** W P — edge-finishing body-type modifier (Takerufuji theory: thin lower
 *  body → weak drive-through authority at the tawara). Derived from BMI when
 *  `bodyType`/`bodyTypeBehavior` doesn't pin a value; percent, capped. */
export const EDGE_FINISH_BMI_PIVOT = 38;
export const EDGE_FINISH_BONUS_SCALE = 2;
export const EDGE_FINISH_MAX_BONUS = 12;

export const EDGE_CONTROVERSIAL_TOE_MULTIPLIER = 1.1;

/** Controversial escape margin factor */
export const EDGE_CONTROVERSIAL_MARGIN_FACTOR = 0.5;

// ─────────────────────────────────────────
// Tachiai constants
// ─────────────────────────────────────────

/** NPC counter-tactic bonus power */
export const NPC_COUNTER_BONUS = 3;

/** Tachiai speed bonus factor (body type) */
export const TACHIAI_SPEED_BONUS_FACTOR = 0.3;

/** Tachiai margin threshold for "decisive" intensity */
export const TACHIAI_MARGIN_DECISIVE = 20;

/** Tachiai margin threshold for "clear" intensity */
export const TACHIAI_MARGIN_CLEAR = 8;

/** Rounding factor for power logging */
export const POWER_LOG_ROUNDING = 10;

/** Matta (false start) chance */
export const MATTA_CHANCE = 0.05;

/** Default belt bias when combatProfile is missing */
export const DEFAULT_BELT_BIAS = 25;

// ─────────────────────────────────────────
// NPC spontaneous henka constants
// ─────────────────────────────────────────

/** Technique stat threshold for NPC henka attempt */
export const HENKA_TECHNIQUE_THRESHOLD = 60;

/** Speed stat threshold for NPC henka attempt */
export const HENKA_SPEED_THRESHOLD = 60;

/** Power gap required for NPC henka attempt */
export const HENKA_POWER_GAP_THRESHOLD = 15;

/** Max henka chance cap */
export const HENKA_MAX_CHANCE = 0.12;

/** Power gap base subtracted before scaling */
export const HENKA_POWER_GAP_BASE = 15;

/** Power gap scaling factor */
export const HENKA_POWER_GAP_FACTOR = 0.0025;

/** Technique base subtracted before scaling */
export const HENKA_TECH_BASE = 60;

/** Technique scaling factor */
export const HENKA_TECH_FACTOR = 0.0015;

/** W N — consecutive-basho loss streak that marks a rikishi as desperate. */
export const DESPERATE_LOSS_STREAK = 5;

/** W N — basho loss total that marks a rikishi as desperate. */
export const DESPERATE_BASHO_LOSSES = 8;

/** W N — additive spontaneous-henka chance for desperate NPCs (still capped). */
export const DESPERATE_HENKA_BONUS = 0.04;

/** W N — speed stat at which a winning henka reads as a leaping evasion. */
export const LEAPING_HENKA_SPEED = 70;

/** W O — defense bonus when an opponent attempts henka on the day after pulling one (tape is out). */
export const HENKA_REPEAT_DEFENSE_BONUS = 10;

/**
 * W AA — score gap (defense − henka) at which a failed henka becomes a
 * catastrophic backfire: the sidestep is read so completely the trickster's
 * own momentum dumps him ("down on his hands"). Stat-scale scores put
 * ordinary failures within ~40; only badly misjudged tricks cross this.
 */
// ─── WS9 henka conversion rescale (D13-residuals) ───────────────────────────
// Census evidence: henkaScore measured 220–260 vs defenseScore 60–80 — the
// opponent-commitment term dominated and conversion was literally automatic
// (margin 100% bigpos). The rescale brings the contest to comparable scale
// and adds the missing physical channels: the trickster's speed (sidestep
// execution), and the defender's technique (reading the feint) and speed
// (reaction). Opponent commitment still helps the trick — hard chargers are
// genuinely more vulnerable — but at reduced scale.
/** Trickster sidestep quality blend: technique share. */
export const HENKA_TRICK_TECHNIQUE_SHARE = 0.6;
/** Trickster sidestep quality blend: speed share. */
export const HENKA_TRICK_SPEED_SHARE = 0.4;
/** Opponent commitment contribution scale — fraction of the raw
 * aggression/speed vulnerability that aids the trick. */
export const HENKA_VULNERABILITY_SCALE = 0.3;
/** Defender read: technique contribution to defenseScore. */
export const HENKA_READ_TECHNIQUE_SCALE = 0.4;
/** Defender reaction: speed contribution to defenseScore. */
export const HENKA_REACTION_SPEED_SCALE = 0.3;
/** Conversion probability slope: success probability = 0.5 + margin/scale.
 * The score contest produces a margin; conversion is probabilistic in it —
 * the honest architecture for a discrete execution-quality contest, since
 * uniform-jitter score comparison is thin-tailed and cannot represent the
 * residual variance of real sidestep execution. */
export const HENKA_CONVERSION_SCALE = 50;
/** Success probability ceiling — even a helpless victim sometimes stays in:
 * the sidestep is imperfectly timed, the victim's trailing foot catches the
 * tawara, the trickster overshoots. Hard execution residual. */
export const HENKA_SUCCESS_CAP = 0.8;
/** Success probability floor — even a perfectly-read henka sometimes lands
 * because the victim's commitment is total. */
export const HENKA_SUCCESS_FLOOR = 0.05;
/** Backfire probability slope on negative margins: probability the read
 * trickster catastrophically reverses = |margin|/scale when behind. */
export const HENKA_BACKFIRE_PROB_SCALE = 80;
/** Backfire probability ceiling when behind — most failed henkas merely
 * continue the bout; the catastrophic reversal stays the exception. */
export const HENKA_BACKFIRE_PROB_CAP = 0.3;

// ─────────────────────────────────────────
// Counter-tactic reduction constants
// ─────────────────────────────────────────

/** Counter torque reduction for belt battle */
export const COUNTER_TORQUE_REDUCTION = 0.1;

/** Counter force reduction for push battle */
export const COUNTER_FORCE_REDUCTION = 0.1;

/** Torque bonus factor (archetype/body type) */
export const TORQUE_BONUS_FACTOR = 0.5;

// ─────────────────────────────────────────
// Grip evolution constants
// ─────────────────────────────────────────

/** Grip strength fatigue decay rate per fatigue point */
export const GRIP_FATIGUE_DECAY_RATE = 0.003;

/** Pressure grip decay rate per torque differential */
export const PRESSURE_GRIP_DECAY_RATE = 0.001;

/** Torque differential threshold for pressure grip decay */
export const PRESSURE_THRESHOLD = 20;

/** Grip strength floor (minimum after decay) */
export const GRIP_STRENGTH_FLOOR = 0.5;

/** Torque differential threshold for grip breaking */
export const GRIP_BREAK_THRESHOLD = 50;

/** Chance of breaking opponent's grip when dominant */
export const GRIP_BREAK_CHANCE = 0.4;

/** Arm reach reduction multiplier on grip break */
export const GRIP_BREAK_REACH_REDUCTION = 4;

/** Per-bout form variance amplitude — peak multiplier swing on core stats
 *  from good-day/bad-day form (bell-distributed, so typical swings are a
 *  third of this). Calibrated so a moderate-stat underdog wins a realistic
 *  minority share instead of the measured pre-fix 0%. */
export const BOUT_FORM_VARIANCE_AMPLITUDE = 0.9;
