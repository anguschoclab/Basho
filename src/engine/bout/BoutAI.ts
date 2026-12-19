/**
 * BoutAI.ts
 * =========
 * Context-aware CPU bout tactic selection. Wraps the original style/roll based
 * `determineCPUTactic` and adds opponent modelling, fatigue, and rank-pressure
 * adjustments without disturbing the tactical clash rules.
 */

import type { Rikishi } from "@/engine/types/rikishi";
import type { BoutTactic } from "@/engine/types/combat";
import type { SeededRNG } from "@/engine/core/rng";
import { decideBoutTacticOverride } from "@/engine/npc/strategy/NPCStrategyService";
import type { OpponentTacticModel } from "@/engine/npc/types";
import { getOpponentDominantFamily } from "@/engine/npc/OpponentModel";
import {
  TACTIC_YOTSU_BELT_THRESHOLD,
  TACTIC_YOTSU_STANDARD_THRESHOLD,
  TACTIC_YOTSU_OSHI_THRESHOLD,
  TACTIC_OSHI_THRUST_THRESHOLD,
  TACTIC_OSHI_STANDARD_THRESHOLD,
  TACTIC_OSHI_YOTSU_THRESHOLD,
  TACTIC_HYBRID_YOTSU_THRESHOLD,
  TACTIC_HYBRID_OSHI_THRESHOLD,
  TACTIC_HYBRID_STANDARD_THRESHOLD,
} from "@/constants/engine/generation";
import { DESPERATE_LOSS_STREAK, DESPERATE_BASHO_LOSSES } from "@/constants/engine/physics";

export interface BoutAIContext {
  bashoDay?: number;
  rng: SeededRNG;
  /** CPU's current basho record. */
  cpuRecord?: { wins: number; losses: number };
  /** Heat from an active rivalry, if any. */
  rivalryHeat?: number;
  /** CPU fatigue (0-100). */
  fatigue?: number;
  /** Opponent fatigue (0-100). */
  opponentFatigue?: number;
  /** Learned model of the opponent's tactics. */
  opponentModel?: OpponentTacticModel;
  /** Pressure inferred from rank/record context. */
  rankPressure?: "demotion" | "promotion" | "neutral";
  /** Acting stable's banded basho posture (WS3 — phase01_basho_npc_tactics). */
  heyaPosture?: "conservative" | "standard" | "aggressive";
  /**
   * W N — opponent repeatedly wins the tachiai but loses the bout ("phase
   * two" letdown). Patient tactics outlast fast starters.
   */
  opponentFragile?: boolean;
  /** W O — this rikishi pulled a henka yesterday; avoid repeat stigma unless desperate. */
  usedHenkaYesterday?: boolean;
  /** W O — opponent pulled a henka yesterday; stay square / counter with OSHI_THRUST. */
  opponentUsedHenkaYesterday?: boolean;
}

/**
 * Original style/roll based CPU tactic selection.
 * Extracted here so BoutAI and the legacy `determineCPUTactic` share the same
 * base implementation deterministically.
 */
export function chooseBaseTactic(cpu: Rikishi, rng: SeededRNG): BoutTactic {
  const isYotsu = cpu.style === "yotsu";
  const isOshi = cpu.style === "oshi";
  const tech = cpu.stats?.technique ?? 50;
  const speed = cpu.stats?.speed ?? 50;
  const canNekodamashi = tech > 65 && speed > 65;

  const roll = rng.next();

  if (isYotsu) {
    if (canNekodamashi && roll >= 0.95) return "NEKODAMASHI";
    if (roll < TACTIC_YOTSU_BELT_THRESHOLD) return "YOTSU_BELT";
    if (roll < TACTIC_YOTSU_STANDARD_THRESHOLD) return "STANDARD";
    if (roll < TACTIC_YOTSU_OSHI_THRESHOLD) return "OSHI_THRUST";
    return "HENKA";
  } else if (isOshi) {
    if (canNekodamashi && roll >= 0.95) return "NEKODAMASHI";
    if (roll < TACTIC_OSHI_THRUST_THRESHOLD) return "OSHI_THRUST";
    if (roll < TACTIC_OSHI_STANDARD_THRESHOLD) return "STANDARD";
    if (roll < TACTIC_OSHI_YOTSU_THRESHOLD) return "YOTSU_BELT";
    return "HENKA";
  } else {
    // Hybrid / Other
    if (roll < TACTIC_HYBRID_YOTSU_THRESHOLD) return "YOTSU_BELT";
    if (roll < TACTIC_HYBRID_OSHI_THRESHOLD) return "OSHI_THRUST";
    if (roll < TACTIC_HYBRID_STANDARD_THRESHOLD) return "STANDARD";
    return "HENKA";
  }
}

const INTENSITY_TACTICS: BoutTactic[] = ["ALL_OUT", "OSHI_THRUST", "YOTSU_BELT"];
const DEFENSIVE_TACTICS: BoutTactic[] = ["DEFENSIVE_PULL", "HENKA", "STANDARD"];

/** W N — long losing skid or buried basho record → "desperate times, desperate measures". */
function isDesperate(r: Rikishi): boolean {
  return (
    (r.currentLossStreak ?? 0) >= DESPERATE_LOSS_STREAK ||
    (r.currentBashoLosses ?? 0) >= DESPERATE_BASHO_LOSSES
  );
}

function isHighFatigue(fatigue?: number): boolean {
  return fatigue !== undefined && fatigue > 70;
}

function isLowFatigue(fatigue?: number): boolean {
  return fatigue !== undefined && fatigue < 30;
}

