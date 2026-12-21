import type { SeededRNG } from "@/engine/core/rng";
import type { Rikishi } from "@/engine/types/rikishi";
import type { BoutLogEntry } from "@/engine/types/basho";
import type { Division } from "@/engine/types/banzuke";
import type { KimariteId } from "@/engine/types/combat";
import type { Side } from "@/engine/types/banzuke";
import {
  COG_OFFSET_PER_FORCE,
  INSTABILITY_RECOVERY_RATIO,
  DOMINANT_VELOCITY_SCALE,
  DRIVE_COMMITMENT_RATE,
  DRIVE_COMMITMENT_DECAY,
  DRIVE_COMMITMENT_CAP,
  FORCE_DIFF_JITTER_MAGNITUDE,
  FATIGUE_PENALTY_PER_POINT,
  MIN_FORCE_AFTER_FATIGUE,
  MASS_ADVANTAGE_MULTIPLIER,
  DISPLACEMENT_PER_FORCE,
  CONTEST_LINE_JITTER_MULTIPLIER,
  LATERAL_SLIP_CHANCE,
  LATERAL_SLIP_IMPULSE,
  OFF_AXIS_FORCE_FALLOFF,
  ENGAGEMENT_ANGLE_GLANCING_THRESHOLD,
  NARRATIVE_TICK_CADENCE,
  BOUT_FATIGUE_MULTIPLIER,
  CLOCK_MULTIPLIER,
  COUNTER_FORCE_REDUCTION,
  CLINCH_CONVERSION_BASE,
  CLINCH_FORCE_DIFF_MAX,
  CLINCH_BELT_PREF_SCALE,
  DEFAULT_BELT_BIAS,
  CLINCH_EDGE_DIAG_X,
  FORWARD_LEAN_RATE,
} from "@/constants/engine/physics";
import { initBeltBattle } from "@/engine/bout/boutGrip";
import { EDGE_THRESHOLD } from "@/engine/types/combat-spatial";
import type { EngineStateV2, PushBattleState } from "@/engine/types/combat-spatial";
import { isBodyFalling, classifyFallKimarite } from "@/engine/bout/boutSpatial";
import { stat, jitter, type SideTactics } from "@/engine/bout/boutUtils";
import {
  accumulateBoutFatigue,
  integrateForwardLean,
  integrateLateralClampDecaySync,
  rollKimariteAttempt,
} from "@/engine/bout/physics/battleShared";
import { buildEdgeCrisis } from "@/engine/bout/physics/edgeCrisis";
import {
  bumpEndingDiag,
  diagPositionBucket,
  diagFatigueBucket,
  diagDurationBucket,
} from "@/engine/bout/boutEndingDiag";

/**
 * Fatigue-adjusted forces plus in-bout counter-tactic activation (2.2):
 * when the defender's counterFamily matches the engagement family ("push"),
 * reduce the attacker's effective force.
 */
function computeAdjustedForces(
  east: Rikishi,
  west: Rikishi,
  push: PushBattleState,
  st: EngineStateV2,
  boutLog: BoutLogEntry[]
): { adjustedEastForce: number; adjustedWestForce: number } {
  // Effective fatigue = pre-bout fatigue + in-bout accumulation
  const eastEffFatigue = stat(east, "fatigue") + st.east.boutFatigue * BOUT_FATIGUE_MULTIPLIER;
  const westEffFatigue = stat(west, "fatigue") + st.west.boutFatigue * BOUT_FATIGUE_MULTIPLIER;

  // Penalty: max 40% reduction (capped at fatigue ~100)
  const eastFatPenalty = Math.max(
    MIN_FORCE_AFTER_FATIGUE,
    1 - eastEffFatigue * FATIGUE_PENALTY_PER_POINT
  );
  const westFatPenalty = Math.max(
    MIN_FORCE_AFTER_FATIGUE,
    1 - westEffFatigue * FATIGUE_PENALTY_PER_POINT
  );

  let adjustedEastForce = push.eastForce * eastFatPenalty;
  let adjustedWestForce = push.westForce * westFatPenalty;

  let counterActivated = false;
  let counterSide: Side | null = null;
  if (
    west.combatProfile?.counterFamily === "push" &&
    east.combatProfile?.counterFamily !== "push"
  ) {
    adjustedEastForce *= 1 - COUNTER_FORCE_REDUCTION;
    counterActivated = true;
    counterSide = "west";
  } else if (
    east.combatProfile?.counterFamily === "push" &&
    west.combatProfile?.counterFamily !== "push"
  ) {
    adjustedWestForce *= 1 - COUNTER_FORCE_REDUCTION;
    counterActivated = true;
    counterSide = "east";
  }
  if (counterActivated && counterSide && st.tick % NARRATIVE_TICK_CADENCE === 0) {
    boutLog.push({
      phase: "counter_tactic",
      clock: st.tick * CLOCK_MULTIPLIER,
      data: {
        event: "counter_tactic",
        side: counterSide,
        counterFamily: "push",
        attackerFamily: "push",
        forceReduction: COUNTER_FORCE_REDUCTION,
      },
    });
  }
  return { adjustedEastForce, adjustedWestForce };
}

