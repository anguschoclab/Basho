import type { SeededRNG } from "@/engine/core/rng";
import type { BoutLogEntry } from "@/engine/types/basho";
import type { KimariteId } from "@/engine/types/combat";
import type { Side } from "@/engine/types/banzuke";
import type { Rikishi } from "@/engine/types/rikishi";
import {
  TOE_OVERAGE_SCALE,
  TOE_POSITION_NORMALIZED_MAX,
  TOE_POSITION_FORCED_OUT,
  TOE_POSITION_MAX,
  CRISIS_PRESSURE_MULTIPLIER,
  OPPONENT_PRESSURE_Z_MULTIPLIER,
  ESCAPE_RESISTANCE_MULTIPLIER,
  EDGE_ESCAPE_MOMENTUM_RETENTION,
  UTCHARI_PIVOT_THRESHOLD,
  ESCAPE_MARGIN_THRESHOLD,
  ESCAPE_BASE_PROBABILITY,
  ESCAPE_MARGIN_PROBABILITY_MULTIPLIER,
  ANGULAR_ESCAPE_POWER_SCALE,
  ANGULAR_MAX_VELOCITY,
  EDGE_CRISIS_RECOVERY_PROBABILITY,
  EDGE_INJURY_RISK_MULT,
  EDGE_INJURY_RISK_THRESHOLD,
  EDGE_INJURY_SEVERITY_MODERATE,
  EDGE_CONTROVERSIAL_TOE_MULTIPLIER,
  EDGE_CONTROVERSIAL_MARGIN_FACTOR,
  EDGE_FINISH_BMI_PIVOT,
  EDGE_FINISH_BONUS_SCALE,
  EDGE_FINISH_MAX_BONUS,
} from "@/constants/engine/physics";
import { EDGE_THRESHOLD } from "@/engine/types/combat-spatial";
import type {
  CombatPhase,
  EngineStateV2,
  PushBattleState,
  BeltBattleState,
  EdgeCrisisState,
} from "@/engine/types/combat-spatial";
import { tawaraBounceResistance, classifyEdgeExitKimarite } from "@/engine/bout/boutSpatial";
import { SPIKE } from "@/engine/bout/physics/spikeToggles";
import { stat } from "@/engine/bout/boutUtils";
import {
  bumpEndingDiag,
  diagPositionBucket,
  diagToeBucket,
  diagPressureBucket,
  diagMarginBucket,
} from "@/engine/bout/boutEndingDiag";
import { CLOCK_MULTIPLIER } from "@/constants/engine/physics";
import type { InjuryBodyArea, InjurySeverity } from "@/engine/health/BodyDefinitions";

