/**
 * combat-spatial.ts
 * ===================
 * Spatial types for the B+ combat system.
 * Defines physical body state, grip mechanics, and phase-based combat state machine.
 */

import type { Side } from "@/engine/types/banzuke";
import type { KimariteId } from "@/engine/types/combat";
import type { GrappleState } from "@/engine/types/combat";

// ---------------------------------------------------------------------------
// Spatial Constants
// ---------------------------------------------------------------------------

export const RING_RADIUS = 4.55; // meters
export const TAWARA_RADIUS = 4.55; // same — inner edge of tawara
export const SHIKIRISEN_OFFSET = 0.7; // meters from center
export const EDGE_THRESHOLD = 3.8; // meters — edge crisis trigger distance

// ---------------------------------------------------------------------------
// Physical Body Types
// ---------------------------------------------------------------------------

export interface PhysicalBody {
  /** Position in meters from ring center (x = east-west axis, z = north-south axis) */
  x: number;
  z: number;
  /** Facing angle in radians (0 = facing east, π = facing west) */
  facingAngle: number;
  /** Mass in kg (derived from weight stat) */
  mass: number;
  /** Center of gravity height in meters */
  cogHeight: number;
  /** Center of gravity offset from center of foot base (meters) */
  cogOffset: number;
  /** Distance between feet (meters) */
  footSpread: number;
  /** Position of leading foot from center (meters) */
  leadingFootX: number;
  /** Velocity vector (m/s) */
  velocityX: number;
  velocityZ: number;
  /** Step-cycle phase in [0,1): fraction of the current step length traversed.
   * A crossing of 1.0 completes a step and flips stepParity. Per-leg exposure
   * windows key on phase — mid-step (foot light) is the transient the ankle/
   * leg-pick family exploits. */
  stepPhase: number;
  /** Which foot is stepping/forward this cycle — alternates on each completed
   * step. 0/1 binary parity; consumers map parity to lead/trailing via their
   * own geometric context. */
  stepParity: number;
  /** Last synced x position — displacement baseline for step accumulation.
   * null until the first sync establishes the baseline (initial placement is
   * not locomotion). */
  stepLastX: number | null;
  /** Signed forward lean (m of cog displacement along the ring axis):
   * positive = leaning toward the opponent, negative = away. The substrate
   * cogOffset lacks — cogOffset is unsigned instability magnitude, so without
   * this channel the engine cannot tell forward over-extension (pulldown
   * vulnerability, front-loaded legs) from backward overwhelm (push-out
   * vulnerability, rear-loaded legs). Integrated deterministically from force
   * imbalance in both battle families and edge crisis; decays when uncontested. */
  forwardLean: number;
  /** Is the body falling (cogOffset exceeds footSpread/2)? */
  isFalling: boolean;
  /** Ticks of active exertion; accumulated per push/belt tick */
  boutFatigue: number;
}

// ---------------------------------------------------------------------------
// Grip Types
// ---------------------------------------------------------------------------

export interface HandGrip {
  /** Arm reach in meters */
  armReach: number;
  /** Is this arm inside the opponent's arm? */
  isInside: boolean;
  /** Lever arm distance in meters */
  leverArm: number;
  /** Grip strength (0.0–1.0, decays with fatigue) */
  gripStrength: number;
  /** Is this grip blocked (opponent's arm prevents torque)? */
  isBlocked: boolean;
}

export type GripDepthV2 = "shallow" | "standard" | "deep" | "maemitsu";

export type GripClass = "morozashi" | "uwate" | "shitate" | "outside" | "none";

export interface BeltBattleState {
  eastLeft: HandGrip | null;
  eastRight: HandGrip | null;
  westLeft: HandGrip | null;
  westRight: HandGrip | null;
  eastGripClass: GripClass;
  westGripClass: GripClass;
  eastDepth: GripDepthV2;
  westDepth: GripDepthV2;
  torqueEast: number;
  torqueWest: number;
  /** Per-tick angular authority from grip torque (rad/tick) */
  eastAngularAuthority: number;
  westAngularAuthority: number;
  /** Arm-lock establishment integrator [0,1] — the leaky integration of
   * sustained inside-depth grip work. The kimedashi substrate: a clamped
   * arm lock is built over tens of ticks of deep inside control and lost
   * within a few beats when the inside structure breaks. Integrated in
   * tickBeltBattle via integrateArmLock; consumed by selection escalation. */
  eastArmLock: number;
  westArmLock: number;
}

// ---------------------------------------------------------------------------
// Push Battle Types
// ---------------------------------------------------------------------------

export interface PushBattleState {
  /** Net force on east (positive = east advantage) */
  contestLine: number;
  eastForce: number;
  westForce: number;
  eastLeadFoot: number;
  westLeadFoot: number;
  eastMomentum: number;
  westMomentum: number;
  /** Lateral (z) displacement from center line */
  eastLateral: number;
  westLateral: number;
  /** Lateral momentum (velocityZ * mass) */
  eastLateralMomentum: number;
  westLateralMomentum: number;
  /** Forward postural commitment — integrates sustained dominant driving. The
   * dominant fighter leans into a hard sustained drive (weight forward, hips
   * committed); this is the overextension signature pulldown techniques exploit.
   * Distinct from cogOffset, which is force-imbalance instability: commitment is
   * the driver's own forward investment and accrues precisely when the exchange
   * is going WELL for them. Erodes fast when the drive stalls. */
  eastDriveCommitment: number;
  westDriveCommitment: number;
}

