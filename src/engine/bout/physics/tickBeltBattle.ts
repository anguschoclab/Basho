import type { SeededRNG } from "@/engine/core/rng";
import type { Rikishi } from "@/engine/types/rikishi";
import type { BoutLogEntry } from "@/engine/types/basho";
import type { Division } from "@/engine/types/banzuke";
import type { KimariteId } from "@/engine/types/combat";
import type { Side } from "@/engine/types/banzuke";
import {
  ANGULAR_TORQUE_SCALE,
  ANGULAR_MAX_VELOCITY,
  ANGULAR_RESTORING_DECAY,
  TORQUE_DISPLACEMENT_MULTIPLIER,
  LATERAL_ANGULAR_DRIFT_SCALE,
  BELT_BATTLE_VELOCITY_SCALE,
  COG_OFFSET_PER_FORCE,
  BELT_COG_OFFSET_SCALE,
  NARRATIVE_TICK_CADENCE,
  BOUT_FATIGUE_MULTIPLIER,
  CLOCK_MULTIPLIER,
  TORQUE_EDGE_CRISIS_THRESHOLD,
  COUNTER_TORQUE_REDUCTION,
  TORQUE_BONUS_FACTOR,
  BELT_DEADLOCK_DRIFT,
  BELT_DEADLOCK_RAMP_TICKS,
} from "@/constants/engine/physics";
import { EDGE_THRESHOLD } from "@/engine/types/combat-spatial";
import type { EngineStateV2 } from "@/engine/types/combat-spatial";
import { isBodyFalling, classifyBeltFallKimarite } from "@/engine/bout/boutSpatial";
import { evolveGripGeometry } from "@/engine/bout/boutGrip";
import type { SideTactics } from "@/engine/bout/boutUtils";
import {
  accumulateBoutFatigue,
  integrateLateralClampDecaySync,
  rollKimariteAttempt,
} from "@/engine/bout/physics/battleShared";
import { buildEdgeCrisis } from "@/engine/bout/physics/edgeCrisis";
import { SPIKE } from "@/engine/bout/physics/spikeToggles";
import {
  bumpEndingDiag,
  diagPositionBucket,
  diagFatigueBucket,
  diagDurationBucket,
} from "@/engine/bout/boutEndingDiag";

type BeltState = EngineStateV2["phase"] extends infer P
  ? P extends { tag: "belt_battle"; state: infer S; push: infer Pu }
    ? { belt: S; push: Pu }
    : never
  : never;

/** Log grip-class and depth transition events (1.1). */
function logGripTransitions(
  belt: BeltState["belt"],
  prev: { eastGrip: unknown; westGrip: unknown; eastDepth: unknown; westDepth: unknown },
  st: EngineStateV2,
  boutLog: BoutLogEntry[]
): void {
  if (belt.eastGripClass !== prev.eastGrip || belt.westGripClass !== prev.westGrip) {
    boutLog.push({
      phase: "grip_transition",
      clock: st.tick * CLOCK_MULTIPLIER,
      data: {
        type: "grip_class_shift",
        eastGripFrom: prev.eastGrip,
        eastGripTo: belt.eastGripClass,
        westGripFrom: prev.westGrip,
        westGripTo: belt.westGripClass,
        eastRightInside: belt.eastRight?.isInside ?? false,
        eastLeftInside: belt.eastLeft?.isInside ?? false,
        westRightInside: belt.westRight?.isInside ?? false,
        westLeftInside: belt.westLeft?.isInside ?? false,
      },
    });
  }
  if (belt.eastDepth !== prev.eastDepth || belt.westDepth !== prev.westDepth) {
    boutLog.push({
      phase: "grip_transition",
      clock: st.tick * CLOCK_MULTIPLIER,
      data: {
        type: "depth_change",
        eastDepthFrom: prev.eastDepth,
        eastDepthTo: belt.eastDepth,
        westDepthFrom: prev.westDepth,
        westDepthTo: belt.westDepth,
      },
    });
  }
}

