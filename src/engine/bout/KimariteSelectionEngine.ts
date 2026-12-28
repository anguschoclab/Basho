import type { Rikishi } from "@/engine/types/rikishi";
import type { Division } from "@/engine/types/banzuke";
import type {
  SpatialBoutContext,
  KimariteAttempt,
  EngineStateV2,
} from "@/engine/types/combat-spatial";
import type { KimariteId } from "@/engine/types/combat";
import { KIMARITE_STRATEGIES } from "@/engine/bout/kimarite/kimariteStrategies";
import { getKimarite } from "@/engine/bout/kimarite/kimariteRegistry";
import { KIMARITE_FREQUENCY_TARGETS } from "@/constants/engine/kimariteFrequencies";
import { TAWARA_RADIUS } from "@/engine/types/combat-spatial";
import { getTacticProfile } from "@/engine/bout/tacticProfiles";
import { SeededRNG } from "@/engine/core/rng";
import { bumpEndingDiag } from "@/engine/bout/boutEndingDiag";
import { stat } from "@/engine/bout/boutUtils";
import {
  MOMENTUM_CAPTURE_FAMILY,
  MOMENTUM_CAPTURE_GRADUATION_FLOOR,
  MOMENTUM_CAPTURE_GRADUATION_FULL,
  MOMENTUM_CAPTURE_MIN_SCALE,
  MOMENTUM_CAPTURE_BALANCE_RESISTANCE,
  MOMENTUM_CAPTURE_STAT_RESISTANCE,
  OSHITAOSHI_WINDOW_LEAN_BALANCE,
  OSHITAOSHI_LEAN_GRADUATION_MIN_SCALE,
  OSHITAOSHI_LEAN_GRADUATION_FULL_COG,
} from "@/constants/engine/kimarite";
import { KIMARITE_BALANCE_BASE, KIMARITE_BALANCE_COG_SCALE } from "@/constants/engine/kimarite";
import {
  KIMARITE_NAGE_HINERI_BOOST,
  KIMARITE_KIHON_PENALTY,
  KIMARITE_KIHON_DEFENSE_BOOST,
  KIMARITE_OFF_AXIS_PENALTY,
  KIMARITE_TONE_MATCH_BOOST,
  KIMARITE_FAVORITE_BOOST,
  KIMARITE_SUCCESS_MIN,
  KIMARITE_SUCCESS_MAX,
  KIMARITE_SUCCESS_BASE_SCALE,
  KIMARITE_MAKUUCHI_BOOST,
  KIMARITE_LOWER_DIVISION_PENALTY,
  KIMARITE_FAVORITE_SUCCESS_BOOST,
  KIMARITE_SUCCESS_HARD_MIN,
  ARCHETYPE_FAMILY_BIAS,
  GRIP_ADVANTAGE_THRESHOLD,
  GRIP_ADVANTAGE_WEIGHT,
  GRIP_ADVANTAGE_CAP,
  LOW_BALANCE_THRESHOLD,
  LOW_TECHNIQUE_THRESHOLD,
  SPEED_LOW_BALANCE_BOOST,
  PUSH_LOW_TECH_BOOST,
  DEFAULT_DIFFICULTY,
  DIFFICULTY_SCALE,
  KIMARITE_MIDFIGHT_ATTEMPT_RATE,
  KIMARITE_FREQUENCY_WEIGHT_SCALE,
  KIMARITE_DEFAULT_STAT,
  KIMEDASHI_LOCK_FORMATION_THRESHOLD,
} from "@/constants/engine/kimarite";
import { ARM_LOCK_CAP } from "@/constants/engine/physics";

type KimariteMeta = { tone: string; drift: Record<string, number> };
type SideTactics = import("@/engine/bout/boutUtils").SideTactics;
type KimariteStrategy = (typeof KIMARITE_STRATEGIES)[number];

/**
 * Strategy weights: real-share base * division * meta * specialization.
 * Base weight is the technique's real-world makuuchi share — the raw
 * strategy `weight` field is retained for ordering/metadata but no
 * longer drives selection, which is what drifts the simulated
 * distribution toward real life.
 */
