import { SeededRNG } from "@/engine/core/rng";
/**
 * boutSpatial.ts — spatial/physical model for bout physics (V2 engine).
 *
 * Pure geometry and classification helpers: body initialization on the dohyo,
 * fall/edge classification for kimarite resolution, tawara bounce resistance,
 * and grip-class derivation. All positions are in engine spatial units defined
 * by `constants/engine/physics.ts` — no RNG, no world mutation.
 */
import type { Rikishi } from "@/engine/types/rikishi";
import type { Side } from "@/engine/types/banzuke";
import type { KimariteId } from "@/engine/types/combat";
import { SHIKIRISEN_OFFSET } from "@/engine/types/combat-spatial";
import type {
  PhysicalBody,
  HandGrip,
  GripClass,
  PushBattleState,
  BeltBattleState,
  EdgeCrisisState,
  EngineStateV2,
} from "@/engine/types/combat-spatial";
import { stat } from "@/engine/bout/boutUtils";
import { bumpEndingDiag } from "@/engine/bout/boutEndingDiag";
import {
  classifyPushFallKimarite,
  classifyBeltFallKimariteV2,
  classifyBeltExitKimarite,
  classifyPushExitKimarite,
} from "@/engine/bout/terminalKimarite";
import {
  MASS_BASE_OFFSET,
  MASS_WEIGHT_MULTIPLIER,
  DEFAULT_WEIGHT_STAT,
  DEFAULT_HEIGHT_STAT,
  HEIGHT_TO_METERS,
  COG_HEIGHT_FRACTION,
  BASE_FOOT_SPREAD,
  FOOT_SPREAD_BALANCE_VARIATION,
  ARM_REACH_DEEP_THRESHOLD,
  MOMENTUM_THRESHOLD_OSHITAOSHI,
  VELOCITY_EDGE_EXIT_THRESHOLD,
  OKURIDASHI_PRESSURE_Z_THRESHOLD,
  OKURITAOSHI_PRESSURE_Z_THRESHOLD,
  BOUT_FATIGUE_INSTABILITY_FACTOR,
  EDGE_DESPERATION_FOOT_THRESHOLD,
} from "@/constants/engine/physics";
import {
  KIMARITE_POWER_TIER_HIGH,
  TSURIDASHI_WEIGHT_DOMINANCE,
  TSURIDASHI_EXIT_TABLE_BOOST,
  TSURIDASHI_EXIT_GATE,
} from "@/constants/engine/kimarite";

export function initPhysicalBody(rikishi: Rikishi, side: Side): PhysicalBody {
  const x = side === "east" ? SHIKIRISEN_OFFSET : -SHIKIRISEN_OFFSET;
  const facingAngle = 0; // 1.75D: neutral facing; rotation comes from torque, not initial bias
  const mass =
    MASS_BASE_OFFSET + stat(rikishi, "weight", DEFAULT_WEIGHT_STAT) * MASS_WEIGHT_MULTIPLIER;
  const cogHeight =
    stat(rikishi, "height", DEFAULT_HEIGHT_STAT) * HEIGHT_TO_METERS * COG_HEIGHT_FRACTION;
  const footSpread =
    BASE_FOOT_SPREAD + (stat(rikishi, "balance") / 100) * FOOT_SPREAD_BALANCE_VARIATION;

  return {
    x,
    z: 0,
    facingAngle,
    mass,
    cogHeight,
    cogOffset: 0,
    forwardLean: 0,
    stepPhase: 0,
    stepParity: 0,
    stepLastX: null,
    footSpread,
    leadingFootX: x,
    velocityX: 0,
    velocityZ: 0,
    isFalling: false,
    boutFatigue: 0,
  };
}

/**
 * The center-of-gravity offset beyond which a body is falling. Accumulated
 * bout fatigue erodes effective foot spread, so a long duel converges to a
 * fall instead of grinding to the tick cap. This is THE fall predicate —
 * isBodyFalling and the hiwaza collapse test share it so the two can never
 * diverge (the divergence defect class: a fatigue-eroded victim falls below
 * the raw-spread threshold, and any classifier keyed on the raw spread
 * structurally filters out exactly the exhaustion population).
 */
/** Fraction of body weight carried by the leading leg, derived analytically
 * from signed lean geometry: static equilibrium places the center of pressure
 * under the cog, so load interpolates linearly across the foot spread — 0.5
 * upright, 1.0 at the forward falling edge, 0.0 at the backward edge. No free
 * parameters; the raw spread (not the fatigue-eroded fall threshold) is the
 * instantaneous biomechanical geometry. */
