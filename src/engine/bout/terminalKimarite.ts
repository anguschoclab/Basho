/**
 * terminalKimarite.ts
 * ===================
 * Contextual terminal kimarite classification.
 *
 * Physics decides the ENDING TYPE — push-side boundary exit, belt-side
 * boundary exit, push-side collapse, belt-side collapse. This module decides
 * the TECHNIQUE LABEL within that ending type by a weighted draw over the
 * contextually-plausible candidates, with weights proportional to each
 * technique's real-world makuuchi share (KIMARITE_FREQUENCY_TARGETS).
 *
 * Because weights are real shares, observed distribution converges to real
 * life wherever the ending-type mix is right — and every technique that is
 * physically plausible in a given ending becomes reachable (the long tail of
 * hineri/kake/sori techniques live in the collapse contexts).
 */

import type { SeededRNG } from "@/engine/core/rng";
import type { KimariteId } from "@/engine/types/combat";
import { KIMARITE_FREQUENCY_TARGETS } from "@/constants/engine/kimariteFrequencies";
import {
  TERMINAL_FALLBACK_WEIGHT,
  GRIP_MOROZASHI_KIMEDASHI_MULT,
  GRIP_SHITATE_KIMEDASHI_MULT,
  GRIP_UWATE_KIMEDASHI_MULT,
  GRIP_UWATE_UWATENAGE_MULT,
  GRIP_UWATE_DASHINAGE_MULT,
  GRIP_UWATE_SUKUINAGE_MULT,
  GRIP_UWATE_SHITATE_MULT,
  GRIP_SHITATE_SHITATENAGE_MULT,
  GRIP_SHITATE_DASHINAGE_MULT,
  GRIP_SHITATE_HINERI_MULT,
  GRIP_SHITATE_UWATE_MULT,
  GRIP_MOROZASHI_UWATENAGE_MULT,
  GRIP_MOROZASHI_SHITATENAGE_MULT,
  GRIP_MOROZASHI_YORITAOSHI_MULT,
  SORI_DESPERATION_BOOST,
  UTCHARI_DESPERATION_BOOST,
} from "@/constants/engine/kimarite";
import { bumpEndingDiag } from "@/engine/bout/boutEndingDiag";

/** A candidate technique and a plausibility multiplier on its real share. */
type Candidate = [KimariteId, number];

const w = (id: string) => KIMARITE_FREQUENCY_TARGETS[id] ?? TERMINAL_FALLBACK_WEIGHT;

/**
 * Push-side boundary exits: force-outs and thrust-outs dominate; slap-outs
 * and rear push-outs occur when geometry allows (handled by dedicated gates
 * in the caller). A sliver of pull-down-style exits (waridashi etc.) tail out.
 */
const PUSH_EXIT_CANDIDATES: Candidate[] = [
  ["oshidashi", 2.9],
  ["tsukidashi", 2.6],
  ["waridashi", 2.0], // arm-split push-out — rare but plausible on any push exit
  ["okuridashi", 1.0], // victim backing out under the drive — WS2 terminal production channel
  ["hatakikomi", 0.22], // slap-down right at the edge
  ["hikiotoshi", 0.18],
  ["katasukashi", 0.15],
];

/**
 * Belt-side boundary exits: the frontal belt force-out is the single most
 * common ending in real sumo; dashinage (pull-through throws at the edge),
 * carry-outs and rear exits tail off.
 */
const BELT_EXIT_CANDIDATES: Candidate[] = [
  ["yorikiri", 2.1],
  // arm-lock force-out — its only legitimate terminal home. Weight analysis:
  // the frequency-target scaling makes yorikiri dominate this table ~91%, so
  // small mults never draw (0.25 -> 0.18% of exit draws). 0.5 yields ~0.37%
  // of exit draws — rope-endgame arm-locks contribute ~0.1% of all bouts on
  // top of the window-driven mid-fight production, totaling at target. The
  // inside-grip keying carries the discrimination either way.
  ["kimedashi", 0.5],
  ["yoritaoshi", 0.5],
  ["okuridashi", 0.5],
  ["okuritaoshi", 1.4],
  ["uwatedashinage", 1],
  ["shitatedashinage", 1],
  ["tsuridashi", 1],
  ["okuritsuridashi", 1],
];