// ---------------------------------------------------------------------------
// Edge Crisis Types
// ---------------------------------------------------------------------------

export interface EdgeCrisisState {
  side: Side;
  /** Position of toe at tawara (meters from center) */
  tawaraToePosition: number;
  /** Angle of escape attempt (radians) */
  escapeAngle: number;
  /** Available force to escape */
  escapeForceAvailable: number;
  /** Opponent's pressure toward edge */
  opponentPressureX: number;
  opponentPressureZ: number;
  /** How long in crisis (ticks) */
  ticksInCrisis: number;
  /** Whether the rikishi escaped from the edge */
  escaped: boolean;
}

// ---------------------------------------------------------------------------
// Combat Phase Types
// ---------------------------------------------------------------------------

export type CombatPhase =
  | { tag: "approach" }
  | { tag: "tachiai"; impactVelocity: number; contactAngle: number }
  | { tag: "push_battle"; state: PushBattleState }
  | { tag: "belt_battle"; state: BeltBattleState; push: PushBattleState }
  | {
      tag: "edge_crisis";
      crisis: EdgeCrisisState;
      prev: "push_battle" | "belt_battle";
      savedPush: PushBattleState;
      savedBelt?: BeltBattleState;
    }
  | { tag: "resolved"; winner: Side; exitVector: { x: number; z: number }; technique: KimariteId };

// ---------------------------------------------------------------------------
// Engine State Types
// ---------------------------------------------------------------------------

export interface EngineStateV2 {
  tick: number;
  phase: CombatPhase;
  east: PhysicalBody;
  west: PhysicalBody;
  grappleState: GrappleState;
  /** Tracks who won the initial tachiai clash (may differ from bout winner) */
  tachiaiWinner: Side;
  /** Accumulated momentum score (positive = east dominated, negative = west dominated) */
  momentumScore: number;
  /** Previous dominant side for momentum shift detection */
  prevDominantSide: Side | null;
  /** In-bout injury if one occurred */
  inBoutInjury: {
    rikishiId: string;
    area: import("@/engine/health/BodyDefinitions").InjuryBodyArea;
    severity: import("@/engine/health/BodyDefinitions").InjurySeverity;
    triggerEvent: string;
  } | null;
}

// ---------------------------------------------------------------------------
// Spatial Context Types
// ---------------------------------------------------------------------------

export interface SpatialBoutContext {
  eastLeadFoot: number;
  westLeadFoot: number;
  eastCoGOffset: number;
  westCoGOffset: number;
  eastMomentumX: number;
  westMomentumX: number;
  /** Drive commitment — forward postural investment of each fighter's sustained
   * dominant driving (push battles only; absent in belt contexts and fixtures,
   * where the momentum-capture graduation falls back to velocity alone). */
  eastDriveCommitment?: number;
  westDriveCommitment?: number;
  eastGrip: GripClass;
  westGrip: GripClass;
  /** Net torque differential: positive = east advantage */
  torqueDiff: number;
  /** True when either fighter's lead foot is near the tawara boundary */
  atEdge: boolean;
  /** Lateral offset difference: positive = east is further north */
  lateralOffsetDiff: number;
  /** Step-cycle phase [0,1) of each fighter — locomotion timing for the
   * foot-light exposure windows of the ankle/leg-pick family. */
  eastStepPhase: number;
  westStepPhase: number;
  /** Step parity (0/1) — which foot is currently stepping. */
  eastStepParity: number;
  westStepParity: number;
  /** Fraction of weight on the leading leg [0,1] — derived from lean geometry. */
  eastLeadLegLoad: number;
  westLeadLegLoad: number;
  /** Arm-lock establishment integrators surfaced from the belt state —
   * optional/zero-fallback following the eastDriveCommitment precedent so
   * non-belt phases read 0. */
  eastArmLock: number;
  westArmLock: number;
  /** Lateral velocity (m/tick) of each fighter — the pivot-in-motion signal.
   * Positional separation anti-correlates with deep pressure (slipping sideways
   * relieves the pressure that created the lean), so exposure windows key on
   * the motion itself. Optional: absent in edge-crisis/fixture contexts. */
  eastVelocityZ?: number;
  westVelocityZ?: number;
  /** Absolute engagement angle between fighters (rad) */
  engagementAngle: number;
  /** Angular advantage: positive = east has more rotation authority */
  angularAdvantage: number;
}

// ---------------------------------------------------------------------------
// Kimarite Attempt Types
// ---------------------------------------------------------------------------

export interface KimariteAttempt {
  technique: KimariteId;
  side: Side;
  successProbability: number;
  requiredConditions: string[];
}