function weightStrategies(
  applicable: KimariteStrategy[],
  attacker: Rikishi,
  defender: Rikishi,
  side: "east" | "west",
  st: EngineStateV2,
  ctx: SpatialBoutContext,
  division: Division | undefined,
  effectiveMeta: KimariteMeta,
  tactics?: SideTactics
): { weighted: { strategy: KimariteStrategy; weight: number }[]; totalWeight: number } {
  let totalWeight = 0;
  const weighted = applicable.map((s) => {
    let weight = (KIMARITE_FREQUENCY_TARGETS[s.id] ?? 0) * KIMARITE_FREQUENCY_WEIGHT_SCALE;
    if (weight <= 0) return { strategy: s, weight: 0 };

    // Division Biases (E2)
    if (division === "makuuchi") {
      if (s.category === "nage" || s.category === "hineri") weight *= KIMARITE_NAGE_HINERI_BOOST;
      if (s.category === "kihon") weight *= KIMARITE_KIHON_PENALTY;
    } else if (division === "jonokuchi" || division === "jonidan") {
      if (s.category === "kihon") weight *= KIMARITE_KIHON_DEFENSE_BOOST;
      if (s.category === "nage" || s.category === "hineri" || s.category === "sori")
        weight *= KIMARITE_OFF_AXIS_PENALTY;
    }

    // Meta Drift (E5)
    const drift = effectiveMeta.drift[s.id] || 1.0;
    weight *= drift;

    // Era Tone Category Bonuses (P2 Extension)
    const registryEntry = getKimarite(s.id);
    const tacticalFamily = registryEntry?.tacticalFamily;

    if (effectiveMeta.tone === "explosive" && tacticalFamily === "push")
      weight *= KIMARITE_TONE_MATCH_BOOST;
    if (effectiveMeta.tone === "classic" && tacticalFamily === "belt")
      weight *= KIMARITE_TONE_MATCH_BOOST;
    if (effectiveMeta.tone === "technical" && tacticalFamily === "speed")
      weight *= KIMARITE_TONE_MATCH_BOOST;
    if (effectiveMeta.tone === "defensive" && tacticalFamily === "trick")
      weight *= KIMARITE_TONE_MATCH_BOOST;

    // Tactic-driven kimarite family bias — the attacker's own resolved
    // tactic biases which family of techniques they attempt.
    const attackerTactic = side === "east" ? tactics?.east : tactics?.west;
    if (attackerTactic && tacticalFamily) {
      const bias = getTacticProfile(attackerTactic).kimariteWeightBias[tacticalFamily];
      if (bias) weight *= bias;
    }

    // Rikishi Specialization (Favored Moves)
    if (attacker.favoredKimarite?.includes(s.id as KimariteId)) {
      weight *= KIMARITE_FAVORITE_BOOST;
    }

    // Archetype-based kimarite bias (8.3): archetype aligns with tactical family
    const archetype = attacker.combatProfile?.archetype;
    if (archetype && tacticalFamily) {
      const familyBias = ARCHETYPE_FAMILY_BIAS[archetype]?.[tacticalFamily];
      if (familyBias) weight *= familyBias;
    }

    // Grip state weight (8.3): boost belt techniques when grip advantage is high
    if (tacticalFamily === "belt" && st.phase.tag === "belt_battle") {
      const beltState = st.phase.state;
      const attackerTorque = side === "east" ? beltState.torqueEast : beltState.torqueWest;
      const defenderTorque = side === "east" ? beltState.torqueWest : beltState.torqueEast;
      const gripAdvantage = attackerTorque - defenderTorque;
      if (gripAdvantage > GRIP_ADVANTAGE_THRESHOLD) {
        weight *= 1 + Math.min(GRIP_ADVANTAGE_CAP, gripAdvantage * GRIP_ADVANTAGE_WEIGHT);
      }
    }

    // Opponent vulnerability weight (8.3): boost trip/sweep when opponent balance is low
    const defenderBalance = defender.stats?.balance ?? KIMARITE_DEFAULT_STAT;
    if (tacticalFamily === "speed" && defenderBalance < LOW_BALANCE_THRESHOLD) {
      weight *= SPEED_LOW_BALANCE_BOOST;
    }
    // Boost push techniques when opponent technique is low (clumsy defender)
    const defenderTech = defender.stats?.technique ?? KIMARITE_DEFAULT_STAT;
    if (tacticalFamily === "push" && defenderTech < LOW_TECHNIQUE_THRESHOLD) {
      weight *= PUSH_LOW_TECH_BOOST;
    }

    // D18 state-conditional finish escalation — applied AFTER the full
    // existing multiplier stack so the hook scales the technique's final
    // competitive weight. The hook is pure (no rng, no mutation) and keys
    // on physical substrate establishment, so rng draw counts are invariant
    // — escalation changes weights, never applicability or draw order.
    if (s.stateEscalation) {
      const lSide = side === "east" ? "west" : "east";
      weight *= s.stateEscalation(attacker, defender, ctx, st, side, lSide);
    }

    totalWeight += weight;
    return { strategy: s, weight };
  });
  return { weighted, totalWeight };
}