/** Archetype/body-type push + lateral bonuses (2.1, 5.1). */
function profileBonuses(r: Rikishi): { pushBonus: number; lateralBonus: number } {
  return {
    pushBonus:
      ((r.combatProfile?.archetypeBehavior?.pushVelocityBonus ?? 0) +
        (r.combatProfile?.bodyTypeBehavior?.pushVelocityBonus ?? 0)) /
      100,
    lateralBonus:
      ((r.combatProfile?.archetypeBehavior?.lateralMovementBonus ?? 0) +
        (r.combatProfile?.bodyTypeBehavior?.lateralMovementBonus ?? 0)) /
      100,
  };
}

/**
 * Dominant-side advance: displacement, CoG destabilisation, velocity, and
 * the defender's stochastic lateral slip.
 */
function integrateDominantDrive(
  rng: SeededRNG,
  east: Rikishi,
  west: Rikishi,
  push: PushBattleState,
  st: EngineStateV2,
  jitteredForceDiff: number,
  displacement: number,
  forceFalloff: number,
  eastLateralBonus: number,
  westLateralBonus: number
): void {
  // D13 race repair: a glancing blow both displaces less AND destabilizes
  // less (the legacy falloff applied to displacement only, so off-axis hits
  // collapsed fighters at full rate while barely moving them — a hidden
  // collapse driver). Instability is reversible: the unpressured side erodes
  // accumulated offset at INSTABILITY_RECOVERY_RATIO of the damage rate.
  // The pair travels together — the dominant fighter follows the retreating
  // one instead of standing spatially static.
  if (jitteredForceDiff > 0) {
    // East dominant — east advances toward −x (west's tawara), west retreats
    // the same direction. Both carry the shared push velocity.
    push.westLeadFoot -= displacement * forceFalloff;
    st.west.cogOffset += Math.abs(jitteredForceDiff) * COG_OFFSET_PER_FORCE * forceFalloff;
    push.eastLeadFoot -= displacement * forceFalloff;
    if (st.east.cogOffset > 0) {
      st.east.cogOffset = Math.max(
        0,
        st.east.cogOffset -
          Math.abs(jitteredForceDiff) * COG_OFFSET_PER_FORCE * forceFalloff * INSTABILITY_RECOVERY_RATIO
      );
    }
    st.east.velocityX = -jitteredForceDiff * DOMINANT_VELOCITY_SCALE;
    st.west.velocityX = -jitteredForceDiff * DOMINANT_VELOCITY_SCALE;
    // Forward commitment: east leans progressively further into the sustained
    // drive — the overextension pulldown techniques exploit. Deterministic
    // (no rng) — the commitment is a pure integration of force dominance.
    push.eastDriveCommitment = Math.min(
      DRIVE_COMMITMENT_CAP,
      push.eastDriveCommitment + Math.abs(jitteredForceDiff) * DRIVE_COMMITMENT_RATE
    );
    push.westDriveCommitment = Math.max(0, push.westDriveCommitment - DRIVE_COMMITMENT_DECAY);
    // forwardLean substrate: east invests forward into the drive, west's cog is
    // displaced backward under the net incoming force (bracing effectiveness is
    // already implicit in the net imbalance — a well-braced victim keeps the
    // diff small and therefore their backward lean small)
    integrateForwardLean(
      st,
      Math.abs(jitteredForceDiff) * FORWARD_LEAN_RATE,
      -Math.abs(jitteredForceDiff) * FORWARD_LEAN_RATE
    );
    // Defender (west) may attempt a discrete lateral slip — likelier the faster
    // it is. Stochastic (seeded) so even a sustained duel flickers between square
    // pushing and glancing rather than saturating off-axis.
    if (rng.next() < (stat(west, "speed") / 100) * LATERAL_SLIP_CHANCE * (1 + westLateralBonus)) {
      push.westLateralMomentum += LATERAL_SLIP_IMPULSE;
    }
  } else if (jitteredForceDiff < 0) {
    // West dominant — west advances toward +x (east's tawara), east retreats.
    push.eastLeadFoot += displacement * forceFalloff;
    st.east.cogOffset += Math.abs(jitteredForceDiff) * COG_OFFSET_PER_FORCE * forceFalloff;
    push.westLeadFoot += displacement * forceFalloff;
    if (st.west.cogOffset > 0) {
      st.west.cogOffset = Math.max(
        0,
        st.west.cogOffset -
          Math.abs(jitteredForceDiff) * COG_OFFSET_PER_FORCE * forceFalloff * INSTABILITY_RECOVERY_RATIO
      );
    }
    st.west.velocityX = Math.abs(jitteredForceDiff) * DOMINANT_VELOCITY_SCALE;
    st.east.velocityX = Math.abs(jitteredForceDiff) * DOMINANT_VELOCITY_SCALE;
    push.westDriveCommitment = Math.min(
      DRIVE_COMMITMENT_CAP,
      push.westDriveCommitment + Math.abs(jitteredForceDiff) * DRIVE_COMMITMENT_RATE
    );
    push.eastDriveCommitment = Math.max(0, push.eastDriveCommitment - DRIVE_COMMITMENT_DECAY);
    integrateForwardLean(
      st,
      -Math.abs(jitteredForceDiff) * FORWARD_LEAN_RATE,
      Math.abs(jitteredForceDiff) * FORWARD_LEAN_RATE
    );
    if (rng.next() < (stat(east, "speed") / 100) * LATERAL_SLIP_CHANCE * (1 + eastLateralBonus)) {
      // Mirrored slip direction — east evades toward −z like west does +z.
      push.eastLateralMomentum -= LATERAL_SLIP_IMPULSE;
    }
  }

  // D13R measurement-only: dominated-victim cog × position census — how often
  // does the victim pass through the oshitaoshi window region (cog ≥ 0.125)
  // while still near-center? Decides whether window scarcity is positional
  // (victims lean only at the rope) or postural (they rarely lean at all).
  {
    const victimSide: Side = jitteredForceDiff > 0 ? "west" : "east";
    const victimBody = victimSide === "east" ? st.east : st.west;
    const victimFoot = victimSide === "east" ? push.eastLeadFoot : Math.abs(push.westLeadFoot);
    const cog = Math.abs(victimBody.cogOffset);
    const cogBand = cog >= 0.2 ? "c20" : cog >= 0.125 ? "c125" : cog >= 0.06 ? "c06" : "c00";
    bumpEndingDiag(`vic_cogpos_${cogBand}_${diagPositionBucket(Math.abs(victimFoot))}`);
  }
}