export function buildEdgeCrisis(
  crisisSide: Side,
  push: PushBattleState,
  belt: BeltBattleState | undefined,
  prev: "push_battle" | "belt_battle",
  st: EngineStateV2
): Extract<CombatPhase, { tag: "edge_crisis" }> {
  bumpEndingDiag("crisis_entered");
  bumpEndingDiag(prev === "belt_battle" ? "crisis_from_belt" : "crisis_from_push");
  const opponentPressure = crisisSide === "east" ? push.westMomentum : push.eastMomentum;

  // Compute initial tawaraToePosition from how far foot is past edge threshold
  const footPos = crisisSide === "east" ? push.eastLeadFoot : Math.abs(push.westLeadFoot);
  const overage = Math.max(0, footPos - EDGE_THRESHOLD);
  const initialToePos = Math.min(TOE_POSITION_NORMALIZED_MAX, overage / TOE_OVERAGE_SCALE);

  // D13 measurement-only: entry reason (spatial rope arrival vs torque
  // teleport), entry position/toe buckets, and the production-scale pressure
  // distribution the escape evaluation actually faces.
  bumpEndingDiag(footPos >= EDGE_THRESHOLD ? "crisis_entered_spatial" : "crisis_entered_teleport");
  bumpEndingDiag(`crisis_entrypos_${diagPositionBucket(footPos)}`);
  bumpEndingDiag(`crisis_inittoe_${diagToeBucket(initialToePos)}`);
  bumpEndingDiag(`crisis_pressure_${diagPressureBucket(opponentPressure)}`);

  // 1.75D: escapeAngle derived from defender's facingAngle (rotation = pivoting at edge)
  const defender = crisisSide === "east" ? st.east : st.west;
  const escapeAngle = Math.abs(defender.facingAngle);

  // 1.75D: opponentPressureZ from attacker's lateral momentum
  const opponentPressureZ =
    crisisSide === "east" ? push.westLateralMomentum : push.eastLateralMomentum;

  // D13-SPIKE L7: dynamicCrisisPressure — pressure expressed in FORCE units
  // (the attacker's driving force, same dimensional family as the defender's
  // escapeForceAvailable) instead of the static tachiai momentum snapshot.
  // Magnitudes are similar in practice (momentum initializes to force), but
  // the escape evaluation becomes dimensionally honest when combined with
  // the L7 pivot-factor escape power in evaluateEscape.
  const pressureX = SPIKE.dynamicCrisisPressure
    ? crisisSide === "east"
      ? push.westForce
      : push.eastForce
    : opponentPressure;

  return {
    tag: "edge_crisis",
    crisis: {
      side: crisisSide,
      ticksInCrisis: 0,
      recoveryProbability: EDGE_CRISIS_RECOVERY_PROBABILITY,
      tawaraToePosition: initialToePos,
      tawaraBounceForce: tawaraBounceResistance(initialToePos),
      escapeAngle,
      escapeForceAvailable: crisisSide === "east" ? push.eastForce : push.westForce,
      opponentPressureX: pressureX,
      opponentPressureZ,
      escaped: false,
    },
    prev,
    savedPush: push,
    savedBelt: belt,
  };
}

export function tickEdgeCrisis(
  rng: SeededRNG,
  east: Rikishi,
  west: Rikishi,
  st: EngineStateV2,
  boutLog: BoutLogEntry[]
): { winner?: Side; kimarite?: KimariteId; escaped?: true } | undefined {
  if (st.phase.tag !== "edge_crisis") return undefined;

  const crisis = st.phase.crisis;
  const prev = st.phase.prev;
  crisis.ticksInCrisis++;

  // D13-SPIKE L8: multiTickEscape pivot evolution — the defender fights at
  // the rope: their facing angle develops during the stand (in push-origin
  // crises it is exactly zero at entry because facingAngle only ever evolves
  // in belt battles). Deterministic increment — no rng consumption. The pivot
  // rate scales with the defender's technique+speed, so craftier defenders
  // build escape power faster before the toe gives out.
  if (SPIKE.multiTickEscape) {
    const defenderBody = crisis.side === "east" ? st.east : st.west;
    const defenderR = crisis.side === "east" ? east : west;
    const pivotRate =
      ANGULAR_MAX_VELOCITY *
      SPIKE.pivotRateScale *
      (0.5 + (stat(defenderR, "technique") + stat(defenderR, "speed")) / 400);
    const sign = defenderBody.facingAngle < 0 ? -1 : 1;
    defenderBody.facingAngle += sign * pivotRate;
    crisis.escapeAngle = Math.abs(defenderBody.facingAngle);
  }

  // Update tawaraToePosition each tick using real opponent pressure (X + Z)
  const pressureIncrease =
    crisis.opponentPressureX * CRISIS_PRESSURE_MULTIPLIER +
    Math.abs(crisis.opponentPressureZ) * OPPONENT_PRESSURE_Z_MULTIPLIER;
  const escapeResistance = crisis.escapeForceAvailable * ESCAPE_RESISTANCE_MULTIPLIER;
  crisis.tawaraToePosition = Math.max(
    0,
    Math.min(TOE_POSITION_MAX, crisis.tawaraToePosition + pressureIncrease - escapeResistance)
  );

  const bounceForce = tawaraBounceResistance(crisis.tawaraToePosition);
  crisis.tawaraBounceForce = bounceForce;

  // When fully past tawara, no more recovery possible
  if (crisis.tawaraToePosition >= TOE_POSITION_FORCED_OUT) {
    return resolveForcedOut(rng, east, west, st, crisis, boutLog);
  }

  const { didEscape, controversial } = evaluateEscape(rng, east, west, st, crisis);

  // Log this crisis tick for narrative
  boutLog.push({
    phase: "edge_crisis",
    clock: st.tick * CLOCK_MULTIPLIER,
    data: {
      side: crisis.side,
      escaped: didEscape,
      tawaraToePosition: crisis.tawaraToePosition,
      escapeAngle: crisis.escapeAngle,
      opponentPressureZ: crisis.opponentPressureZ,
      tawaraBounceForce: bounceForce,
      ticksInCrisis: crisis.ticksInCrisis,
      controversial,
    },
  });

  if (didEscape) {
    bumpEndingDiag("crisis_escaped");
    // D13 measurement-only: terminal-type + crisis-length distribution.
    bumpEndingDiag("crisis_terminal_escape");
    bumpEndingDiag(crisis.ticksInCrisis >= 3 ? "crisis_len_3plus" : `crisis_len_${crisis.ticksInCrisis}`);
    restorePhaseAfterEscape(st, crisis, prev, boutLog);
    return { escaped: true };
  }

  // D13-SPIKE L8: multiTickEscape — a failed escape evaluation below the
  // forced-out threshold does NOT end the bout; the stand continues and the
  // toe/pivot race decides next tick. Default path is one-tick sudden death.
  if (SPIKE.multiTickEscape) {
    return undefined;
  }

  // Fighter failed to escape — classify the exit
  // D13 measurement-only: this is the one-tick sudden-death path — the bout
  // ends on a failed escape evaluation even below the forced-out threshold.
  bumpEndingDiag("crisis_terminal_suddendeath");
  bumpEndingDiag(crisis.ticksInCrisis >= 3 ? "crisis_len_3plus" : `crisis_len_${crisis.ticksInCrisis}`);
  const kimarite = classifyEdgeExitKimarite(crisis, st, rng);
  const winner: Side = crisis.side === "east" ? "west" : "east";
  return { winner, kimarite };
}

