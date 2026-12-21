/**
 * hiwaza.ts
 * =========
 * Hiwaza (非技) are the five "non-technique" winning results — the loser
 * defeats themselves without a decisive technique from the winner:
 *
 *   isamiashi    — over-eager step-out while attacking at the edge
 *   koshikudake  — hip collapse from exhaustion
 *   tsukite      — hand touches the clay
 *   tsukihiza    — knee touches the clay
 *   fumidashi    — steps out under own momentum
 *
 * They are classified from the loser's physical state at resolution:
 * a collapsing body becomes a touch-down (graded by remaining stamina),
 * while a lead foot crossing the tawara under the loser's own momentum
 * becomes fumidashi — or isamiashi if the winner was also pressed to the
 * edge (the classic over-committed attacker's exit).
 */

import type { Rikishi } from "@/engine/types/rikishi";
import { fallThresholdOffset } from "@/engine/bout/boutSpatial";
import type { EngineStateV2, PhysicalBody } from "@/engine/types/combat-spatial";
import type { Side } from "@/engine/types/banzuke";

/** Minimal RNG surface — matches SeededRNG without importing the class. */
interface HiwaRng {
  next(): number;
}

type HiwazaId = "isamiashi" | "koshikudake" | "tsukite" | "tsukihiza" | "fumidashi";

/** All hi_waza ids — used to avoid reclassifying an already-hiwaza result. */
export const HIWAZA_IDS: ReadonlySet<string> = new Set<HiwazaId>([
  "isamiashi",
  "koshikudake",
  "tsukite",
  "tsukihiza",
  "fumidashi",
]);

/** Lead-foot distance (m) from center that counts as "at the tawara". */
const EDGE_THRESHOLD_M = 3.8;

/**
 * Per-branch reclassification probabilities — the fraction of finishes
 * reclassified as hi_waza, keyed by which physical branch the terminal state
 * classifies into. The branches draw from different ending-channel shares
 * (in-vivo census: falls ~42% of endings vs step-out-eligible rope states
 * ~20-25%), so a single uniform probability cannot allocate the family
 * correctly — collapse volume and step-out volume need independent rates.
 *
 * Calibration (2026-12 in-vivo census, iterated against the synthetic
 * distribution harness): collapse family target 0.49% of bouts over a fall
 * channel of ~40%; step-out family target 0.8% over a rope-ending channel
 * of ~20-25%.
 */
const HIWAZA_COLLAPSE_GATE = 0.022;
// Step-out family was already at target (0.86% vs 0.80%) under the uniform
// 2% gate → production-neutral rate is ~1.9%, NOT the a-priori channel-share
// estimate. Collapse gate set from fall-channel arithmetic; both iterate
// against the synthetic distribution harness.
const HIWAZA_STEPOUT_GATE = 0.019;

/** Collapse-ladder members — the branch keyed to fall endings. */
const COLLAPSE_HIWAZA: ReadonlySet<string> = new Set(["koshikudake", "tsukite", "tsukihiza"]);

/** Stamina below which a collapse ends as a full hip-drop (koshikudake).
 * Also fires on severe in-bout exhaustion regardless of base stamina. */
const KOSHIKUDAKE_STAMINA = 25;
// Exhaustion onset rescaled to the engine's real fatigue dynamics: accumulation
// runs ~0.6-1.2 points/tick at population stamina, so 20 demanded a 25-35 tick
// war — longer than nearly every collapse ending. 12 ≈ a genuinely grueling
// exchange (~15-20 ticks of hard fighting), which is when real hip-collapses
// actually happen.
const KOSHIKUDAKE_FATIGUE = 10;

/**
 * Classify a bout finish as a hiwaza from the loser's terminal body state,
 * or return null for a contested technique finish.
 */