/** Weighted random selection over the scored strategies. */
function rollWeightedSelection(
  weighted: { strategy: KimariteStrategy; weight: number }[],
  totalWeight: number,
  rng: SeededRNG
): KimariteStrategy | null {
  // No positive weight means no technique is actually attemptable here —
  // returning null rather than silently picking the first entry.
  if (totalWeight <= 0 || weighted.length === 0) return null;
  let roll = rng.next() * totalWeight;

  for (const w of weighted) {
    roll -= w.weight;
    if (roll <= 0) {
      return w.strategy;
    }
  }
  return weighted[weighted.length - 1].strategy;
}

/** Execution Success Probability (E2): f(technique, difficulty, division). */
function computeSuccessProbability(
  attacker: Rikishi,
  selected: KimariteStrategy,
  division: Division | undefined
): number {
  const attackerTech = attacker.stats?.technique ?? KIMARITE_DEFAULT_STAT;
  const difficulty = selected.difficulty || DEFAULT_DIFFICULTY;

  // Base probability: tech (0-100) vs difficulty (1-10) scaled to 10-100
  let successProb = Math.max(
    KIMARITE_SUCCESS_MIN,
    Math.min(
      KIMARITE_SUCCESS_MAX,
      (attackerTech / (difficulty * DIFFICULTY_SCALE)) * KIMARITE_SUCCESS_BASE_SCALE
    )
  );

  // Division execution scaling
  if (division === "makuuchi") successProb += KIMARITE_MAKUUCHI_BOOST;
  if (division === "jonidan" || division === "jonokuchi")
    successProb -= KIMARITE_LOWER_DIVISION_PENALTY;

  // Favored kimarite execution boost: +0.08 when the attacker specialises in this technique
  if (attacker.favoredKimarite?.includes(selected.id as KimariteId)) {
    successProb += KIMARITE_FAVORITE_SUCCESS_BOOST;
  }

  return successProb;
}

/**
 * D13 measurement-only: abisetaoshi crush-discriminator census — when the
 * current bare window opens, bucket the physically-motivated candidate
 * discriminators to measure their separation power before composing them:
 * winner lead-leg load (forward weight investment = the press signature) and
 * victim edge proximity (mid-ring crush vs edge force-out geography).
 */
function censusAbisetaoshiClauses(
  applicable: Array<{ id: string }>,
  side: "east" | "west",
  ctx: SpatialBoutContext
): void {
  if (!applicable.some((s) => s.id === "abisetaoshi")) return;
  const wLoad = side === "east" ? ctx.eastLeadLegLoad : ctx.westLeadLegLoad;
  const wBucket =
    wLoad < 0.5 ? "back" : wLoad < 0.65 ? "neutral" : wLoad < 0.8 ? "forward" : "deep";
  bumpEndingDiag(`abisetaoshi_clause_wload_${wBucket}`);
  const lFoot = side === "east" ? ctx.westLeadFoot : ctx.eastLeadFoot;
  bumpEndingDiag(`abisetaoshi_clause_victimpos_${Math.abs(lFoot) >= TAWARA_RADIUS - 2.0 ? "edge" : "midring"}`);
  const lLoad = side === "east" ? ctx.westLeadLegLoad : ctx.eastLeadLegLoad;
  const lBucket =
    lLoad < 0.3 ? "deepback" : lLoad < 0.5 ? "back" : lLoad < 0.65 ? "neutral" : "forward";
  bumpEndingDiag(`abisetaoshi_clause_vload_${lBucket}`);
  // Victim compromise depth — JSA: arched backward LIKE A BOW or hips broken
  // LOW. Deep collapse vs marginal lean separation power census.
  const lCog = Math.abs(side === "east" ? ctx.westCoGOffset : ctx.eastCoGOffset);
  const bal = Math.max(0, 100 - lCog * 200);
  const bBucket = bal < 40 ? "broken" : bal < 60 ? "deep" : "marginal";
  bumpEndingDiag(`abisetaoshi_clause_vbal_${bBucket}`);
}

/**
 * D13 measurement-only: abisetaoshi NEAR-MISS joint census. The clause
 * composition landed production at 0.5x target in the 20-basho deep run —
 * the winner-forward floor or victim-arch ceiling is too strict. This
 * census evaluates the BASE keys (belt + power + victim lean) independent
 * of the two clauses and joint-buckets (winner load x victim load) so the
 * threshold refinement reads the mass distribution around the current cut,
 * including states the clauses reject. Buckets: winner a<0.5 b<0.65 c<0.8
 * d>=0.8; victim 1<0.3 2<0.45 3<0.65 4>=0.65.
 */