/** Forced-out resolution: injury roll (1.3), controversial-call log (1.7). */
function resolveForcedOut(
  rng: SeededRNG,
  east: Rikishi,
  west: Rikishi,
  st: EngineStateV2,
  crisis: EdgeCrisisState,
  boutLog: BoutLogEntry[]
): { winner: Side; kimarite: KimariteId } {
  const kimarite = classifyEdgeExitKimarite(crisis, st, rng);
  const winner: Side = crisis.side === "east" ? "west" : "east";

  // D13 measurement-only: genuine forced-out terminal — also fixes the
  // documented-but-never-bumped crisis_forced_out key so terminal types close.
  bumpEndingDiag("crisis_forced_out");
  bumpEndingDiag("crisis_terminal_forced");
  bumpEndingDiag(crisis.ticksInCrisis >= 3 ? "crisis_len_3plus" : `crisis_len_${crisis.ticksInCrisis}`);

  // Injury risk during bouts (1.3): high-pressure edge exits can cause injury
  const injuryRisk =
    (crisis.tawaraToePosition / TOE_POSITION_MAX) *
    (crisis.opponentPressureX + Math.abs(crisis.opponentPressureZ)) *
    EDGE_INJURY_RISK_MULT;
  if (injuryRisk > EDGE_INJURY_RISK_THRESHOLD && rng.next() < injuryRisk && !st.inBoutInjury) {
    const areas: InjuryBodyArea[] = ["knee", "ankle", "shoulder", "back", "wrist"];
    const area = areas[Math.floor(rng.next() * areas.length)];
    const severity: InjurySeverity =
      injuryRisk > EDGE_INJURY_SEVERITY_MODERATE ? "moderate" : "minor";
    const injuredId = crisis.side === "east" ? east.id : west.id;
    st.inBoutInjury = {
      rikishiId: injuredId,
      area,
      severity,
      triggerEvent: "edge_crisis_forced_out",
    };
    boutLog.push({
      phase: "bout_injury",
      clock: st.tick * CLOCK_MULTIPLIER,
      data: {
        rikishiId: injuredId,
        area,
        severity,
        triggerEvent: "edge_crisis_forced_out",
        injuryRisk,
      },
    });
  }

  // Mono-ii detection (1.7): close edge calls are controversial
  const controversial =
    crisis.tawaraToePosition < TOE_POSITION_FORCED_OUT * EDGE_CONTROVERSIAL_TOE_MULTIPLIER;
  boutLog.push({
    phase: "edge_crisis",
    clock: st.tick * CLOCK_MULTIPLIER,
    data: {
      side: crisis.side,
      escaped: false,
      tawaraToePosition: crisis.tawaraToePosition,
      escapeAngle: crisis.escapeAngle,
      opponentPressureZ: crisis.opponentPressureZ,
      forced: true,
      controversial,
    },
  });
  return { winner, kimarite };
}