export function leadLegLoad(body: PhysicalBody): number {
  if (body.footSpread <= 0) return 0.5;
  return Math.max(0, Math.min(1, 0.5 + body.forwardLean / body.footSpread));
}

export function fallThresholdOffset(body: PhysicalBody): number {
  const effectiveSpread =
    body.footSpread / (1 + body.boutFatigue * BOUT_FATIGUE_INSTABILITY_FACTOR);
  return effectiveSpread / 2;
}

export function isBodyFalling(body: PhysicalBody): boolean {
  return Math.abs(body.cogOffset) > fallThresholdOffset(body);
}


export function deriveGripClass(left: HandGrip | null, right: HandGrip | null): GripClass {
  const insideCount = (left?.isInside ? 1 : 0) + (right?.isInside ? 1 : 0);

  // Both arms inside = morozashi (most dominant grip)
  if (insideCount === 2) return "morozashi";
  // One arm inside: deep reach = uwate (dominant inside), shallow = shitate (weaker inside)
  if (insideCount === 1) {
    const insideGrip = left?.isInside ? left : right;
    return (insideGrip?.armReach ?? 0) > ARM_REACH_DEEP_THRESHOLD ? "uwate" : "shitate";
  }
  if (left || right) return "outside";
  return "none";
}

export function classifyFallKimarite(
  push: PushBattleState,
  _st: EngineStateV2,
  fallenSide: Side,
  rng: SeededRNG
): KimariteId {
  // Push-side collapse → contextual weighted draw over the pulldown family.
  // Loser overcommitting (high own momentum at the fall) biases toward the
  // momentum-capture techniques (hatakikomi, hikiotoshi, tsukiotoshi).
  const momentum = fallenSide === "east" ? push.eastMomentum : push.westMomentum;
  return classifyPushFallKimarite(rng, {
    loserOvercommitted: momentum > MOMENTUM_THRESHOLD_OSHITAOSHI,
  });
}

export function classifyBeltFallKimarite(
  belt: BeltBattleState,
  st: EngineStateV2,
  fallenSide: Side,
  rng: SeededRNG
): KimariteId {
  const winnerSide = fallenSide === "east" ? "west" : "east";
  const winnerGrip = fallenSide === "east" ? belt.westGripClass : belt.eastGripClass;
  const winnerBody = winnerSide === "east" ? st.east : st.west;

  // D13 desperation split, by physical cause:
  // - postureDesperate: the winner is off-balance/near-falling themselves —
  //   unlocks the sorite unicorns (backward-bending throws), a posture
  //   phenomenon with no rope requirement.
  // - edgeDesperate: the winner is backing over the tawara themselves —
  //   unlocks the reversal tail (utchari, yobimodoshi, ushiromotare), which
  //   is physically edge-bound. The legacy unified gate opened at 2.275m —
  //   mid-ring — admitting rope drama with no rope involvement.
  const postureDesperate = Math.abs(winnerBody.cogOffset) > winnerBody.footSpread / 3;
  const edgeDesperate = Math.abs(winnerBody.leadingFootX) >= EDGE_DESPERATION_FOOT_THRESHOLD;

  return classifyBeltFallKimariteV2(rng, winnerGrip, {
    edgeDesperate,
    postureDesperate,
  });
}