function censusAbisetaoshiNearMiss(
  side: "east" | "west",
  attacker: Rikishi,
  ctx: SpatialBoutContext
): void {
  const grip = side === "east" ? ctx.eastGrip : ctx.westGrip;
  const wBelt = grip !== "none" && grip !== "outside";
  const vCog = Math.abs(side === "east" ? ctx.westCoGOffset : ctx.eastCoGOffset);
  const vBal = Math.max(0, KIMARITE_BALANCE_BASE - vCog * KIMARITE_BALANCE_COG_SCALE);
  const wPower = attacker.stats.power ?? 0;
  // exact base keys from the abisetaoshi condition (kimariteStrategies.ts:305).
  if (wBelt && wPower >= 70 && vBal <= 74) {
    const wL = (side === "east" ? ctx.eastLeadLegLoad : ctx.westLeadLegLoad) ?? 0.5;
    const vL = (side === "east" ? ctx.westLeadLegLoad : ctx.eastLeadLegLoad) ?? 0.5;
    const wb = wL < 0.5 ? "a" : wL < 0.65 ? "b" : wL < 0.8 ? "c" : "d";
    const vb = vL < 0.3 ? "1" : vL < 0.45 ? "2" : vL < 0.65 ? "3" : "4";
    bumpEndingDiag(`abjoint_${wb}${vb}`);
    bumpEndingDiag(`abjoint_verdict_${wL >= 0.65 && vL <= 0.45 ? "accept" : "reject"}`);
  }
}

/**
 * D13 measurement-only: kimedashi grip census. Migration-era composition
 * requires inside grips (shitate/morozashi) for the arm lock; the 20-basho
 * deep run measured 0.4x target with window-dominated production — either
 * inside grips are structurally rare in exit-forcing states (composition
 * starves) or the base state itself is rare. Bucket the attacker grip in
 * every victim-at-edge belt state to read the distribution.
 */
function censusKimedashiGrips(side: "east" | "west", ctx: SpatialBoutContext): void {
  const vFoot = side === "east" ? ctx.westLeadFoot : ctx.eastLeadFoot;
  const victimAtEdge = Math.abs(vFoot) >= TAWARA_RADIUS - 2.0;
  const aGrip = side === "east" ? ctx.eastGrip : ctx.westGrip;
  const aBelt = aGrip !== "none" && aGrip !== "outside";
  if (victimAtEdge && aBelt) {
    bumpEndingDiag(`kdgrip_${aGrip}`);
  }
}

/**
 * D18 measurement-only: arm-lock establishment census for kimedashi — the
 * mechanism-design input. The D13 residual analysis proved kimedashi is
 * mechanism-bound: its honest physics (inside arm-lock, victim driven out at
 * the rope) is spatially identical to yorikiri's habitat, so frequency-flat
 * weighting can never select it (59x weight gap). The repair models lock
 * establishment as bout state, and THIS census measures what that state
 * would see: in every victim-at-edge belt habitat tick, joint-bucket the
 * attacker's depth tier x inside-hand count (the lock-establishment
 * signature) plus marginals for grip strength, inside-arm reach, torque
 * margin, victim lean sign, and victim retreat motion. Separation power in
 * these buckets decides the escalation curve shape — a bimodal depth x
 * inside distribution means "established" is a real, measurable state rather
 * than a continuum slice. inWindow marks whether kimedashi's current
 * condition keys pass in this state, so the within-window distribution
 * (what the escalation actually modulates) reads against the whole habitat.
 */