/**
 * Archetype-specific bout behavior (2.1) + body type behavior (5.1):
 * apply beltTorqueBonus to torque. In-bout counter-tactic activation (2.2):
 * when the defender's counterFamily matches the engagement family ("belt"),
 * reduce the attacker's effective torque.
 */
function computeTorqueAdvantage(
  east: Rikishi,
  west: Rikishi,
  belt: BeltState["belt"],
  st: EngineStateV2,
  boutLog: BoutLogEntry[],
  rng: SeededRNG
): number {
  const eastTorqueBonus =
    ((east.combatProfile?.archetypeBehavior?.beltTorqueBonus ?? 0) +
      (east.combatProfile?.bodyTypeBehavior?.beltTorqueBonus ?? 0)) /
    100;
  const westTorqueBonus =
    ((west.combatProfile?.archetypeBehavior?.beltTorqueBonus ?? 0) +
      (west.combatProfile?.bodyTypeBehavior?.beltTorqueBonus ?? 0)) /
    100;
  // Countering reduces the NON-countering side's torque term before the
  // differential is taken (mirroring push battles). Scaling the signed
  // differential instead amplifies the opponent whenever the counterer is
  // behind: east-behind × (1+R) becomes more negative, west-ahead × (1−R)
  // erodes west's own lead.
  let effectiveTorqueEast = belt.torqueEast;
  let effectiveTorqueWest = belt.torqueWest;
  let counterActivated = false;
  let counterSide: Side | null = null;
  if (
    west.combatProfile?.counterFamily === "belt" &&
    east.combatProfile?.counterFamily !== "belt"
  ) {
    effectiveTorqueEast *= 1 - COUNTER_TORQUE_REDUCTION;
    counterActivated = true;
    counterSide = "west";
  } else if (
    east.combatProfile?.counterFamily === "belt" &&
    west.combatProfile?.counterFamily !== "belt"
  ) {
    effectiveTorqueWest *= 1 - COUNTER_TORQUE_REDUCTION;
    counterActivated = true;
    counterSide = "east";
  }

  // Apply torque bonus as additive bonus rather than multiplier to preserve simulation balance
  let torqueAdvantage =
    (effectiveTorqueEast - effectiveTorqueWest) *
    (1 + (eastTorqueBonus - westTorqueBonus) * TORQUE_BONUS_FACTOR);
  if (counterActivated && counterSide && st.tick % NARRATIVE_TICK_CADENCE === 0) {
    boutLog.push({
      phase: "counter_tactic",
      clock: st.tick * CLOCK_MULTIPLIER,
      data: {
        event: "counter_tactic",
        side: counterSide,
        counterFamily: "belt",
        attackerFamily: "belt",
        torqueReduction: COUNTER_TORQUE_REDUCTION,
      },
    });
  }
  // A symmetric clinch is a stable equilibrium — nothing evolves the torque
  // gap, so evenly-matched bouts stalled to the timeout draw (hikiwake) at
  // ~14% of all bouts in the v14 diagnostic (real rate ~0.1%). A seeded
  // per-tick drift ramps in over the early bout and random-walks the balance
  // off zero until a throw attempt or the edge crisis resolves the clinch.
  const deadlockRamp = Math.min(1, st.tick / BELT_DEADLOCK_RAMP_TICKS);
  torqueAdvantage += (rng.next() - 0.5) * 2 * BELT_DEADLOCK_DRIFT * deadlockRamp;
  return torqueAdvantage;
}

// --- 1.75D Grip → Rotation ---
/** Angular velocity from torque advantage, rotation, restoring decay,
 *  and residual torque → linear displacement/CoG. */
