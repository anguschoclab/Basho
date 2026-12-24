/**
 * battleShared.ts
 * ===============
 * Step-sequencing shared by the belt- and push-battle tick loops
 * (messiness-audit dedup). These helpers are pure mechanics extraction —
 * they must reproduce the exact pre-existing numeric behavior of both
 * battle families, including seeded-RNG consumption order:
 *
 *   - accumulateBoutFatigue: per-tick exertion, stamina-governed
 *   - integrateLateralClampDecaySync: lateral integrate → clamp →
 *     restoring decay → PhysicalBody positional sync
 *   - rollKimariteAttempt: mid-fight kimarite evaluation + success roll
 *
 * Family-specific physics (torque vs force models, grip geometry, clinch
 * conversion, edge-crisis triggers) stays in the per-family tick modules.
 */

import type { SeededRNG } from "@/engine/core/rng";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Division } from "@/engine/types/banzuke";
import type { KimariteId } from "@/engine/types/combat";
import type { Side } from "@/engine/types/banzuke";
import type {
  EngineStateV2,
  PushBattleState,
  BeltBattleState,
} from "@/engine/types/combat-spatial";
import { FORWARD_LEAN_CAP, FORWARD_LEAN_RECOVERY, STEP_LENGTH_M, LATERAL_MAX_OFFSET, LATERAL_RESTORING_DECAY, BOUT_FATIGUE_MULTIPLIER, MIN_FORCE_AFTER_FATIGUE, FATIGUE_PENALTY_PER_POINT,
  NEAR_EDGE_MEASUREMENT_X,
  ARM_LOCK_ACCRUAL_RATE,
  ARM_LOCK_DECAY,
  ARM_LOCK_CAP,
} from "@/constants/engine/physics";
import {
  MOMENTUM_CAPTURE_FAMILY,
  FAILED_PULL_DISPLACEMENT_SHARE,
  FAILED_PULL_DISPLACEMENT_CAP,
} from "@/constants/engine/kimarite";
import { evaluateKimariteAttempt } from "@/engine/bout/kimariteClassifier";
import { getKimarite } from "@/engine/bout/kimarite/kimariteRegistry";
import { EDGE_THRESHOLD } from "@/engine/types/combat-spatial";
import { bumpEndingDiag } from "@/engine/bout/boutEndingDiag";
import { stat, boutFatigueIncrement, type SideTactics } from "@/engine/bout/boutUtils";

/**
 * Accumulate per-tick exertion on both fighters — rate governed by stamina.
 * Identical in belt and push battles.
 */
/** Signed forward-lean integration — leaky integrator over force/torque/pressure
 * imbalance. Positive lean = toward the opponent in each fighter's own attack
 * frame. Deterministic pure arithmetic over already-sampled quantities: consumes
 * no rng draws of its own, so the stream alignment (and thus every downstream
 * technique frequency) is undisturbed. v1 scale is provisional — the channel has
 * no consumers until the leg-load derivation lands; sign correctness, decay,
 * clamping, and plumbing are what the contract tests pin. */
export function integrateForwardLean(
  st: EngineStateV2,
  eastDelta: number,
  westDelta: number
): void {
  for (const [body, delta] of [
    [st.east, eastDelta],
    [st.west, westDelta],
  ] as const) {
    const decayed = body.forwardLean * (1 - FORWARD_LEAN_RECOVERY);
    body.forwardLean = Math.max(
      -FORWARD_LEAN_CAP,
      Math.min(FORWARD_LEAN_CAP, decayed + delta)
    );
  }
}

/** Arm-lock establishment integration — leaky integrator over inside-depth
 * grip geometry, following the driveCommitment/forwardLean prior art exactly:
 * deterministic pure arithmetic, consumes no rng draws, so stream alignment
 * (and thus every downstream technique frequency) is undisturbed.
 *
 * Physical model: a clamped arm lock — kimedashi's substrate — is worked over
 * time while the attacker holds inside position at depth. Accrual scales with
 * inside-hand count (one hand works half the clamp), depth tier (a standard
 * grip is too shallow to clamp at quarter rate; a shallow touch cannot work a
 * lock at all). Strength-free since D18.4 iteration 3 — see the census
 * evidence in docs/audit/d18-lock-census.md. When
 * the inside structure is gone — grips broken or never established — the lock
 * erodes fast: breaking the clamp undoes in a few beats what positioning spent
 * tens of ticks building. Torque dominance is NOT an input here by design:
 * domination acts on the lock through the grip-break evolution in
 * evolveGripGeometry, keeping the channels physically separated.
 *
 * v1 constants are provisional pending the D18 census; nothing consumes the
 * channel until selection escalation lands. */