/**
 * Choose the CPU tactic for a bout.
 * First applies the existing high-pressure override, then the base style/roll
 * tactic, then makes deterministic adjustments from opponent model, fatigue,
 * and rank pressure.
 */
export function chooseTactic(
  cpu: Rikishi,
  opponent: Rikishi | undefined,
  ctx: BoutAIContext
): BoutTactic {
  // 1. High-pressure override (rivalry, kachi/make-koshi precipice).
  if (ctx.cpuRecord && ctx.bashoDay !== undefined) {
    const override = decideBoutTacticOverride(ctx.cpuRecord, ctx.rivalryHeat ?? 0, ctx.bashoDay);
    if (override) {
      // Avoid ALL_OUT if the CPU is exhausted unless it is the final-day make-koshi precipice.
      if (
        override === "ALL_OUT" &&
        isHighFatigue(ctx.fatigue) &&
        !(ctx.bashoDay === 15 && ctx.cpuRecord.losses === 8)
      ) {
        // fall through to contextual selection
      } else {
        return override;
      }
    }
  }

  // 2. Base style/roll tactic.
  let tactic = chooseBaseTactic(cpu, ctx.rng);

  // 3. Opponent-model counter.
  if (ctx.opponentModel && opponent) {
    const dominantFamily = getOpponentDominantFamily(ctx.opponentModel);
    const counter = counterForFamily(dominantFamily);
    // If the base tactic does not counter the opponent's dominant family and
    // the CPU has the adaptability/speed to switch, nudge toward the counter.
    if (tactic !== counter && canExecuteTactic(cpu, counter)) {
      // Adopt the counter-tactic deterministically. The original roll still
      // governs the base tactic, keeping overall determinism intact.
      tactic = counter;
    }
  }

  // 4. Fatigue adjustments.
  if (isHighFatigue(ctx.fatigue) && INTENSITY_TACTICS.includes(tactic)) {
    // Exhausted rikishi fall back to a less demanding tactic.
    tactic = "STANDARD";
  }
  if (isLowFatigue(ctx.opponentFatigue) && DEFENSIVE_TACTICS.includes(tactic)) {
    // A fresh opponent is harder to trick; play standard instead.
    tactic = "STANDARD";
  }

  // 5. Rank pressure.
  if (ctx.rankPressure === "demotion" && tactic === "ALL_OUT") {
    tactic = "DEFENSIVE_PULL";
  }
  if (ctx.rankPressure === "promotion" && tactic === "HENKA" && !isDesperate(cpu)) {
    // Promotion runs avoid the crowd-disliked henka unless desperate.
    tactic = "OSHI_THRUST";
  }

  // 5b. Phase-two fragility — a fast starter who keeps fading late rewards
  // patience over trickery: sit tight and let the bout come to you.
  if (ctx.opponentFragile && tactic !== "STANDARD" && tactic !== "ALL_OUT") {
    tactic = "STANDARD";
  }

  // 5c. Post-henka scrutiny — avoid back-to-back sidesteps unless desperate,
  // and stay square (OSHI_THRUST counters HENKA) against yesterday's trickster.
  if (ctx.usedHenkaYesterday && tactic === "HENKA" && !isDesperate(cpu)) {
    tactic = "STANDARD";
  }
  if (ctx.opponentUsedHenkaYesterday && (tactic === "YOTSU_BELT" || tactic === "HENKA")) {
    tactic = canExecuteTactic(cpu, "OSHI_THRUST") ? "OSHI_THRUST" : "STANDARD";
  }

  // 6. Basho posture (WS3) — the heya's daily stance tempers tactic choice.
  if (ctx.heyaPosture === "conservative" && INTENSITY_TACTICS.includes(tactic)) {
    tactic = "STANDARD";
  } else if (
    ctx.heyaPosture === "aggressive" &&
    tactic === "STANDARD" &&
    !isHighFatigue(ctx.fatigue)
  ) {
    tactic = ctx.bashoDay !== undefined && ctx.bashoDay >= 13 ? "ALL_OUT" : "OSHI_THRUST";
  }

  return tactic;
}

function counterForFamily(family: "push" | "belt" | "trick" | "speed"): BoutTactic {
  switch (family) {
    case "push":
      return "YOTSU_BELT"; // belt counters push
    case "belt":
      // trick counters belt — through the pull/slapdown stance, not the
      // one-shot sidestep: instant tachiai henka is a rare gambit in real
      // sumo, while mid-bout pulls against a committed belt fighter are the
      // classic anti-yotsu weapon (and flow through the calibrated kimarite
      // channels rather than an uncalibrated instant-resolution path).
      return "DEFENSIVE_PULL";
    case "trick":
      return "OSHI_THRUST"; // push counters trick
    case "speed":
      return "YOTSU_BELT"; // belt nullifies speed angles
    default:
      return "STANDARD";
  }
}

function canExecuteTactic(cpu: Rikishi, tactic: BoutTactic): boolean {
  const stats = cpu.stats;
  switch (tactic) {
    case "OSHI_THRUST":
      return (stats?.power ?? 50) >= 40;
    case "YOTSU_BELT":
      return (stats?.technique ?? 50) >= 40;
    case "HENKA":
      return (stats?.speed ?? 50) >= 40;
    default:
      return true;
  }
}

/**
 * Backwards-compatible wrapper that preserves the original `determineCPUTactic`
 * signature. Used by callers that only have the CPU rikishi and RNG.
 */
export function chooseTacticForCPU(cpu: Rikishi, rng: SeededRNG): BoutTactic {
  return chooseTactic(cpu, undefined, { rng });
}