function integrateAngular(
  st: EngineStateV2,
  belt: BeltState["belt"],
  push: BeltState["push"],
  torqueAdvantage: number
): void {
  const deltaAngle = Math.max(
    -ANGULAR_MAX_VELOCITY,
    Math.min(ANGULAR_MAX_VELOCITY, torqueAdvantage * ANGULAR_TORQUE_SCALE)
  );

  if (torqueAdvantage > 0) {
    // East has torque advantage → west rotates (loses angle)
    st.west.facingAngle -= deltaAngle;
    belt.eastAngularAuthority = deltaAngle;
    belt.westAngularAuthority = 0;
  } else if (torqueAdvantage < 0) {
    // West has torque advantage → east rotates
    st.east.facingAngle += deltaAngle;
    belt.westAngularAuthority = -deltaAngle;
    belt.eastAngularAuthority = 0;
  } else {
    belt.eastAngularAuthority = 0;
    belt.westAngularAuthority = 0;
  }

  // Apply angular restoring decay toward 0 (neutral facing)
  st.east.facingAngle *= ANGULAR_RESTORING_DECAY;
  st.west.facingAngle *= ANGULAR_RESTORING_DECAY;

  // Residual torque after rotation goes to linear displacement.
  // D13-SPIKE L2: beltEffectiveDrive — the same signed effective torque that
  // destabilizes also drives displacement (removes the sign-split defect where
  // deadlock noise damages one fighter while the raw differential displaces
  // the other). Default path uses the raw torque differential (legacy).
  const driveTorque = SPIKE.beltEffectiveDrive
    ? torqueAdvantage
    : belt.torqueEast - belt.torqueWest;
  const displacementScale = SPIKE.beltDisplacementScale;
  const residualTorqueEast =
    Math.max(0, -driveTorque) * TORQUE_DISPLACEMENT_MULTIPLIER * displacementScale;
  const residualTorqueWest =
    Math.max(0, driveTorque) * TORQUE_DISPLACEMENT_MULTIPLIER * displacementScale;

  // Apply residual torque to CoG — only the losing side destabilises.
  // Belt grapples collapse more slowly than push exchanges (BELT_COG_OFFSET_SCALE).
  if (torqueAdvantage > 0) {
    st.west.cogOffset += Math.abs(torqueAdvantage) * COG_OFFSET_PER_FORCE * BELT_COG_OFFSET_SCALE;
    // D13-SPIKE L4: instabilityRecovery — pressure dominance is a race, not a
    // ratchet: the fighter NOT being pressured regains composure at a reduced
    // ratio, so reversed pressure erodes accumulated damage. Fatigue-driven
    // convergence is untouched (it accumulates on both sides regardless).
    if (SPIKE.instabilityRecovery && st.east.cogOffset > 0) {
      st.east.cogOffset = Math.max(
        0,
        st.east.cogOffset -
          Math.abs(torqueAdvantage) * COG_OFFSET_PER_FORCE * BELT_COG_OFFSET_SCALE * SPIKE.instabilityRecoveryRatio
      );
    }
  } else if (torqueAdvantage < 0) {
    st.east.cogOffset += Math.abs(torqueAdvantage) * COG_OFFSET_PER_FORCE * BELT_COG_OFFSET_SCALE;
    if (SPIKE.instabilityRecovery && st.west.cogOffset > 0) {
      st.west.cogOffset = Math.max(
        0,
        st.west.cogOffset -
          Math.abs(torqueAdvantage) * COG_OFFSET_PER_FORCE * BELT_COG_OFFSET_SCALE * SPIKE.instabilityRecoveryRatio
      );
    }
  }

  // Positional displacement from residual torque.
  // D13-SPIKE L3: sharedTranslation — the pair travels together: the dominant
  // fighter follows the retreating one instead of standing spatially static,
  // keeping pairwise separation coherent. Default path moves the loser only.
  push.eastLeadFoot += residualTorqueEast;
  push.westLeadFoot -= residualTorqueWest;
  if (SPIKE.sharedTranslation) {
    const follow = SPIKE.sharedTranslationWinnerShare;
    if (residualTorqueWest > 0) {
      // East dominant: west retreats toward −x, east follows.
      push.eastLeadFoot -= residualTorqueWest * follow;
    } else if (residualTorqueEast > 0) {
      // West dominant: east retreats toward +x, west follows.
      push.westLeadFoot += residualTorqueEast * follow;
    }
  }
}