export function integrateArmLock(belt: BeltBattleState): void {
  const DEPTH_FACTOR = { shallow: 0, standard: 0.25, deep: 1, maemitsu: 1 } as const;
  for (const side of ["east", "west"] as const) {
    const hands =
      side === "east"
        ? ([belt.eastLeft, belt.eastRight] as const)
        : ([belt.westLeft, belt.westRight] as const);
    const inside = hands.filter((h) => h != null && h.isInside);
    const depth = side === "east" ? belt.eastDepth : belt.westDepth;
    const key = side === "east" ? "eastArmLock" : "westArmLock";
    if (inside.length === 0) {
      belt[key] = Math.max(0, belt[key] - ARM_LOCK_DECAY);
      continue;
    }
    const depthFactor = DEPTH_FACTOR[depth];
    if (depthFactor === 0) {
      belt[key] = Math.max(0, belt[key] - ARM_LOCK_DECAY);
      continue;
    }
    // Iteration 3: no grip-strength factor — strength already prices into
    // whether inside position can be held at all (grip-breaking), and the
    // clamp itself is skeletal leverage. In-vivo census showed multiplicative
    // strength scaling throttled accrual exactly when drives reach the edge
    // (58% of window ticks at weak reserve).
    const insideFactor = inside.length / 2;
    const accrual = ARM_LOCK_ACCRUAL_RATE * depthFactor * insideFactor;
    belt[key] = Math.min(ARM_LOCK_CAP, belt[key] + accrual);
  }
}

export function accumulateBoutFatigue(st: EngineStateV2, east: Rikishi, west: Rikishi): void {
  st.east.boutFatigue += boutFatigueIncrement(stat(east, "stamina"));
  st.west.boutFatigue += boutFatigueIncrement(stat(west, "stamina"));
}

/**
 * Fatigue penalty multiplier on a fighter's driving force: pre-bout fatigue
 * plus in-bout accumulation, capped so force never drops below
 * MIN_FORCE_AFTER_FATIGUE of nominal. Shared by the push-battle force
 * adjustment and the edge-crisis rope-pressure computation (D13) so the
 * exertion model is one consistent unit system.
 */
export function fatigueForcePenalty(rikishi: Rikishi, boutFatigue: number): number {
  const effFatigue = stat(rikishi, "fatigue") + boutFatigue * BOUT_FATIGUE_MULTIPLIER;
  return Math.max(MIN_FORCE_AFTER_FATIGUE, 1 - effFatigue * FATIGUE_PENALTY_PER_POINT);
}

/**
 * Integrate lateral positions from momentum, clamp to ±LATERAL_MAX_OFFSET,
 * apply restoring decay to positions and momenta, then sync the PhysicalBody
 * x/z/leadingFootX/velocityZ fields. Does NOT touch velocityX — each family
 * owns its forward-drive velocity model (push writes it during the dominant
 * drive integration, belt derives it from the torque advantage).
 */
export function integrateLateralClampDecaySync(st: EngineStateV2, push: PushBattleState): void {
  push.eastLateral += push.eastLateralMomentum;
  push.westLateral += push.westLateralMomentum;

  push.eastLateral = Math.max(-LATERAL_MAX_OFFSET, Math.min(LATERAL_MAX_OFFSET, push.eastLateral));
  push.westLateral = Math.max(-LATERAL_MAX_OFFSET, Math.min(LATERAL_MAX_OFFSET, push.westLateral));

  push.eastLateral *= LATERAL_RESTORING_DECAY;
  push.westLateral *= LATERAL_RESTORING_DECAY;
  push.eastLateralMomentum *= LATERAL_RESTORING_DECAY;
  push.westLateralMomentum *= LATERAL_RESTORING_DECAY;

  // Step cadence: accumulate locomotion displacement into the per-body step
  // cycle. The first sync after placement only establishes the baseline —
  // initial positioning is not locomotion. Direction-agnostic: retreating
  // footwork steps just as advancing does. Multi-step ticks (explosive drives
  // faster than 0.5m/tick) wrap the phase and flip parity per crossing, so the
  // cadence never saturates degenerate.
  for (const [body, newX] of [
    [st.east, push.eastLeadFoot],
    [st.west, push.westLeadFoot],
  ] as const) {
    if (body.stepLastX !== null) {
      body.stepPhase += Math.abs(newX - body.stepLastX) / STEP_LENGTH_M;
      while (body.stepPhase >= 1) {
        body.stepPhase -= 1;
        body.stepParity ^= 1;
      }
    }
    body.stepLastX = newX;
  }

  // Sync PhysicalBody
  st.east.x = push.eastLeadFoot;
  st.west.x = push.westLeadFoot;
  st.east.z = push.eastLateral;
  st.west.z = push.westLateral;
  st.east.leadingFootX = push.eastLeadFoot;
  st.west.leadingFootX = push.westLeadFoot;
  st.east.velocityZ = push.eastLateralMomentum;
  st.west.velocityZ = push.westLateralMomentum;
}