/** Narrative cadence log entry every NARRATIVE_TICK_CADENCE ticks. */
function logPushCadence(
  st: EngineStateV2,
  push: PushBattleState,
  jitteredForceDiff: number,
  lateralOffsetDiff: number,
  isGlancing: boolean,
  boutLog: BoutLogEntry[]
): void {
  if (st.tick % NARRATIVE_TICK_CADENCE === 0) {
    boutLog.push({
      phase: "engagement",
      clock: st.tick * CLOCK_MULTIPLIER,
      data: {
        // A glancing exchange (large lateral offset) reads as a speed/evasion
        // beat rather than a straight oshi push, so route it to the speed family
        // and credit the fighter who slipped off-axis (the defender).
        tick: st.tick,
        family: isGlancing ? "speed" : "push",
        attackerSide: isGlancing
          ? jitteredForceDiff >= 0
            ? "west"
            : "east"
          : jitteredForceDiff >= 0
            ? "east"
            : "west",
        forceDiff: jitteredForceDiff,
        lateralOffsetDiff,
        engagementAngle: Math.abs(lateralOffsetDiff),
        eastLateral: push.eastLateral,
        westLateral: push.westLateral,
      },
    });
  }
}

/**
 * D13 measurement-only: push-collapse diagnostics — loser position bucket and
 * glancing-vs-square engagement state at the fall. The glancing split is the
 * direct evidence for the off-axis inconsistency: defenders who slip off-axis
 * avoid being pushed out yet still collapse.
 */
