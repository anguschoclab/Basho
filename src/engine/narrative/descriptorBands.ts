/**
 * File Name: src/engine/narrative/descriptorBands.ts
 * Status: REFACTORED / SERVICE-ORIENTED
 *
 * This is now a barrel file that delegates to the centralized NarrativeEngine.
 *
 * Goal: No monoliths, 100% de-duplication.
 */

import { NarrativeService } from "@/engine/narrative/NarrativeService";
import { SeededRNG } from "@/engine/core/rng";
import type { Rikishi } from "@/engine/types/rikishi";

// --- AUTHORITATIVE DELEGATION ---
export * from "@/engine/narrative/NarrativeBands";
export * from "@/engine/narrative/NarrativeProse";
export * from "@/engine/narrative/NarrativeService";

/**
 * Public helper for resolving stats to bands with hysteresis (Backward compatible).
 */
export function toStatBand(
  value: number,
  prev?: import("./NarrativeBands").StatBand
): import("./NarrativeBands").StatBand {
  return NarrativeService.getStatBand(value, prev);
}

/**
 * Public helper for resolving fatigue (Backward compatible).
 */
export function toFatigueBand(
  value: number,
  prev?: import("./NarrativeBands").FatigueBand
): import("./NarrativeBands").FatigueBand {
  return NarrativeService.getFatigueBand(value, prev);
}

/**
 * Public helper for resolving potential (Backward compatible).
 */
export function toPotentialBand(
  talentSeed: number | undefined,
  prev?: import("./NarrativeBands").PotentialBand
): import("./NarrativeBands").PotentialBand {
  return NarrativeService.getPotentialBand(talentSeed, prev);
}

/**
 * Public helper for resolving rivalry heat (Backward compatible).
 */
export function toRivalryHeatBand(
  value: number,
  prev?: import("./NarrativeBands").RivalryHeatBand
): import("./NarrativeBands").RivalryHeatBand {
  return NarrativeService.getRivalryHeatBand(value, prev);
}

/**
 * Public helper for resolving scandal level (Backward compatible).
 */
export function toScandalBand(
  value: number,
  prev?: import("./NarrativeBands").ScandalBand
): import("./NarrativeBands").ScandalBand {
  return NarrativeService.getScandalBand(value, prev);
}

/**
 * Public helper for resolving prize amounts to bands (direct lookup — no 0–100 clamp).
 */
export function toPrizeBand(amount: number): import("./NarrativeBands").PrizeBand {
  return NarrativeService.getPrizeBand(amount);
}

/**
 * Public helper for resolving trait scores (Backward compatible).
 */
export function toTraitBand(
  value: number,
  prev?: import("./NarrativeBands").TraitBand
): import("./NarrativeBands").TraitBand {
  return NarrativeService.getTraitBand(value, prev);
}

/**
 * Unified Rikishi Descriptor (Legacy support).
 */
export interface RikishiDescriptor {
  powerBand: import("./NarrativeBands").StatBand;
  speedBand: import("./NarrativeBands").StatBand;
  balanceBand: import("./NarrativeBands").StatBand;
  techniqueBand: import("./NarrativeBands").StatBand;
  conditionBand: string; // Legacy
  fatigueBand: import("./NarrativeBands").FatigueBand;
  momentumBand: import("./NarrativeBands").MomentumBand;
  potentialBand?: import("./NarrativeBands").PotentialBand;
  ageBand?: import("./NarrativeBands").AgeBand;
  experienceBand?: import("./NarrativeBands").ExperienceBand;
  weightBand?: import("./NarrativeBands").WeightBand;
  heightBand?: import("./NarrativeBands").HeightBand;
  archetypeLabel?: { label: string; description: string };
  injuryModifiers?: string[];
}

/**
 * To rikishi descriptor (Legacy support).
 */