/**
 * Push-side collapses: pulldowns and slap-downs — the whole "winner lets the
 * loser fall" family. Also where the arm-pull hineri techniques live.
 */
const PUSH_FALL_CANDIDATES: Candidate[] = [
  ["oshitaoshi", 5.0],
  ["tsukitaoshi", 2.2],
  ["hatakikomi", 2.7],
  ["hikiotoshi", 2.8],
  ["tsukiotoshi", 3.3],
  ["katasukashi", 1],
  ["tottari", 4.0],
  ["abisetaoshi", 1.5],
  ["sokubiotoshi", 1],
  ["kotehineri", 3.0],
  ["amiuchi", 1.4],
  ["sakatottari", 1],
  ["kubiotoshi", 1],
  ["kainahineri", 0.4],
  ["osakate", 0.6],
  ["sotokomata_hinerite", 0.6],
  ["uchimuso", 0.4],
  ["sotomuso", 0.4],
  ["makiotoshi", 0.5],
];

/** Sorite — the winner sacrifices their own posture to throw. Boosted heavily
 * when the winner is desperate (falling/backing toward the edge themselves). */
const SORI_FALL_CANDIDATES: Candidate[] = [
  ["izori", 1],
  ["kakezori", 1],
  ["shumokuzori", 1],
  ["sototasukizori", 1],
  ["tasukizori", 1],
  ["tsutaezori", 1],
];

/**
 * Belt-side collapses: the throw families plus leg techniques, twists, and —
 * when the winner is also falling/backing out — the sorite unicorns.
 */
const BELT_FALL_CANDIDATES: Candidate[] = [
  // throws
  ["uwatenage", 1],
  ["shitatenage", 0.55],
  ["kotenage", 0.8],
  ["sukuinage", 1],
  ["kubinage", 1],
  ["uwatedashinage", 0.6],
  ["shitatedashinage", 0.6],
  ["ipponzeoi", 1],
  ["kakenage", 1],
  ["koshihineri", 1],
  ["yaguranage", 1],
  ["nichonage", 1],
  // belt force-down
  ["yoritaoshi", 0.5],
  // twists that end on the ground
  ["shitatehineri", 1],
  ["uwatehineri", 1],
  ["zubuneri", 1],
  ["gasshohineri", 1],
  ["harimanage", 1],
  ["sabaori", 1],
  ["tokkurinage", 1],
  ["kainahineri", 1],
  // lift/drop
  ["tsuriotoshi", 1],
  ["okuritsuriotoshi", 0.5],
  // arm/lock finishes on the ground — kimetaoshi ONLY: kimedashi is the
  // force-OUT variant of the same arm lock and definitionally belongs to the
  // exit table (JSA classification is outcome-named; a victim falling inside
  // is the crush-down). Evidence of the prior inversion: kimedashi 5.6x over
  // target while kimetaoshi starved at 0.5x.
  ["kimetaoshi", 0.6],
  ["tsukaminage", 0.5],
  // leg techniques
  ["sotogake", 1],
  ["uchigake", 1],
  ["ashitori", 1],
  ["ketaguri", 1],
  ["watashikomi", 1],
  ["kekaeshi", 1],
  ["kosotogake", 1],
  ["komatasukui", 1],
  ["chongake", 0.5],
  ["kawarigake", 1],
  ["susoharai", 0.35],
  ["kirikaeshi", 1],
  ["nimaigeri", 0.55],
  ["omata", 0.6],
  ["susotori", 0.4],
  ["mitokorozeme", 1],
  ["kosotogari", 1],
  ["tsumatori", 0.6],
  // sorite — backward-bending throws. Present at low base weight on any belt
  // collapse; sharply boosted when the winner is desperate (SORI mult below).
  ...SORI_FALL_CANDIDATES.map(([id]) => [id, 0.5] as Candidate),
];