function bumpPushFallDiag(st: EngineStateV2, push: PushBattleState, fallenSide: Side): void {
  const foot = fallenSide === "east" ? push.eastLeadFoot : Math.abs(push.westLeadFoot);
  bumpEndingDiag(`pushfall_pos_${diagPositionBucket(Math.abs(foot))}`);
  const glancing =
    Math.abs(push.eastLateral - push.westLateral) > ENGAGEMENT_ANGLE_GLANCING_THRESHOLD;
  bumpEndingDiag(glancing ? "pushfall_glancing" : "pushfall_square");
  const boundarySameTick = push.eastLeadFoot >= EDGE_THRESHOLD || push.westLeadFoot <= -EDGE_THRESHOLD;
  if (boundarySameTick) bumpEndingDiag("sametick_fall_boundary_push");
  const fatigue = fallenSide === "east" ? st.east.boutFatigue : st.west.boutFatigue;
  bumpEndingDiag(`pushfall_fatigue_${diagFatigueBucket(fatigue)}`);
  bumpEndingDiag(`pushfall_dur_${diagDurationBucket(st.tick)}`);
}

/** Kimarite attempt, body-fall check, clinch conversion, and edge crisis. */
function resolvePushOutcome(
  rng: SeededRNG,
  east: Rikishi,
  west: Rikishi,
  push: PushBattleState,
  st: EngineStateV2,
  boutLog: BoutLogEntry[],
  division: Division,
  meta: { tone: string; drift: Record<string, number> },
  tactics?: SideTactics
): { winner?: Side; kimarite?: KimariteId } | undefined {
  // Mid-fight kimarite attempt
  const kimariteOutcome = rollKimariteAttempt(
    east, west, push, null, st, rng, division, meta, tactics
  );
  if (kimariteOutcome) return kimariteOutcome;

  // D13: spatial rope arrival is arbitrated BEFORE center-mass collapse —
  // same-tick fall+boundary coincidences are rope events (the drive carried
  // the defender over the tawara; the collapse is inseparable from the exit).
  if (push.eastLeadFoot >= EDGE_THRESHOLD) {
    bumpPushExitEntryDiag(push);
    st.phase = buildEdgeCrisis("east", push, undefined, "push_battle", st);
    return undefined;
  }
  if (push.westLeadFoot <= -EDGE_THRESHOLD) {
    bumpPushExitEntryDiag(push);
    st.phase = buildEdgeCrisis("west", push, undefined, "push_battle", st);
    return undefined;
  }

  // Falling check (extreme CoG offset)
  if (isBodyFalling(st.east)) {
    bumpPushFallDiag(st, push, "east");
    return { winner: "west", kimarite: classifyFallKimarite(push, st, "east", rng) };
  }
  if (isBodyFalling(st.west)) {
    bumpPushFallDiag(st, push, "west");
    return { winner: "east", kimarite: classifyFallKimarite(push, st, "west", rng) };
  }

  // Clinch conversion: an evenly-matched pushing exchange can settle into a
  // belt grapple mid-fight — real bouts frequently clinch after the initial
  // exchange stalls. Rate scales with both rikishi's belt preference.
  const beltPrefSum =
    (east.combatProfile?.familyPreferences?.belt ?? DEFAULT_BELT_BIAS) +
    (west.combatProfile?.familyPreferences?.belt ?? DEFAULT_BELT_BIAS);
  if (
    Math.abs(push.eastForce - push.westForce) < CLINCH_FORCE_DIFF_MAX &&
    rng.next() < CLINCH_CONVERSION_BASE + beltPrefSum * CLINCH_BELT_PREF_SCALE
  ) {
    // tachiaiWinner is always set by resolveTachiaiV2 — but if a future path
    // reaches here unset, flip a seeded coin rather than defaulting east.
    const belt = initBeltBattle(
      rng,
      east,
      west,
      st.tachiaiWinner ?? (rng.next() < 0.5 ? "east" : "west")
    );
    st.phase = { tag: "belt_battle", state: belt, push };
    // D13 measurement-only: does the clinch conversion swallow battles that
    // were about to reach the rope? (finding C — clinch-at-edge conversion)
    const maxFoot = Math.max(Math.abs(push.eastLeadFoot), Math.abs(push.westLeadFoot));
    bumpEndingDiag(maxFoot >= CLINCH_EDGE_DIAG_X ? "clinch_at_edge" : "clinch_center");
    boutLog.push({
      phase: "engagement",
      clock: st.tick * CLOCK_MULTIPLIER,
      data: { event: "clinch_to_belt" },
    });
    return undefined;
  }

  return undefined;
}