// --- 1.75D Lateral integration ---
/** Lateral drift from angular displacement + PhysicalBody sync. */
function integrateLateralAndSync(
  st: EngineStateV2,
  push: BeltState["push"],
  torqueAdvantage: number
): void {
  const eastAnglePush = st.east.facingAngle * LATERAL_ANGULAR_DRIFT_SCALE;
  const westAnglePush = st.west.facingAngle * LATERAL_ANGULAR_DRIFT_SCALE;
  push.eastLateralMomentum += eastAnglePush;
  push.westLateralMomentum += westAnglePush;

  integrateLateralClampDecaySync(st, push);
  // Loser's outward velocity sign matches the direction they are pushed:
  // east retreats toward +x, west toward −x.
  st.east.velocityX =
    torqueAdvantage < 0 ? Math.abs(torqueAdvantage) * BELT_BATTLE_VELOCITY_SCALE : 0;
  st.west.velocityX = torqueAdvantage > 0 ? -torqueAdvantage * BELT_BATTLE_VELOCITY_SCALE : 0;
}

/** Narrative cadence log entry every NARRATIVE_TICK_CADENCE ticks. */
function logBeltCadence(
  st: EngineStateV2,
  belt: BeltState["belt"],
  push: BeltState["push"],
  torqueAdvantage: number,
  boutLog: BoutLogEntry[]
): void {
  if (st.tick % NARRATIVE_TICK_CADENCE === 0) {
    boutLog.push({
      phase: "engagement",
      clock: st.tick * CLOCK_MULTIPLIER,
      data: {
        tick: st.tick,
        family: "belt",
        attackerSide: torqueAdvantage >= 0 ? "east" : "west",
        torqueAdvantage,
        eastAngularAuthority: belt.eastAngularAuthority,
        westAngularAuthority: belt.westAngularAuthority,
        eastFacingAngle: st.east.facingAngle,
        westFacingAngle: st.west.facingAngle,
        eastLateral: push.eastLateral,
        westLateral: push.westLateral,
        eastGripClass: belt.eastGripClass,
        westGripClass: belt.westGripClass,
        eastDepth: belt.eastDepth,
        westDepth: belt.westDepth,
        eastTorque: belt.torqueEast,
        westTorque: belt.torqueWest,
        eastFatigue: st.east.boutFatigue,
        westFatigue: st.west.boutFatigue,
      },
    });
  }
}

/**
 * D13 measurement-only: belt-collapse diagnostics — loser position bucket
 * (the center-ring collapse evidence), same-tick fall+boundary coincidence,
 * and fatigue/duration at collapse.
 */
function bumpBeltFallDiag(st: EngineStateV2, fallenSide: Side, push: BeltState["push"]): void {
  const foot = fallenSide === "east" ? push.eastLeadFoot : Math.abs(push.westLeadFoot);
  bumpEndingDiag(`beltfall_pos_${diagPositionBucket(Math.abs(foot))}`);
  const boundarySameTick = push.eastLeadFoot >= EDGE_THRESHOLD || push.westLeadFoot <= -EDGE_THRESHOLD;
  if (boundarySameTick) bumpEndingDiag("sametick_fall_boundary");
  const fatigue = fallenSide === "east" ? st.east.boutFatigue : st.west.boutFatigue;
  bumpEndingDiag(`beltfall_fatigue_${diagFatigueBucket(fatigue)}`);
  bumpEndingDiag(`beltfall_dur_${diagDurationBucket(st.tick)}`);
}