function censusKimedashiLockSignals(
  applicable: Array<{ id: string }>,
  side: "east" | "west",
  st: EngineStateV2,
  ctx: SpatialBoutContext
): void {
  if (st.phase.tag !== "belt_battle") return;
  const belt = st.phase.state;
  const vFoot = side === "east" ? ctx.westLeadFoot : ctx.eastLeadFoot;
  if (Math.abs(vFoot) < TAWARA_RADIUS - 2.0) return;
  const aGrip = side === "east" ? ctx.eastGrip : ctx.westGrip;
  if (aGrip === "none" || aGrip === "outside") return;

  const depth = side === "east" ? belt.eastDepth : belt.westDepth;
  const hands =
    side === "east" ? [belt.eastLeft, belt.eastRight] : [belt.westLeft, belt.westRight];
  const present = hands.filter((h): h is NonNullable<typeof h> => h !== null);
  const insideCount = present.filter((h) => h.isInside).length;
  const inWindow = applicable.some((s) => s.id === "kimedashi");
  const tag = inWindow ? "win" : "hab";
  bumpEndingDiag(`d18kd_${tag}_depth_${depth}_i${insideCount}`);

  if (present.length > 0) {
    const meanStrength = present.reduce((acc, h) => acc + h.gripStrength, 0) / present.length;
    const sBucket = meanStrength < 0.3 ? "weak" : meanStrength < 0.6 ? "mid" : "strong";
    bumpEndingDiag(`d18kd_${tag}_strength_${sBucket}`);
  }
  const insideHands = present.filter((h) => h.isInside);
  if (insideHands.length > 0) {
    const meanReach = insideHands.reduce((acc, h) => acc + h.armReach, 0) / insideHands.length;
    const rBucket = meanReach < 0.2 ? "short" : meanReach < 0.4 ? "mid" : "deep";
    bumpEndingDiag(`d18kd_${tag}_reach_${rBucket}`);
  }

  const aTorque = side === "east" ? belt.torqueEast : belt.torqueWest;
  const dTorque = side === "east" ? belt.torqueWest : belt.torqueEast;
  const margin = aTorque - dTorque;
  const tBucket =
    margin < -0.05 ? "losing" : margin < 0.05 ? "even" : margin < 0.15 ? "ahead" : "dominant";
  bumpEndingDiag(`d18kd_${tag}_torque_${tBucket}`);

  // Victim arch signature: signed forwardLean — negative means the victim is
  // bending AWAY from the attacker (the backward arch the arm lock forces).
  const victimBody = side === "east" ? st.west : st.east;
  const vLean = victimBody.forwardLean;
  const lBucket = vLean < -0.08 ? "arched" : vLean < 0.02 ? "upright" : "forward";
  bumpEndingDiag(`d18kd_${tag}_vlean_${lBucket}`);

  // Victim retreat vs stall: velocity directed away from ring center (sign
  // aligned with position) is ropeward retreat — the state the lock-and-drive
  // finish physically produces.
  const retreating =
    Math.abs(victimBody.velocityX) > 0.05 &&
    Math.sign(victimBody.velocityX) === Math.sign(victimBody.x);
  bumpEndingDiag(`d18kd_${tag}_vmove_${retreating ? "retreat" : "stall"}`);

  // D18.4 iteration-2 census: the arm-lock integrator VALUE at window states.
  // Iteration 1 measured no frequency lift despite escalation — the leading
  // hypothesis is substrate starvation (single-inside half-rate accrual never
  // reaches escalation-relevant values before windows close). This census
  // reads the actual distribution.
  const lockVal = side === "east" ? belt.eastArmLock ?? 0 : belt.westArmLock ?? 0;
  const lvBucket =
    lockVal < 0.02 ? "zero" :
    lockVal < 0.15 ? "low" :
    lockVal < 0.4 ? "mid" :
    lockVal < 0.75 ? "high" : "full";
  bumpEndingDiag(`d18kd_${tag}_lockval_${lvBucket}`);
}

/**
 * D18 measurement-only: abisetaoshi arch-collapse census — complements the
 * D13 near-miss joint census (winner load x victim load) with the signed
 * forwardLean channels the load clamps cannot see. Victim arch-collapse is
 * the technique's defining signature: the victim bent backward "like a bow"
 * is NEGATIVE forwardLean (leaning away from the pressing winner), while the
 * winner's press investment is positive forwardLean. Joint-bucketed with
 * victim load so the escalation curve reads which channel separates.
 */