/** D13 measurement-only: glancing state at push-exit crisis entries. */
function bumpPushExitEntryDiag(push: PushBattleState): void {
  const glancing =
    Math.abs(push.eastLateral - push.westLateral) > ENGAGEMENT_ANGLE_GLANCING_THRESHOLD;
  bumpEndingDiag(glancing ? "pushexitentry_glancing" : "pushexitentry_square");
}

export function tickPushBattle(
  rng: SeededRNG,
  east: Rikishi,
  west: Rikishi,
  st: EngineStateV2,
  boutLog: BoutLogEntry[],
  division: Division,
  meta: { tone: string; drift: Record<string, number> },
  tactics?: SideTactics
): { winner?: Side; kimarite?: KimariteId } | undefined {
  if (st.phase.tag !== "push_battle") return undefined;

  const push = st.phase.state;

  // --- Force-differential physics ---
  // Per-tick jitter breaks ties; only the LOSING fighter retreats and destabilises.

  // Accumulate per-tick exertion — rate governed by stamina
  accumulateBoutFatigue(st, east, west);

  const { adjustedEastForce, adjustedWestForce } = computeAdjustedForces(
    east,
    west,
    push,
    st,
    boutLog
  );

  const eastPush = profileBonuses(east);
  const westPush = profileBonuses(west);

  const massAdvantageEast = (st.east.mass - st.west.mass) * MASS_ADVANTAGE_MULTIPLIER;
  const jitteredForceDiff =
    adjustedEastForce * (1 + eastPush.pushBonus) -
    adjustedWestForce * (1 + westPush.pushBonus) +
    massAdvantageEast +
    jitter(rng, FORCE_DIFF_JITTER_MAGNITUDE);
  const displacement = Math.abs(jitteredForceDiff) * DISPLACEMENT_PER_FORCE;

  push.contestLine += jitteredForceDiff * CONTEST_LINE_JITTER_MULTIPLIER;

  // --- 1.75D Lateral integration ---
  // The defender can slip off-axis only when the attacker OVER-COMMITS (drives
  // with a large force differential). The slip is scaled by the defender's speed,
  // normalized to the 0–1 stat scale so it lives on the metre-scale lateral axis.
  // A balanced push (small force diff) produces no slip — fighters stay on the
  // contest line and the exchange reads as straight oshi-zumo.
  const lateralOffsetDiff = push.eastLateral - push.westLateral;
  const isGlancing = Math.abs(lateralOffsetDiff) > ENGAGEMENT_ANGLE_GLANCING_THRESHOLD;
  const forceFalloff = isGlancing ? OFF_AXIS_FORCE_FALLOFF : 1.0;

  integrateDominantDrive(
    rng,
    east,
    west,
    push,
    st,
    jitteredForceDiff,
    displacement,
    forceFalloff,
    eastPush.lateralBonus,
    westPush.lateralBonus
  );
  integrateLateralClampDecaySync(st, push);

  logPushCadence(st, push, jitteredForceDiff, lateralOffsetDiff, isGlancing, boutLog);

  return resolvePushOutcome(rng, east, west, push, st, boutLog, division, meta, tactics);
}