/**
 * W P — body-type edge-finishing bonus (percent). The Takerufuji theory:
 * skinny calves/ankles can't drive a man over the tawara even after a strong
 * tachiai. Explicit profile field wins; a declared `bodyType` pins a fixed
 * value; otherwise derive from BMI — heavy-for-height frames keep more
 * drive-through authority, lanky frames bleed it.
 */
export function deriveEdgeFinishBonus(rikishi: Rikishi): number {
  const explicit = rikishi.combatProfile?.bodyTypeBehavior?.edgeFinishBonus;
  if (explicit !== undefined) return explicit;
  switch (rikishi.bodyType) {
    case "lanky":
      return -EDGE_FINISH_MAX_BONUS * 0.75;
    case "tower":
      return -EDGE_FINISH_MAX_BONUS / 3;
    case "compact":
      return EDGE_FINISH_MAX_BONUS / 3;
    case "barrel":
      return EDGE_FINISH_MAX_BONUS * 0.75;
    default:
      break;
  }
  const height = rikishi.height ?? 0;
  const weight = rikishi.weight ?? 0;
  if (height <= 0 || weight <= 0) return 0;
  const bmi = weight / (height / 100) ** 2;
  const raw = (bmi - EDGE_FINISH_BMI_PIVOT) * EDGE_FINISH_BONUS_SCALE;
  return Math.max(-EDGE_FINISH_MAX_BONUS, Math.min(EDGE_FINISH_MAX_BONUS, raw));
}

/**
 * Physics-driven escape evaluation (1.75D): angular authority projected along
 * escapeAngle vs opponent pressure, with seeded jitter as tie-breaker and
 * mono-ii detection for close calls (1.7).
 */
function evaluateEscape(
  rng: SeededRNG,
  east: Rikishi,
  west: Rikishi,
  st: EngineStateV2,
  crisis: EdgeCrisisState
): { didEscape: boolean; controversial: boolean } {
  const defender = crisis.side === "east" ? st.east : st.west;
  const defenderRikishi = crisis.side === "east" ? east : west;
  // Archetype-specific edge escape bonus (2.1): defensive wrestlers pivot better at the tawara
  const edgeEscapeBonus =
    (defenderRikishi.combatProfile?.archetypeBehavior?.edgeEscapeBonus ?? 0) / 100;
  // D13-SPIKE L7: dynamicCrisisPressure — escape power in FORCE units: the
  // defender's own driving force scaled by pivot quality (facing angle
  // normalized against the utchari pivot threshold), dimensionally comparable
  // to the attacker's pressure. Default path: raw angular power, which is
  // unit-mismatched against momentum-scale pressure (escape impossible).
  const angularEscapePower = SPIKE.dynamicCrisisPressure
    ? crisis.escapeForceAvailable *
      Math.min(1, Math.abs(defender.facingAngle) / UTCHARI_PIVOT_THRESHOLD) *
      (1 + edgeEscapeBonus)
    : Math.abs(defender.facingAngle) * ANGULAR_ESCAPE_POWER_SCALE * (1 + edgeEscapeBonus);
  // W P: the NON-crisis (attacker) side's body type decides how much pressure
  // actually converts into finishing force at the tawara — thin-legged frames
  // bleed pressure and let the defender slip out.
  const attackerRikishi = crisis.side === "east" ? west : east;
  const edgeFinishBonus = deriveEdgeFinishBonus(attackerRikishi) / 100;
  const totalPressure =
    (crisis.opponentPressureX + Math.abs(crisis.opponentPressureZ)) * (1 + edgeFinishBonus);
  const canEscape = angularEscapePower >= totalPressure;

  // Seeded jitter as tie-breaker when close
  const escapeMargin = angularEscapePower - totalPressure;
  // D13 measurement-only: production-scale escape-margin distribution — the
  // hard evidence for the unit mismatch (pressure 30-100 vs escape power <5).
  bumpEndingDiag(`crisis_margin_${diagMarginBucket(escapeMargin)}`);
  bumpEndingDiag(`crisis_escapepower_${diagPressureBucket(angularEscapePower)}`);
  const didEscape =
    canEscape &&
    (escapeMargin > ESCAPE_MARGIN_THRESHOLD ||
      rng.next() < ESCAPE_BASE_PROBABILITY + escapeMargin * ESCAPE_MARGIN_PROBABILITY_MULTIPLIER);

  // Mono-ii detection for close escape calls (1.7)
  const controversial =
    !didEscape &&
    Math.abs(escapeMargin) < ESCAPE_MARGIN_THRESHOLD * EDGE_CONTROVERSIAL_MARGIN_FACTOR;

  return { didEscape, controversial };
}