function censusAbisetaoshiLeanSignals(
  side: "east" | "west",
  attacker: Rikishi,
  st: EngineStateV2,
  ctx: SpatialBoutContext
): void {
  if (st.phase.tag !== "belt_battle") return;
  const grip = side === "east" ? ctx.eastGrip : ctx.westGrip;
  if (grip === "none" || grip === "outside") return;
  const vCog = Math.abs(side === "east" ? ctx.westCoGOffset : ctx.eastCoGOffset);
  const vBal = Math.max(0, KIMARITE_BALANCE_BASE - vCog * KIMARITE_BALANCE_COG_SCALE);
  const wPower = attacker.stats.power ?? 0;
  // Same base-keys gate as the D13 near-miss census so the populations align.
  if (!(wPower >= 70 && vBal <= 74)) return;

  const victimBody = side === "east" ? st.west : st.east;
  const winnerBody = side === "east" ? st.east : st.west;
  const vLean = victimBody.forwardLean;
  const vaBucket =
    vLean < -0.1 ? "deeparch" : vLean < -0.03 ? "arching" : vLean < 0.03 ? "upright" : "forward";
  const vL = (side === "east" ? ctx.westLeadLegLoad : ctx.eastLeadLegLoad) ?? 0.5;
  const vb = vL < 0.3 ? "1" : vL < 0.45 ? "2" : vL < 0.65 ? "3" : "4";
  bumpEndingDiag(`d18ab_varch_${vaBucket}_vl${vb}`);

  const wLean = winnerBody.forwardLean;
  const wBucket = wLean > 0.1 ? "pressing" : wLean > 0.03 ? "invested" : "level";
  bumpEndingDiag(`d18ab_wpress_${wBucket}`);

  // Accepted/rejected against the CURRENT clause composition so the
  // separation reads against the population the mechanism actually modulates.
  const wL = (side === "east" ? ctx.eastLeadLegLoad : ctx.westLeadLegLoad) ?? 0.5;
  bumpEndingDiag(`d18ab_verdict_${wL >= 0.65 && vL <= 0.45 ? "accept" : "reject"}_varch_${vaBucket}`);
}

/** Evaluates one side's attempt: filter, weight, roll, success prob. */
/** Canonical forward-momentum semantics (kimariteStrategies.forwardMomentum):
 * east attacks toward -x so forward is -momentumX; west toward +x. */
function victimForwardMomentum(attackerSide: "east" | "west", ctx: SpatialBoutContext): number {
  const victimSide = attackerSide === "east" ? "west" : "east";
  const rawM = victimSide === "east" ? ctx.eastMomentumX : ctx.westMomentumX;
  return victimSide === "east" ? Math.max(0, -rawM) : Math.max(0, rawM);
}

/** WS1 victim-vulnerability graduation: the momentum-capture family converts
 * in proportion to the victim's live forward commitment. Victim-blind
 * conversion was the pulldown overproduction root cause — barely-moving
 * victims (71% of selections, census low-band) converted at the flat rate. */
function applyMomentumCaptureGraduation(
  successProb: number,
  techniqueId: string,
  side: "east" | "west",
  ctx: SpatialBoutContext,
  defender: Rikishi
): number {
  const victimSide = side === "east" ? "west" : "east";
  const victimForward = victimForwardMomentum(side, ctx);
  const span = MOMENTUM_CAPTURE_GRADUATION_FULL - MOMENTUM_CAPTURE_GRADUATION_FLOOR;
  const velocityT = Math.max(
    0,
    Math.min(1, (victimForward - MOMENTUM_CAPTURE_GRADUATION_FLOOR) / span)
  );
  // Drive-commitment channel: sustained dominant driving integrates forward
  // postural investment even when instantaneous pair velocity stays moderate
  // (the defender's resistance holds the pair in place while the victim leans
  // ever further in). This is the physically primary overcommit signature —
  // instantaneous velocity scarcity was the tsukiotoshi production bottleneck.
  const victimCommitment =
    victimSide === "east" ? ctx.eastDriveCommitment ?? 0 : ctx.westDriveCommitment ?? 0;
  const commitT = Math.max(velocityT, victimCommitment);
  let scale = MOMENTUM_CAPTURE_MIN_SCALE + (1 - MOMENTUM_CAPTURE_MIN_SCALE) * commitT;
  // Victim balance resistance — two honest channels: momentary posture
  // (a stumbling victim cannot ride the pull out) and trained balancing
  // skill (a composed victim recovers even from a well-timed pull).
  const victimCog = Math.abs(victimSide === "east" ? ctx.eastCoGOffset : ctx.westCoGOffset);
  const victimLiveBalance = Math.max(0, KIMARITE_BALANCE_BASE - victimCog * KIMARITE_BALANCE_COG_SCALE);
  scale *= 1 - victimLiveBalance * MOMENTUM_CAPTURE_BALANCE_RESISTANCE;
  scale *= 1 - stat(defender, "balance") * MOMENTUM_CAPTURE_STAT_RESISTANCE;
  const out = successProb * scale;
  bumpEndingDiag(`grad_${techniqueId}_${commitT < 0.15 ? "marginal" : commitT < 0.6 ? "committed" : "deep"}`);
  return out;
}