export function toRikishiDescriptor(
  _rng: SeededRNG,
  r: Rikishi,
  prev: RikishiDescriptor | undefined,
  year: number
): RikishiDescriptor {
  const next: RikishiDescriptor = {
    powerBand: NarrativeService.getStatBand(r.stats.power, prev?.powerBand),
    speedBand: NarrativeService.getStatBand(r.stats.speed, prev?.speedBand),
    balanceBand: NarrativeService.getStatBand(r.stats.balance, prev?.balanceBand),
    techniqueBand: NarrativeService.getStatBand(r.stats.technique, prev?.techniqueBand),
    conditionBand: "peak", // Simplified legacy field
    fatigueBand: NarrativeService.getFatigueBand(r.fatigue, prev?.fatigueBand),
    momentumBand: NarrativeService.getMomentumBand(r.momentum),
    potentialBand: NarrativeService.getPotentialBand(r.talentSeed, prev?.potentialBand),
    // Canonical world-age: year - birthYear. The pre-cleanup read
    // (`r.age ?? 25`) consumed the derived age artifact — annually mirrored
    // at best, so narrative bands lagged reality by up to a year and read
    // the 25-default wherever the mirror had never run.
    ageBand: NarrativeService.getAgeBand(year - r.birthYear, prev?.ageBand),
    experienceBand: NarrativeService.getExperienceBand(
      r.stats.experience ?? 0,
      prev?.experienceBand
    ),
    weightBand: NarrativeService.getWeightBand(r.weight ?? 150, prev?.weightBand),
    heightBand: NarrativeService.getHeightBand(r.height ?? 180, prev?.heightBand),
    archetypeLabel: undefined, // Simplified legacy field
    injuryModifiers: r.injured ? [getInjuryModifier(r)] : [],
  };
  // Reference preservation (D6 write-volume residual): the descriptor is
  // recomputed daily but content-identical almost always. Returning `prev`
  // when every field matches lets producers skip the write with a cheap
  // reference check — deepMerge has no reference-equality short-circuit, so
  // a content-identical fresh object still costs full recursion +
  // re-allocation downstream. Band computation is a pure function of
  // (stat, prevBand) hysteresis inputs, so identical content is guaranteed
  // identical output; nothing mutates descriptors in place (verified by
  // grep 2026-12-22).
  if (prev && descriptorContentEqual(next, prev)) return prev;
  return next;
}

function descriptorContentEqual(a: RikishiDescriptor, b: RikishiDescriptor): boolean {
  // Strict array identity semantics: undefined ≠ [] — the freshly computed
  // descriptor always carries a defined injuryModifiers array, so a prev
  // lacking the key must NOT match (the original always-on reconstruction
  // normalized such state to the defined array; preserving that exact
  // behavior keeps the conversion byte-equivalent on legacy states too).
  const aInjury = a.injuryModifiers;
  const bInjury = b.injuryModifiers;
  const injuryEqual =
    aInjury === bInjury ||
    (aInjury !== undefined &&
      bInjury !== undefined &&
      aInjury.length === bInjury.length &&
      aInjury.every((modifier, index) => modifier === bInjury[index]));
  return (
    injuryEqual &&
    a.powerBand === b.powerBand &&
    a.speedBand === b.speedBand &&
    a.balanceBand === b.balanceBand &&
    a.techniqueBand === b.techniqueBand &&
    a.conditionBand === b.conditionBand &&
    a.fatigueBand === b.fatigueBand &&
    a.momentumBand === b.momentumBand &&
    a.potentialBand === b.potentialBand &&
    a.ageBand === b.ageBand &&
    a.experienceBand === b.experienceBand &&
    a.weightBand === b.weightBand &&
    a.heightBand === b.heightBand &&
    a.archetypeLabel === b.archetypeLabel
  );
}

function getInjuryModifier(r: Rikishi): string {
  const inj = r.injuryStatus;
  const severity = inj?.severity;
  if (severity === "serious") return "sidelined";
  if (severity === "moderate") return "hampered";
  return "taped_up";
}