/** Extra candidates layered on when the winner is off-balance/backing out. */
const DESPERATE_FALL_EXTRA: Candidate[] = [
  ["utchari", 1],
  ["yobimodoshi", 1],
  ["ushiromotare", 1],
  ["okurinage", 0.3],
];

/** Pick one candidate, weights = real share × plausibility multiplier. */
export function pickTerminalKimarite(
  rng: SeededRNG,
  candidates: Candidate[],
  extraMultipliers?: Map<string, number>
): KimariteId {
  let total = 0;
  const weights = candidates.map(([id, mult]) => {
    const weight = w(id) * mult * (extraMultipliers?.get(id) ?? 1);
    total += weight;
    return weight;
  });
  if (total <= 0) return "yorikiri"; // unreachable in practice

  let roll = rng.next() * total;
  for (let i = 0; i < candidates.length; i++) {
    roll -= weights[i];
    if (roll <= 0) {
      // production-path census: terminal-table attribution (measurement-only,
      // no rng consumed — the window-vs-terminal split decides whether
      // calibration work belongs in conditions or tables)
      bumpEndingDiag(`term_${candidates[i][0]}`);
      return candidates[i][0];
    }
  }
  bumpEndingDiag(`term_${candidates[candidates.length - 1][0]}`);
  return candidates[candidates.length - 1][0];
}

/**
 * Push-side boundary exit classification (no belt grip at resolution).
 */
export function classifyPushExitKimarite(rng: SeededRNG): KimariteId {
  bumpEndingDiag("push_exit");
  return pickTerminalKimarite(rng, PUSH_EXIT_CANDIDATES);
}

/**
 * Belt-side boundary exit classification (winner held a belt grip).
 */
export function classifyBeltExitKimarite(
  rng: SeededRNG,
  winnerGrip?: "uwate" | "shitate" | "morozashi" | "outside" | "none",
  extraMultipliers?: Map<string, number>
): KimariteId {
  bumpEndingDiag("belt_exit");
  // Arm-lock grip keying: kimedashi immobilizes the victim's arms — inside
  // control positions only. Overarm/outside grips attack belt/back.
  const merged = new Map<string, number>(extraMultipliers);
  if (winnerGrip === "uwate" || winnerGrip === "outside" || winnerGrip === "none") {
    merged.set("kimedashi", GRIP_UWATE_KIMEDASHI_MULT);
  } else if (winnerGrip === "shitate") {
    merged.set("kimedashi", GRIP_SHITATE_KIMEDASHI_MULT);
  } else if (winnerGrip === "morozashi") {
    merged.set("kimedashi", GRIP_MOROZASHI_KIMEDASHI_MULT);
  }
  return pickTerminalKimarite(rng, BELT_EXIT_CANDIDATES, merged.size > 0 ? merged : undefined);
}

/**
 * Push-side collapse — pulldown/slap-down families. `loserOvercommitted`
 * biases toward the momentum-capture techniques (hatakikomi, tsukiotoshi).
 */
export function classifyPushFallKimarite(
  rng: SeededRNG,
  opts: { loserOvercommitted?: boolean } = {}
): KimariteId {
  const extra = opts.loserOvercommitted
    ? new Map<string, number>([
        ["hatakikomi", 2.5],
        ["hikiotoshi", 2.5],
        ["tsukiotoshi", 4.0],
        ["katasukashi", 1.8],
      ])
    : undefined;
  bumpEndingDiag("push_fall");
  return pickTerminalKimarite(rng, PUSH_FALL_CANDIDATES, extra);
}