/** oshitaoshi lean graduation: the downward press converts in proportion to
 * the victim's forward-lean depth. Unlike the momentum-capture family the
 * victim need not be moving — the press itself folds them — but a victim
 * only perturbed (cog at the window floor) physically cannot be folded by it,
 * while a deeply bent victim has no posture left to resist with. */
function applyOshitaoshiLeanGraduation(
  successProb: number,
  side: "east" | "west",
  ctx: SpatialBoutContext,
  defender: Rikishi
): number {
  const victimSide = side === "east" ? "west" : "east";
  const victimCog = Math.abs(victimSide === "east" ? ctx.eastCoGOffset : ctx.westCoGOffset);
  const windowCog = (KIMARITE_BALANCE_BASE - OSHITAOSHI_WINDOW_LEAN_BALANCE) / KIMARITE_BALANCE_COG_SCALE;
  const span = OSHITAOSHI_LEAN_GRADUATION_FULL_COG - windowCog;
  const leanT = Math.max(0, Math.min(1, (victimCog - windowCog) / span));
  let scale = OSHITAOSHI_LEAN_GRADUATION_MIN_SCALE + (1 - OSHITAOSHI_LEAN_GRADUATION_MIN_SCALE) * leanT;
  // Halved stat resistance vs the pulldown family: balance skill is what keeps
  // a victim OUT of lean states (already priced into window frequency). Once
  // caught leaning with a press on their back, escape means stepping deeper
  // into the fold or twisting past the press — far harder than riding out a
  // pull, so the recovery channel is weaker here.
  scale *= 1 - stat(defender, "balance") * MOMENTUM_CAPTURE_STAT_RESISTANCE * 0.5;
  const out = successProb * scale;
  bumpEndingDiag(`ograd_${leanT < 0.2 ? "shallow" : leanT < 0.65 ? "leaning" : "bent"}`);
  return out;
}

/** D18-tail kimedashi lock-conditional conversion: the clamp IS what makes
 * the throw high-percentage. Flat difficulty pricing is physically backwards
 * for a lock-driven finish — once the victim's arms are pinned against their
 * torso there is no defense left to beat, so execution difficulty stops being
 * the conversion bottleneck; a marginal inside touch converts no better than
 * the raw belt drive it physically is. The shape is interpolation toward the
 * system success cap rather than a multiplier: control quality is read off
 * the same arm-lock integrator the selection escalation keys on, linear in
 * establishment depth above the formation threshold (below which the arm
 * still moves freely and conversion is exactly the flat difficulty-priced
 * value — no dishonest penalty, no dishonest lift). Pure: no rng, no mutation,
 * so draw counts and ordering are invariant. */
function applyKimedashiLockGraduation(
  successProb: number,
  side: "east" | "west",
  ctx: SpatialBoutContext
): number {
  const lock = side === "east" ? ctx.eastArmLock ?? 0 : ctx.westArmLock ?? 0;
  if (lock <= KIMEDASHI_LOCK_FORMATION_THRESHOLD) return successProb;
  const span = ARM_LOCK_CAP - KIMEDASHI_LOCK_FORMATION_THRESHOLD;
  const t = (lock - KIMEDASHI_LOCK_FORMATION_THRESHOLD) / span;
  const out = successProb + (KIMARITE_SUCCESS_MAX - successProb) * t;
  bumpEndingDiag(`kdconv_${t < 0.2 ? "marginal" : t < 0.6 ? "formed" : "clamped"}`);
  return out;
}