export function classifyEdgeExitKimarite(
  crisis: EdgeCrisisState,
  st: EngineStateV2,
  rng: SeededRNG,
  east?: Rikishi,
  west?: Rikishi
): KimariteId {
  // Called when the fighter FAILS to escape.
  // 1.75D: classify using escapeAngle, opponentPressureZ, and lateral offset.
  const fromBelt = st.phase.tag === "edge_crisis" && st.phase.prev === "belt_battle";
  const crisisSide = crisis.side;
  const defenderSide = crisisSide === "east" ? "west" : "east";
  const defenderBody = defenderSide === "east" ? st.east : st.west;
  // Winner grip for arm-lock keying of the exit table: the winner is the
  // non-crisis side (crisis.side is the victim failing their escape — see the
  // forced-out terminal's winner computation); grip classes survive in the
  // crisis's saved belt state.
  const winnerSideForGrip = crisisSide === "east" ? "west" : "east";
  const savedBelt = st.phase.tag === "edge_crisis" ? st.phase.savedBelt : undefined;
  const winnerGrip = savedBelt
    ? winnerSideForGrip === "east"
      ? savedBelt.eastGripClass
      : savedBelt.westGripClass
    : undefined;

  // D13-residuals measurement-only: victim outward-velocity census at the
  // decisive exit — sizes the WS2 retreat-geometry thresholds for the okuri-
  // family. Sign of velocityX is side-dependent; magnitude is the census.
  {
    const v = Math.abs(defenderBody.velocityX);
    const bucket = v < 0.05 ? "zero" : v < 0.5 ? "low" : v < 1.5 ? "mid" : "high";
    bumpEndingDiag(`exitvel_${fromBelt ? "belt" : "push"}_${bucket}`);
  }

  // D18 measurement-only: lock-establishment census at the decisive belt
  // exit — decides whether terminal-table keying (the D18.3 slice) has a
  // real signal to key on. If exits with genuinely-established inside locks
  // are rare, the terminal path is a negligible production channel and the
  // mechanism work concentrates on midfight selection; if common, the flat
  // kimedashi exit mult is measurably mis-keyed in exactly the states the
  // lock signature discriminates.
  if (fromBelt && savedBelt) {
    const wHands =
      winnerSideForGrip === "east"
        ? [savedBelt.eastLeft, savedBelt.eastRight]
        : [savedBelt.westLeft, savedBelt.westRight];
    const present = wHands.filter((h): h is NonNullable<typeof h> => h !== null);
    const insideCount = present.filter((h) => h.isInside).length;
    const depth =
      winnerSideForGrip === "east" ? savedBelt.eastDepth : savedBelt.westDepth;
    bumpEndingDiag(`d18exit_lock_${depth}_i${insideCount}`);
    const victimLean = crisisSide === "east" ? st.east.forwardLean : st.west.forwardLean;
    const lBucket = victimLean < -0.08 ? "arched" : victimLean < 0.02 ? "upright" : "forward";
    bumpEndingDiag(`d18exit_vlean_${lBucket}`);
  }

  // D13: no utchari here — this function classifies how the ATTACKER won
  // (the defender failed their stand). The legacy branch inverted the
  // meaning: a failed high-angle defensive stand was labeled with the
  // defender's reversal technique. Genuine utchari is the defender WINNING
  // by pivot throw and arrives through the reversal path in tickEdgeCrisis.

  // okuridashi: defender beat the attacker to the edge — rear-position
  // pressure plus the defender still moving outward under their own drive.
  if (
    Math.abs(crisis.opponentPressureZ) > OKURIDASHI_PRESSURE_Z_THRESHOLD &&
    Math.abs(defenderBody.velocityX) > VELOCITY_EDGE_EXIT_THRESHOLD
  ) {
    return "okuridashi";
  }

  // okuritaoshi: belt-driven exit with the attacker carrying lateral angle.
  if (fromBelt && Math.abs(crisis.opponentPressureZ) > OKURITAOSHI_PRESSURE_Z_THRESHOLD) {
    return "okuritaoshi";
  }

  // tsuridashi/okuritsuridashi contextual production: the lift-out is the
  // physically expected finish when an extreme weight+power mismatch ends in
  // a belt-grip rope exit — the stronger fighter simply picks the victim up
  // and carries them over. The frequency-weighted table alone dilutes these
  // to noise (target 0.1% vs yorikiri's 30%) even when the signature is exact,
  // so the mismatch boosts their table multipliers into competitiveness.
  if (fromBelt && east && west) {
    const attacker = crisisSide === "east" ? west : east;
    const defender = crisisSide === "east" ? east : west;
    const weightMargin = (attacker.stats?.weight ?? 0) - (defender.stats?.weight ?? 0);
    if (
      weightMargin >= TSURIDASHI_WEIGHT_DOMINANCE &&
      (attacker.stats?.power ?? 0) >= KIMARITE_POWER_TIER_HIGH &&
      rng.next() < TSURIDASHI_EXIT_GATE
    ) {
      const boost = new Map<string, number>([
        ["tsuridashi", TSURIDASHI_EXIT_TABLE_BOOST],
      ]);
      return classifyBeltExitKimarite(rng, winnerGrip, boost);
    }
  }

  // Remaining exits → weighted draw over the contextually-plausible endings
  // (yorikiri-dominant for belt exits, oshidashi/tsukidashi for push exits),
  // weights proportional to real-world makuuchi shares.
  return fromBelt ? classifyBeltExitKimarite(rng, winnerGrip) : classifyPushExitKimarite(rng);
}