/** Kimarite attempt, body-fall check, and edge-crisis transition. */
function resolveBeltOutcome(
  rng: SeededRNG,
  east: Rikishi,
  west: Rikishi,
  st: EngineStateV2,
  belt: BeltState["belt"],
  push: BeltState["push"],
  torqueAdvantage: number,
  division: Division,
  meta: { tone: string; drift: Record<string, number> },
  tactics?: SideTactics
): { winner?: Side; kimarite?: KimariteId } | undefined {
  // Mid-fight kimarite attempt
  const kimariteOutcome = rollKimariteAttempt(
    east, west, push, belt, st, rng, division, meta, tactics
  );
  if (kimariteOutcome) return kimariteOutcome;

  // D13-SPIKE L1: orderBoundaryFirst — spatial rope arrival is arbitrated
  // BEFORE center-mass collapse, so same-tick coincidences enter the edge
  // crisis instead of falling mid-ring. Default path checks the fall first.
  if (SPIKE.orderBoundaryFirst) {
    if (push.eastLeadFoot >= EDGE_THRESHOLD) {
      st.phase = buildEdgeCrisis("east", push, belt, "belt_battle", st);
      return undefined;
    }
    if (push.westLeadFoot <= -EDGE_THRESHOLD) {
      st.phase = buildEdgeCrisis("west", push, belt, "belt_battle", st);
      return undefined;
    }
  }

  // Body fall check
  if (isBodyFalling(st.east)) {
    bumpBeltFallDiag(st, "east", push);
    return { winner: "west", kimarite: classifyBeltFallKimarite(belt, st, "east", rng) };
  }
  if (isBodyFalling(st.west)) {
    bumpBeltFallDiag(st, "west", push);
    return { winner: "east", kimarite: classifyBeltFallKimarite(belt, st, "west", rng) };
  }

  // Edge crisis — the LOSING side (less torque) goes into crisis.
  // D13-SPIKE L6: noTorqueTeleport removes the center-ring torque trigger so
  // only genuine spatial rope arrivals enter crisis.
  if (!SPIKE.noTorqueTeleport && Math.abs(torqueAdvantage) > TORQUE_EDGE_CRISIS_THRESHOLD) {
    const crisisSide: Side = torqueAdvantage > 0 ? "west" : "east";
    st.phase = buildEdgeCrisis(crisisSide, push, belt, "belt_battle", st);
  } else if (push.eastLeadFoot >= EDGE_THRESHOLD) {
    st.phase = buildEdgeCrisis("east", push, belt, "belt_battle", st);
  } else if (push.westLeadFoot <= -EDGE_THRESHOLD) {
    st.phase = buildEdgeCrisis("west", push, belt, "belt_battle", st);
  }

  return undefined;
}

export function tickBeltBattle(
  rng: SeededRNG,
  east: Rikishi,
  west: Rikishi,
  st: EngineStateV2,
  boutLog: BoutLogEntry[],
  division: Division,
  meta: { tone: string; drift: Record<string, number> },
  tactics?: SideTactics
): { winner?: Side; kimarite?: KimariteId } | undefined {
  if (st.phase.tag !== "belt_battle") return undefined;

  const belt = st.phase.state;
  const push = st.phase.push;

  // Accumulate per-tick exertion — rate governed by stamina
  accumulateBoutFatigue(st, east, west);

  // Evolve grip geometry (arm reach, depth, grip strength decay)
  const eastBoutFatigue = st.east.boutFatigue * BOUT_FATIGUE_MULTIPLIER;
  const westBoutFatigue = st.west.boutFatigue * BOUT_FATIGUE_MULTIPLIER;
  const prev = {
    eastGrip: belt.eastGripClass,
    westGrip: belt.westGripClass,
    eastDepth: belt.eastDepth,
    westDepth: belt.westDepth,
  };
  evolveGripGeometry(rng, east, west, belt, eastBoutFatigue, westBoutFatigue);

  // Log grip transition events (1.1)
  logGripTransitions(belt, prev, st, boutLog);

  const torqueAdvantage = computeTorqueAdvantage(east, west, belt, st, boutLog, rng);

  integrateAngular(st, belt, push, torqueAdvantage);
  integrateLateralAndSync(st, push, torqueAdvantage);

  logBeltCadence(st, belt, push, torqueAdvantage, boutLog);

  return resolveBeltOutcome(
    rng,
    east,
    west,
    st,
    belt,
    push,
    torqueAdvantage,
    division,
    meta,
    tactics
  );
}