function evaluateSideAttempt(
  side: "east" | "west",
  east: Rikishi,
  west: Rikishi,
  st: EngineStateV2,
  ctx: SpatialBoutContext,
  division: Division | undefined,
  effectiveMeta: KimariteMeta,
  rng: SeededRNG,
  tactics?: SideTactics
): KimariteAttempt | null {
  const attacker = side === "east" ? east : west;
  const defender = side === "east" ? west : east;
  const wSide = side;
  const lSide = side === "east" ? "west" : "east";

  // Filter strategies by phase and condition
  const applicable = KIMARITE_STRATEGIES.filter((s) => {
    // Filter by phase
    if (
      s.appliesTo &&
      !s.appliesTo.includes(st.phase.tag as "push_battle" | "belt_battle" | "edge_crisis")
    )
      return false;

    // Filter by condition
    try {
      return s.condition(attacker, defender, ctx, st, wSide, lSide);
    } catch {
      return false;
    }
  });

  if (applicable.length === 0) return null;

  // D13-residuals measurement-only: window-open census — every technique whose
  // conditions hold in an evaluated tick. Scaled down by the midfight gate
  // uniformly across techniques, so relative window frequencies are exact and
  // absolute rates recover by dividing by the gate probability.
  bumpEndingDiag("eval_window_ticks");
  for (const s of applicable) bumpEndingDiag(`win_${s.id}`);

  censusAbisetaoshiClauses(applicable, side, ctx);

  censusAbisetaoshiNearMiss(side, attacker, ctx);
  censusKimedashiGrips(side, ctx);
  // D18 mechanism-design censuses — the lock/arch state channels the
  // escalation mechanism keys on, measured before any substrate exists.
  censusKimedashiLockSignals(applicable, side, st, ctx);
  censusAbisetaoshiLeanSignals(side, attacker, st, ctx);

  const { weighted, totalWeight } = weightStrategies(
    applicable,
    attacker,
    defender,
    side,
    st,
    ctx,
    division,
    effectiveMeta,
    tactics
  );
  const selected = rollWeightedSelection(weighted, totalWeight, rng);
  if (!selected) return null;
  // D13-residuals measurement-only: selection census + victim forward-momentum
  // bucket at selection — the WS1 graduation spike data. Momentum buckets are
  // census-only for the momentum-capture family whose conversion is the
  // overproduction suspect.
  bumpEndingDiag(`sel_${selected.id}`);
  if (MOMENTUM_CAPTURE_FAMILY.has(selected.id)) {
    const victimMomentum = victimForwardMomentum(side, ctx);
    const bucket =
      victimMomentum < 0.05 ? "zero"
      : victimMomentum < 1.5 ? "low"
      : victimMomentum < 3 ? "mid"
      : victimMomentum < 4.5 ? "high"
      : "vhigh";
    bumpEndingDiag(`selvicmom_${selected.id}_${bucket}`);
  }
  let successProb = computeSuccessProbability(attacker, selected, division);

  if (MOMENTUM_CAPTURE_FAMILY.has(selected.id)) {
    successProb = applyMomentumCaptureGraduation(successProb, selected.id, side, ctx, defender);
  }
  if (selected.id === "oshitaoshi") {
    successProb = applyOshitaoshiLeanGraduation(successProb, side, ctx, defender);
  }
  if (selected.id === "kimedashi") {
    successProb = applyKimedashiLockGraduation(successProb, side, ctx);
  }

  const difficulty = selected.difficulty || DEFAULT_DIFFICULTY;

  return {
    technique: selected.id as KimariteId,
    side: side,
    successProbability: Math.max(
      KIMARITE_SUCCESS_HARD_MIN,
      Math.min(KIMARITE_SUCCESS_MAX, successProb)
    ),
    requiredConditions: ["registry_match", `difficulty_${difficulty}`],
  };
}

/**
 * Selects a technique attempt based on spatial state, division, and meta.
 */
function evaluate(
  east: Rikishi,
  west: Rikishi,
  st: EngineStateV2,
  ctx: SpatialBoutContext,
  division: Division | undefined,
  meta: KimariteMeta | undefined,
  rng: SeededRNG,
  tactics?: SideTactics
): KimariteAttempt | null {
  const effectiveMeta = meta ?? { tone: "classic", drift: {} };
  // Attempt-rate gate: a technique is only launched on a minority of the
  // ticks where its conditions hold, so physics-driven endings (boundary
  // exits, collapses) — which are calibrated to real-world shares in the
  // terminal classifiers — remain the dominant resolution path.
  if (rng.next() >= KIMARITE_MIDFIGHT_ATTEMPT_RATE) return null;
  // In many cases both could be attackers, but classifier logic usually picks a side.
  const sides: ("east" | "west")[] = ["east", "west"];
  const results: KimariteAttempt[] = [];

  for (const side of sides) {
    const attempt = evaluateSideAttempt(
      side,
      east,
      west,
      st,
      ctx,
      division,
      effectiveMeta,
      rng,
      tactics
    );
    if (attempt) results.push(attempt);
  }

  // Pick between the qualifying sides weighted by success probability —
  // the better technician is favored but a weaker attempt can still land.
  if (results.length === 0) return null;
  if (results.length === 1) return results[0];
  const totalProb = results.reduce((acc, r) => acc + r.successProbability, 0);
  let roll = rng.next() * totalProb;
  for (const r of results) {
    roll -= r.successProbability;
    if (roll <= 0) return r;
  }
  return results[results.length - 1];
}

/**
 * The KimariteSelectionEngine handles the logic for choosing which technique
 * is attempted and whether it successfully executes.
 */
export const KimariteSelectionEngine = {
  evaluate,
};