/**
 * Mid-fight kimarite attempt: evaluate, then roll the seeded success check.
 * Returns the decisive outcome or undefined when no technique lands.
 * Belt battles pass their belt state; push battles pass null for it —
 * matching the pre-extraction call shapes exactly so RNG consumption order
 * is unchanged.
 */
export function rollKimariteAttempt(
  east: Rikishi,
  west: Rikishi,
  push: PushBattleState,
  belt: BeltBattleState | null,
  st: EngineStateV2,
  rng: SeededRNG,
  division: Division,
  meta: { tone: string; drift: Record<string, number> },
  tactics?: SideTactics
): { winner?: Side; kimarite?: KimariteId } | undefined {
  const attempt = evaluateKimariteAttempt(east, west, push, belt, st, rng, division, meta, tactics);
  if (attempt) {
    const succeeded = rng.next() < attempt.successProbability;
    // D13-residuals measurement-only: conversion census — success vs failure
    // per technique. Combined with the window census in the selection engine
    // this yields window→selection→conversion funnel rates per technique.
    bumpEndingDiag(succeeded ? `conv_${attempt.technique}` : `fail_${attempt.technique}`);
    if (succeeded) {
      bumpEndingDiag("attempt_decisive");
      bumpEndingDiag(`attempt_${attempt.technique}`);
      // D13 measurement-only: force-out-labeled decisive attempts resolved
      // before the loser ever reached the rope read as exits in the kimarite
      // table without any boundary physics — measure the pre-rope share.
      if (getKimarite(attempt.technique)?.kimariteClass === "force_out") {
        const loserFoot =
          attempt.side === "east" ? Math.abs(push.westLeadFoot) : Math.abs(push.eastLeadFoot);
        bumpEndingDiag(loserFoot >= EDGE_THRESHOLD ? "attempt_forceout_atrope" : "attempt_forceout_prerope");
        // Plan-operational near-edge variant (|foot| > 2.55 — within 2.0m of
        // boundary per strategy-condition geometry): force-out attempts in the
        // rope region count as edge-involved endings for the D13 acceptance
        // metric even when they resolve before literal crossing.
        if (loserFoot > NEAR_EDGE_MEASUREMENT_X) bumpEndingDiag("attempt_forceout_nearedge");
        if (loserFoot >= EDGE_THRESHOLD) bumpEndingDiag("attempt_forceout_nearedge_crossed");
      }
      return { winner: attempt.side, kimarite: attempt.technique };
    }

    // WS1 failed-pull cost: a whiffed momentum-capture attempt offers no
    // resistance — the victim's forward commitment crashes through and the
    // puller gives ground toward their own edge. Zero victim momentum → zero
    // cost, so belt-phase whiffs (victim momentum structurally zero there)
    // are unaffected — the belt-race consequence channel is a documented
    // residual. Displacement mutates the race state in place; no rng
    // consumed, so determinism order is unaffected.
    if (MOMENTUM_CAPTURE_FAMILY.has(attempt.technique)) {
      // Victim forward momentum with the same semantics the graduation uses:
      // body velocityX in the victim's forward direction (east forward = -x,
      // west forward = +x) — NOT the push-state momentum fields, which are a
      // different quantity.
      const victimEast = attempt.side === "west";
      const victimVx = victimEast ? st.east.velocityX : st.west.velocityX;
      const victimForward = victimEast ? Math.max(0, -victimVx) : Math.max(0, victimVx);
      const displacement = Math.min(
        FAILED_PULL_DISPLACEMENT_CAP,
        victimForward * FAILED_PULL_DISPLACEMENT_SHARE
      );
      if (displacement > 0) {
        // The puller retreats: east's edge is +x, west's is -x.
        if (attempt.side === "east") {
          push.eastLeadFoot += displacement;
        } else {
          push.westLeadFoot -= displacement;
        }
        bumpEndingDiag("failedpull_displaced");
      }
    }
  }
  return undefined;
}
