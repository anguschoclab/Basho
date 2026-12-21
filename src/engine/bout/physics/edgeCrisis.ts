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
  YOBIMODOSHI_ANGLE_RATIO,
  YOBIMODOSHI_REVERSAL_SHARE,
  ANGULAR_MAX_VELOCITY,
  EDGE_PIVOT_RATE_SCALE,
  EDGE_PRESSURE_ESCALATION,
  EDGE_REVERSAL_MAX_SHARE,
  PIVOT_ANGLE_CAP,
  EDGE_ESCAPE_INWARD_POSITION,
  EDGE_ESCAPE_TICK_BASE,
  EDGE_ESCAPE_MARGIN_SCALE,
  EDGE_ESCAPE_TICK_CAP,
  EDGE_ESCAPE_COMPOSURE_BASE,
  EDGE_ESCAPE_COMPOSURE_SCALE,
  EDGE_INJURY_RISK_MULT,
  EDGE_INJURY_RISK_THRESHOLD,
  EDGE_INJURY_SEVERITY_MODERATE,
  EDGE_CONTROVERSIAL_TOE_MULTIPLIER,
  EDGE_FINISH_BMI_PIVOT,
  EDGE_FINISH_BONUS_SCALE,
  EDGE_FINISH_MAX_BONUS,
  EDGE_PIVOT_STAT_BASE,
  EDGE_PIVOT_STAT_DIVISOR,
  EDGE_DIGIN_STAT_BASE,
  EDGE_DIGIN_STAT_DIVISOR,
  EDGE_ESCAPE_POWER_BASE,
  EDGE_ESCAPE_POWER_PIVOT_SCALE,
  EDGE_FINISH_BONUS_SIGN_SHARE,
} from "@/constants/engine/physics";
import { EDGE_THRESHOLD } from "@/engine/types/combat-spatial";
import type {
  CombatPhase,
  EngineStateV2,
  PushBattleState,
  BeltBattleState,
  EdgeCrisisState,
} from "@/engine/types/combat-spatial";
import { classifyEdgeExitKimarite } from "@/engine/bout/boutSpatial";
import { stat } from "@/engine/bout/boutUtils";
import { accumulateBoutFatigue, fatigueForcePenalty, integrateForwardLean } from "@/engine/bout/physics/battleShared";
import {
  bumpEndingDiag,
  diagPositionBucket,
  diagToeBucket,
  diagPressureBucket,
  diagMarginBucket,
} from "@/engine/bout/boutEndingDiag";
import { CLOCK_MULTIPLIER, FORWARD_LEAN_RATE } from "@/constants/engine/physics";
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

  // Compute initial tawaraToePosition from how far foot is past edge threshold
  const footPos = crisisSide === "east" ? push.eastLeadFoot : Math.abs(push.westLeadFoot);
  const overage = Math.max(0, footPos - EDGE_THRESHOLD);
  const initialToePos = Math.min(TOE_POSITION_NORMALIZED_MAX, overage / TOE_OVERAGE_SCALE);

  // D13: rope pressure is expressed in FORCE units — the attacker's driving
  // force, dimensionally comparable to the defender's escapeForceAvailable —
  // replacing the static tachiai momentum snapshot that was unit-mismatched
  // against angular escape power (making escapes mathematically impossible).
  const pressureX = crisisSide === "east" ? push.westForce : push.eastForce;

  // D13 measurement-only: entry reason (spatial rope arrival vs torque
  // teleport), entry position/toe buckets, and the production-scale pressure
  // distribution the escape evaluation actually faces.
  bumpEndingDiag(footPos >= EDGE_THRESHOLD ? "crisis_entered_spatial" : "crisis_entered_teleport");
  bumpEndingDiag(`crisis_entrypos_${diagPositionBucket(footPos)}`);
  bumpEndingDiag(`crisis_inittoe_${diagToeBucket(initialToePos)}`);
  bumpEndingDiag(`crisis_pressure_${diagPressureBucket(pressureX)}`);

  // 1.75D: escapeAngle derived from defender's facingAngle (rotation = pivoting at edge)
  const defender = crisisSide === "east" ? st.east : st.west;
  const escapeAngle = Math.abs(defender.facingAngle);

  // 1.75D: opponentPressureZ from attacker's lateral momentum
  const opponentPressureZ =
    crisisSide === "east" ? push.westLateralMomentum : push.eastLateralMomentum;

  return {
    tag: "edge_crisis",
    crisis: {
      side: crisisSide,
      ticksInCrisis: 0,
      tawaraToePosition: initialToePos,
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

  // ── D13 multi-tick rope phase ────────────────────────────────────────────
  // The crisis is a continuous rope battle between two clocks: the attacker's
  // drive pushing the defender's toe over the bales, and the defender's pivot
  // developing toward an escape or reversal. No sub-threshold sudden death —
  // a failed escape evaluation never ends the bout; only the genuine
  // forced-out crossing does.

  // The rope stand is maximal exertion — both fighters fatigue per tick.
  accumulateBoutFatigue(st, east, west);

  const defenderBody = crisis.side === "east" ? st.east : st.west;
  const defenderR = crisis.side === "east" ? east : west;
  const attackerR = crisis.side === "east" ? west : east;
  const attackerBody = crisis.side === "east" ? st.west : st.east;

  // Pivot evolution — the defender fights to turn their body at the rope (in
  // push-origin crises the facing angle is exactly zero at entry because it
  // only ever evolves in belt battles). Explosive committed movement scaled
  // by technique/balance composure; capped at full rotation. Deterministic —
  // no rng consumption.
  const pivotRate =
    ANGULAR_MAX_VELOCITY *
    EDGE_PIVOT_RATE_SCALE *
    (EDGE_PIVOT_STAT_BASE + (stat(defenderR, "technique") + stat(defenderR, "balance")) / EDGE_PIVOT_STAT_DIVISOR);
  const pivotSign = defenderBody.facingAngle < 0 ? -1 : 1;
  defenderBody.facingAngle = Math.max(
    -PIVOT_ANGLE_CAP,
    Math.min(PIVOT_ANGLE_CAP, defenderBody.facingAngle + pivotSign * pivotRate)
  );
  crisis.escapeAngle = Math.abs(defenderBody.facingAngle);

  // Rope race: attacker drive vs defender dig-in. Both forces are fatigue-
  // adjusted live; the attacker leans in harder as the stand continues
  // (escalation), which bounds even exact force-parity stands without a
  // hardcoded tick cap. Dig-in quality is the defender's balance+mentality —
  // the rope dig-in is where composure physically matters.
  const attackerPressure =
    crisis.opponentPressureX *
    fatigueForcePenalty(attackerR, attackerBody.boutFatigue) *
    (1 + EDGE_PRESSURE_ESCALATION * (crisis.ticksInCrisis - 1));
  const defenderForce =
    crisis.escapeForceAvailable * fatigueForcePenalty(defenderR, defenderBody.boutFatigue);
  const digInQuality = EDGE_DIGIN_STAT_BASE + (stat(defenderR, "balance") + stat(defenderR, "mental")) / EDGE_DIGIN_STAT_DIVISOR;

  const pressureIncrease =
    attackerPressure * CRISIS_PRESSURE_MULTIPLIER +
    Math.abs(crisis.opponentPressureZ) * OPPONENT_PRESSURE_Z_MULTIPLIER;

  // forwardLean substrate: the defender is physically hinged backward over the
  // tawara under attacker pressure — backward lean proportional to the pressure
  // margin, attacker mirroring forward. v1 provisional scale, no consumers yet.
  {
    const leanDelta = attackerPressure * FORWARD_LEAN_RATE * 10;
    const defenderIsEast = crisis.side === "east";
    integrateForwardLean(
      st,
      defenderIsEast ? -leanDelta : leanDelta,
      defenderIsEast ? leanDelta : -leanDelta
    );
  }
  const escapeResistance = defenderForce * ESCAPE_RESISTANCE_MULTIPLIER * digInQuality;
  crisis.tawaraToePosition = Math.max(
    0,
    Math.min(TOE_POSITION_MAX, crisis.tawaraToePosition + pressureIncrease - escapeResistance)
  );


  // When fully past tawara, no more recovery possible
  if (crisis.tawaraToePosition >= TOE_POSITION_FORCED_OUT) {
    return resolveForcedOut(rng, east, west, st, crisis, boutLog, {
      attackerPressure,
      defenderForce,
    });
  }

  const { didEscape, controversial } = evaluateEscape(rng, east, west, st, crisis, defenderForce, attackerPressure);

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
      ticksInCrisis: crisis.ticksInCrisis,
      controversial,
    },
  });

  if (didEscape) {
    // High-angle pivot with a developed rotation can convert the escape into
    // a genuine reversal — the pivot throw (utchari) uses the attacker's own
    // forward drive against them. Technique governs the conversion share.
    if (
      crisis.escapeAngle >= UTCHARI_PIVOT_THRESHOLD &&
      rng.next() < (stat(defenderR, "technique") / 100) * EDGE_REVERSAL_MAX_SHARE
    ) {
      bumpEndingDiag("crisis_terminal_reversal");
      bumpEndingDiag(crisis.ticksInCrisis >= 3 ? "crisis_len_3plus" : `crisis_len_${crisis.ticksInCrisis}`);
      // yobimodoshi split: the extreme-angle tail of reversals is physically
      // the pull-back — the attacker's drive has carried them so deep past the
      // defender that the pivot doesn't even need the backward arch; the
      // defender simply rides the overcommit and hauls them around. Moderate
      // pivot angles remain the classic utchari arch-throw.
      const isYobimodoshi =
        crisis.escapeAngle >= UTCHARI_PIVOT_THRESHOLD * YOBIMODOSHI_ANGLE_RATIO &&
        rng.next() < YOBIMODOSHI_REVERSAL_SHARE;
      const kimarite = isYobimodoshi ? "yobimodoshi" : "utchari";
      boutLog.push({
        phase: "edge_crisis",
        clock: st.tick * CLOCK_MULTIPLIER,
        data: {
          event: "utchari_pivot",
          side: crisis.side,
          escapeAngle: crisis.escapeAngle,
          ticksInCrisis: crisis.ticksInCrisis,
          reversal: true,
        },
      });
      return { winner: crisis.side, kimarite };
    }
    bumpEndingDiag("crisis_escaped");
    bumpEndingDiag("crisis_terminal_escape");
    bumpEndingDiag(crisis.ticksInCrisis >= 3 ? "crisis_len_3plus" : `crisis_len_${crisis.ticksInCrisis}`);
    restorePhaseAfterEscape(st, crisis, prev, boutLog);
    return { escaped: true };
  }

  // Failed escape evaluation — the stand continues; the toe/pivot race
  // decides next tick. No sudden death below the forced-out threshold.
  return undefined;
}