/** Tawara drama — restore the previous phase with absorbed momentum + utchari log. */
function restorePhaseAfterEscape(
  st: EngineStateV2,
  crisis: EdgeCrisisState,
  prev: "push_battle" | "belt_battle",
  boutLog: BoutLogEntry[]
): void {
  if (st.phase.tag !== "edge_crisis") return;
  if (prev === "belt_battle" && st.phase.savedBelt && st.phase.savedPush) {
    const restoredPush: PushBattleState = {
      ...st.phase.savedPush,
      eastMomentum: st.phase.savedPush.eastMomentum * EDGE_ESCAPE_MOMENTUM_RETENTION,
      westMomentum: st.phase.savedPush.westMomentum * EDGE_ESCAPE_MOMENTUM_RETENTION,
    };
    // D13-SPIKE L8 aftermath: an escape repositions the pair inward — the
    // defender pivots off the tawara and the attacker's forward drive carries
    // past, so the contest restarts inside the ring. Without this the
    // defender is still on the rope and the next battle tick instantly
    // re-enters crisis (the escape-accomplishes-nothing loop). The pair
    // translates together, preserving their separation vector.
    if (SPIKE.multiTickEscape) {
      const defenderInwardTarget = 1.8 * SPIKE.escapeRepositionScale;
      if (crisis.side === "east") {
        const shift = restoredPush.eastLeadFoot - defenderInwardTarget;
        restoredPush.eastLeadFoot -= shift;
        restoredPush.westLeadFoot -= shift;
      } else {
        const shift = restoredPush.westLeadFoot + defenderInwardTarget;
        restoredPush.westLeadFoot -= shift;
        restoredPush.eastLeadFoot -= shift;
      }
    }
    st.phase = { tag: "belt_battle", state: st.phase.savedBelt, push: restoredPush };
  } else if (st.phase.savedPush) {
    const restoredPush: PushBattleState = {
      ...st.phase.savedPush,
      eastMomentum: st.phase.savedPush.eastMomentum * EDGE_ESCAPE_MOMENTUM_RETENTION,
      westMomentum: st.phase.savedPush.westMomentum * EDGE_ESCAPE_MOMENTUM_RETENTION,
    };
    if (SPIKE.multiTickEscape) {
      const defenderInwardTarget = 1.8 * SPIKE.escapeRepositionScale;
      if (crisis.side === "east") {
        const shift = restoredPush.eastLeadFoot - defenderInwardTarget;
        restoredPush.eastLeadFoot -= shift;
        restoredPush.westLeadFoot -= shift;
      } else {
        const shift = restoredPush.westLeadFoot + defenderInwardTarget;
        restoredPush.westLeadFoot -= shift;
        restoredPush.eastLeadFoot -= shift;
      }
    }
    st.phase = { tag: "push_battle", state: restoredPush };
  }

  // High-angle pivot at edge = utchari classification on escape
  if (crisis.escapeAngle > UTCHARI_PIVOT_THRESHOLD) {
    boutLog.push({
      phase: "edge_crisis",
      data: { event: "utchari_pivot", side: crisis.side, escapeAngle: crisis.escapeAngle },
    });
  }
}