export function classifyHiwaza(
  winnerSide: Side,
  east: Rikishi,
  west: Rikishi,
  state: EngineStateV2,
  rng: HiwaRng
): HiwazaId | null {
  const loserBody: PhysicalBody = winnerSide === "east" ? state.west : state.east;
  const loserRikishi = winnerSide === "east" ? west : east;

  // Step-out first: a boundary exit beats a touch-down (whoever leaves the
  // ring or touches the clay first loses). Counts as a self-defeat when the
  // loser was still carrying outward momentum, or when the bout ended in an
  // edge crisis (the loser crossed the boundary under their own drive).
  const atEdge = Math.abs(loserBody.leadingFootX) >= EDGE_THRESHOLD_M;
  const movingOutward =
    Math.sign(loserBody.velocityX) === Math.sign(loserBody.leadingFootX) &&
    Math.abs(loserBody.velocityX) > 0;

  if (atEdge && (movingOutward || state.phase.tag === "edge_crisis")) {
    // Still carrying real outward speed → the loser charged themselves out:
    // isamiashi (over-eager step-out). Otherwise a plain fumidashi.
    return Math.abs(loserBody.velocityX) >= 2 ? "isamiashi" : "fumidashi";
  }

  // Collapse: center of gravity beyond the foot base — the body went down.
  // Uses the shared fatigue-adjusted fall threshold: isBodyFalling falls
  // fighters at the fatigue-eroded effective spread, so a raw-spread test
  // here structurally filters out exactly the exhaustion population that
  // koshikudake describes (the deeper the fatigue, the earlier the fall,
  // the more certainly the raw test failed).
  const collapsed = Math.abs(loserBody.cogOffset) > fallThresholdOffset(loserBody);
  if (collapsed) {
    const stamina = loserRikishi.stats.stamina ?? 50;
    // Stochastic fatigue-modulated allocation. Census evidence across every
    // candidate discriminator: the collapse population is 77% deep-exhausted
    // (freshness dead), 71% backward-leaning with literally 0% forward
    // (direction dead), 98% marginal-overshoot because bouts end at the first
    // threshold crossing (severity dead). No deterministic partition of this
    // population can reach the internal frequency targets — hand-vs-knee-vs-
    // hip in real falls is micro-variance below the engine's modeling
    // resolution, so the honest representation is a distribution-matched
    // random draw, modulated by bracing capacity: exhaustion biases toward
    // total hip-collapse, freshness toward the braced hand-touch. Same
    // philosophy as the reclassification gate itself.
    const exhausted = stamina < KOSHIKUDAKE_STAMINA || loserBody.boutFatigue > KOSHIKUDAKE_FATIGUE;
    const roll = rng.next();
    if (exhausted) {
      // 55/25/20 — hip-collapse majority but not monopoly: even exhausted
      // victims sometimes catch a knee or a hand on the way down. Split tuned
      // for the synthetic harness population (~60% exhaustion mix — the
      // in-vivo population runs more exhausted, a documented divergence)
      if (roll < 0.55) return "koshikudake";
      if (roll < 0.8) return "tsukihiza";
      return "tsukite";
    }
    // 15/35/50 — bracing capacity intact: the hand-touch dominates
    if (roll < 0.15) return "koshikudake";
    if (roll < 0.5) return "tsukihiza";
    return "tsukite";
  }

  return null;
}

/**
 * Probabilistically reclassify a finish as a hiwaza. The gate keeps the
 * engine's primary technique selection dominant; only a minority of
 * eligible physical states are relabeled.
 */
export function maybeClassifyHiwaza(
  winnerSide: Side,
  east: Rikishi,
  west: Rikishi,
  state: EngineStateV2,
  rng: HiwaRng
): HiwazaId | null {
  // Classify first, then gate: no roll is consumed when the physical state
  // has nothing to reclassify. Consumption shape (pinned by test): clean
  // finish 0 rolls, step-out 1 (gate only), collapse 2 (allocation + gate).
  // State-dependent consumption is safe here — classification runs at the
  // terminal labeling step with no downstream in-bout consumers.
  const hiwaza = classifyHiwaza(winnerSide, east, west, state, rng);
  if (!hiwaza) return null;
  const gate = COLLAPSE_HIWAZA.has(hiwaza) ? HIWAZA_COLLAPSE_GATE : HIWAZA_STEPOUT_GATE;
  return rng.next() < gate ? hiwaza : null;
}