/**
 * Desperation inputs for belt-fall classification, split by physical cause:
 * - `postureDesperate`: the winner is off-balance/bending backward — governs
 *   the sorite (backward-bending throw) tail, a posture phenomenon.
 * - `edgeDesperate`: the winner is backing over the rope themselves — governs
 *   the reversal tail (utchari, yobimodoshi, ushiromotare), which is
 *   physically edge-bound.
 *
 * The weight logic honors the split: the reversal tail requires edge
 * desperation specifically; the sorite boost requires posture desperation.
 */
export interface BeltFallDesperation {
  edgeDesperate?: boolean;
  postureDesperate?: boolean;
}

/**
 * Belt-side collapse. Grip-aware: the winner's grip class shifts weight
 * between uwate (over/outside-arm) and shitate (under/inside-arm) throws.
 * Desperation unlocks the sorite + desperation-reversal tail.
 */
export function classifyBeltFallKimariteV2(
  rng: SeededRNG,
  winnerGrip: "uwate" | "shitate" | "morozashi" | "outside" | "none",
  desperation: BeltFallDesperation
): KimariteId {
  const extra = new Map<string, number>();
  if (winnerGrip === "uwate") {
    extra.set("kimetaoshi", GRIP_UWATE_KIMEDASHI_MULT);
    extra.set("uwatenage", GRIP_UWATE_UWATENAGE_MULT);
    extra.set("sukuinage", GRIP_UWATE_SUKUINAGE_MULT);
    extra.set("uwatedashinage", GRIP_UWATE_DASHINAGE_MULT);
    extra.set("shitatenage", GRIP_UWATE_SHITATE_MULT);
    extra.set("shitatedashinage", GRIP_UWATE_SHITATE_MULT);
    extra.set("shitatehineri", GRIP_UWATE_SHITATE_MULT);
  } else if (winnerGrip === "shitate") {
    extra.set("kimetaoshi", GRIP_SHITATE_KIMEDASHI_MULT);
    extra.set("shitatenage", GRIP_SHITATE_SHITATENAGE_MULT);
    extra.set("shitatedashinage", GRIP_SHITATE_DASHINAGE_MULT);
    extra.set("shitatehineri", GRIP_SHITATE_HINERI_MULT);
    extra.set("uwatenage", GRIP_SHITATE_UWATE_MULT);
    extra.set("sukuinage", GRIP_SHITATE_UWATE_MULT);
  } else if (winnerGrip === "morozashi") {
    extra.set("kimetaoshi", GRIP_MOROZASHI_KIMEDASHI_MULT);
    extra.set("uwatenage", GRIP_MOROZASHI_UWATENAGE_MULT);
    extra.set("shitatenage", GRIP_MOROZASHI_SHITATENAGE_MULT);
    extra.set("yoritaoshi", GRIP_MOROZASHI_YORITAOSHI_MULT);
  }

  // D13: the two desperation tails are gated by their physical cause.
  // The reversal family (utchari, yobimodoshi, ushiromotare) is edge-bound —
  // it only enters the candidate set when the winner is backing over the
  // rope. The sorite unicorns are a posture phenomenon — boosted when the
  // winner is off-balance, wherever in the ring that happens.
  const postureDesperate = Boolean(desperation.postureDesperate);
  const edgeDesperate = Boolean(desperation.edgeDesperate);
  const candidates: Candidate[] = edgeDesperate
    ? [...BELT_FALL_CANDIDATES, ...DESPERATE_FALL_EXTRA]
    : BELT_FALL_CANDIDATES;
  if (postureDesperate) {
    for (const [id] of SORI_FALL_CANDIDATES) extra.set(id, SORI_DESPERATION_BOOST);
  }
  if (edgeDesperate) {
    // utchari — the edge-reversal — is mostly a desperation counter.
    extra.set("utchari", UTCHARI_DESPERATION_BOOST);
  }
  bumpEndingDiag("belt_fall");
  return pickTerminalKimarite(rng, candidates, extra);
}