/** Forced-out resolution: injury roll (1.3), controversial-call log (1.7). */
function resolveForcedOut(
  rng: SeededRNG,
  east: Rikishi,
  west: Rikishi,
  st: EngineStateV2,
  crisis: EdgeCrisisState,
  boutLog: BoutLogEntry[],
  terminalForces: { attackerPressure: number; defenderForce: number }
): { winner: Side; kimarite: KimariteId } {
  const kimarite = classifyEdgeExitKimarite(crisis, st, rng, east, west);
  const winner: Side = crisis.side === "east" ? "west" : "east";

  // D13 measurement-only: genuine forced-out terminal — also fixes the
  // documented-but-never-bumped crisis_forced_out key so terminal types close.
  bumpEndingDiag("crisis_forced_out");
  bumpEndingDiag("crisis_terminal_forced");
  bumpEndingDiag(crisis.ticksInCrisis >= 3 ? "crisis_len_3plus" : `crisis_len_${crisis.ticksInCrisis}`);

  // Injury risk during bouts (1.3): violent forced-outs can cause injury.
  // D13 recalibration — the legacy formula multiplied a force-scale pressure
  // by 0.001 against a 0.15 gate and was mathematically dead (max ~0.11).
  // The physical violence signal is the terminal OVERMATCH: how completely
  // the attacker's live drive overwhelms the defender's dig-in at the moment
  // the crossing happens. Parity grind-outs are controlled exits and rarely
  // injure; rag-doll walkouts are where knees and ankles go.
  const overmatch = Math.max(
    0,
    (terminalForces.attackerPressure - terminalForces.defenderForce) /
      Math.max(terminalForces.attackerPressure, terminalForces.defenderForce, 1)
  );
  const injuryRisk =
    (crisis.tawaraToePosition / TOE_POSITION_MAX) * overmatch * EDGE_INJURY_RISK_MULT;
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
      ticksInCrisis: crisis.ticksInCrisis,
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
      return -EDGE_FINISH_MAX_BONUS * EDGE_FINISH_BONUS_SIGN_SHARE;
    case "tower":
      return -EDGE_FINISH_MAX_BONUS / 3;
    case "compact":
      return EDGE_FINISH_MAX_BONUS / 3;
    case "barrel":
      return EDGE_FINISH_MAX_BONUS * EDGE_FINISH_BONUS_SIGN_SHARE;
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
  crisis: EdgeCrisisState,
  defenderForce: number,
  attackerPressure: number
): { didEscape: boolean; controversial: boolean } {
  const defender = crisis.side === "east" ? st.east : st.west;
  const defenderRikishi = crisis.side === "east" ? east : west;
  // Archetype-specific edge escape bonus (2.1): defensive wrestlers pivot better at the tawara
  const edgeEscapeBonus =
    (defenderRikishi.combatProfile?.archetypeBehavior?.edgeEscapeBonus ?? 0) / 100;
  // D13: the rope escape is angular redirection, not force opposition — the
  // pivot leverages the attacker's own forward drive, so a developed pivot
  // amplifies the defender’s effective escape force beyond their nominal
  // strength (0.5x digging-in at zero pivot up to 1.2x at full rotation).
  // This is what lets a smaller skilled defender slip a stronger attacker's
  // drive — the physical essence of tawara drama. Both sides are force-scale,
  // fatigue-adjusted live values: dimensionally honest unlike the legacy
  // momentum-vs-angular mismatch that made escapes mathematically impossible.
  const pivotFactor = Math.min(1, Math.abs(defender.facingAngle) / UTCHARI_PIVOT_THRESHOLD);
  const angularEscapePower =
    defenderForce * (EDGE_ESCAPE_POWER_BASE + EDGE_ESCAPE_POWER_PIVOT_SCALE * pivotFactor) * (1 + edgeEscapeBonus);
  // W P: the NON-crisis (attacker) side's body type decides how much pressure
  // actually converts into finishing force at the tawara — thin-legged frames
  // bleed pressure and let the defender slip out.
  const attackerRikishi = crisis.side === "east" ? west : east;
  const edgeFinishBonus = deriveEdgeFinishBonus(attackerRikishi) / 100;
  const totalPressure =
    (attackerPressure + Math.abs(crisis.opponentPressureZ)) * (1 + edgeFinishBonus);

  // D13 per-tick escape contest: even a fully developed pivot is not
  // automatic — the attacker reads and re-wraps, and the defender must time
  // the spin against the drive. Probability per tick scales with pivot
  // completeness and the dimensionless force margin ratio, capped below
  // certainty so the rope phase stays a contest rather than a gate. A
  // massively overmatched defender (negative margin ratio) rarely escapes;
  // at force parity with a developed pivot the chance is real but contested.
  const escapeMargin = angularEscapePower - totalPressure;
  bumpEndingDiag(`crisis_margin_${diagMarginBucket(escapeMargin)}`);
  bumpEndingDiag(`crisis_escapepower_${diagPressureBucket(angularEscapePower)}`);
  const marginRatio = escapeMargin / Math.max(totalPressure, 1);
  const composureFactor =
    EDGE_ESCAPE_COMPOSURE_BASE +
    ((stat(defenderRikishi, "technique") + stat(defenderRikishi, "mental")) / 200) * EDGE_ESCAPE_COMPOSURE_SCALE;
  const perTickProbability = Math.min(
    EDGE_ESCAPE_TICK_CAP,
    pivotFactor *
      composureFactor *
      Math.max(0, EDGE_ESCAPE_TICK_BASE + marginRatio * EDGE_ESCAPE_MARGIN_SCALE)
  );
  // No hard force gate: the pivot leverages the attacker's own drive, so even
  // an overmatched defender keeps a small nonzero chance once rotation
  // develops — that is exactly the utchari/reversal pathway. Deeply negative
  // margins clamp the probability to zero naturally.
  const didEscape = rng.next() < perTickProbability;

  // D13: controversy is terminal-only. A failed intermediate escape attempt
  // decides nothing — review semantics attach exclusively to the terminal
  // forced-out entry (computed in resolveForcedOut), never to struggle ticks.
  const controversial = false;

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

  // D13 escape aftermath: an escape repositions the pair inward — the
  // defender pivots off the tawara and the attacker's forward drive carries
  // past, so the contest restarts inside the ring. Without this the defender
  // is still on the rope and the next battle tick instantly re-enters crisis
  // (the escape-accomplishes-nothing loop measured in the D13 spike). The
  // pair translates together, preserving their separation vector.
  const repositionInward = (restoredPush: PushBattleState): void => {
    const defenderInwardTarget = EDGE_ESCAPE_INWARD_POSITION;
    if (crisis.side === "east") {
      const shift = restoredPush.eastLeadFoot - defenderInwardTarget;
      restoredPush.eastLeadFoot -= shift;
      restoredPush.westLeadFoot -= shift;
    } else {
      const shift = restoredPush.westLeadFoot + defenderInwardTarget;
      restoredPush.westLeadFoot -= shift;
      restoredPush.eastLeadFoot -= shift;
    }
  };

  if (prev === "belt_battle" && st.phase.savedBelt && st.phase.savedPush) {
    const restoredPush: PushBattleState = {
      ...st.phase.savedPush,
      eastMomentum: st.phase.savedPush.eastMomentum * EDGE_ESCAPE_MOMENTUM_RETENTION,
      westMomentum: st.phase.savedPush.westMomentum * EDGE_ESCAPE_MOMENTUM_RETENTION,
    };
    repositionInward(restoredPush);
    st.phase = { tag: "belt_battle", state: st.phase.savedBelt, push: restoredPush };
  } else if (st.phase.savedPush) {
    const restoredPush: PushBattleState = {
      ...st.phase.savedPush,
      eastMomentum: st.phase.savedPush.eastMomentum * EDGE_ESCAPE_MOMENTUM_RETENTION,
      westMomentum: st.phase.savedPush.westMomentum * EDGE_ESCAPE_MOMENTUM_RETENTION,
    };
    repositionInward(restoredPush);
    st.phase = { tag: "push_battle", state: restoredPush };
  }

  // High-angle pivot at edge — narrative marker for the escape pivot.
  if (crisis.escapeAngle > UTCHARI_PIVOT_THRESHOLD) {
    boutLog.push({
      phase: "edge_crisis",
      data: { event: "utchari_pivot", side: crisis.side, escapeAngle: crisis.escapeAngle },
    });
  }
}
