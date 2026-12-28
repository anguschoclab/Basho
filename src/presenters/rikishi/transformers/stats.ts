/**
 * Stats Transformer
 * =================
 * Transforms rikishi stats, bands, and perceived stats.
 */

import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";
import { SeededRNG } from "@/engine/core/rng";
import { NarrativeService } from "@/engine/narrative/NarrativeService";
import { perceivedPA } from "@/engine/recruitment/perceivedAbility";
import { getCareerPhase } from "@/engine/training/TrainingMath";
import type {
  RikishiStatusDTO,
  RikishiBandsDTO,
  RikishiPerceivedStatsDTO,
  RikishiDescriptorDTO,
} from "@/presenters/rikishi/types";
import { toRikishiDescriptor } from "@/engine/narrative/descriptorBands";
import { rikishiAge } from "@/presenters/rikishi/transformers/identity";
import { calculateInjurySummary } from "@/presenters/rikishi/transformers/injury";

/**
 * Transform status fields (injury, condition, etc.)
 */
export function toStatusDTO(r: Rikishi, rng: SeededRNG, world?: WorldState): RikishiStatusDTO {
  const heya = world?.heyas.get(r.heyaId);
  const focus = world?.training?.heyaStates
    ?.get(r.heyaId)
    ?.focusSlots?.find((f) => f.rikishiId === r.id)?.focusType;
  return {
    isRetired: r.isRetired ?? false,
    isInjured: r.injured,
    isTrainee: r.isTrainee === true ? true : undefined,
    injurySummary: calculateInjurySummary(rng, r),
    condition: r.condition,
    motivation: r.motivation,
    fatigue: r.fatigue,
    councilWarnings: r.councilWarnings ?? 0,
    loyaltyBand: r.agency?.loyaltyBand,
    diet: r.diet ?? heya?.welfareState?.activeDiet,
    effortLevel: r.effortLevel,
    trainingFocus: focus,
  };
}

/**
 * Transform stat bands.
 */
export function toBandsDTO(r: Rikishi, rng: SeededRNG, world?: WorldState): RikishiBandsDTO {
  const age = rikishiAge(r, world);
  return {
    powerBand: NarrativeService.getStatLabelForValue(rng, r.stats.power),
    techniqueBand: NarrativeService.getStatLabelForValue(rng, r.stats.technique),
    speedBand: NarrativeService.getStatLabelForValue(rng, r.stats.speed),
    balanceBand: NarrativeService.getStatLabelForValue(rng, r.stats.balance),
    momentum: r.momentum,
    careerPhase: getCareerPhase(r.stats.experience),
    ageBand: NarrativeService.getAgeBand(age),
    weightBand: NarrativeService.getWeightBand(r.weight ?? 0),
    heightBand: NarrativeService.getHeightBand(r.height ?? 0),
  };
}

/**
 * Transform perceived stats (UI labels).
 */
export function toPerceivedStatsDTO(r: Rikishi, rng: SeededRNG): RikishiPerceivedStatsDTO {
  return {
    strength: NarrativeService.getStatLabelForValue(rng, r.stats?.power),
    technique: NarrativeService.getStatLabelForValue(rng, r.stats?.technique),
    speed: NarrativeService.getStatLabelForValue(rng, r.stats?.speed),
    stamina: NarrativeService.getStatLabelForValue(rng, r.stats?.stamina),
    mental: NarrativeService.getStatLabelForValue(rng, r.stats?.mental),
    adaptability: NarrativeService.getStatLabelForValue(rng, r.stats?.adaptability),
    balance: NarrativeService.getStatLabelForValue(rng, r.stats?.balance),
  };
}

/** Alias for backward compatibility with monolith */
export const calculatePerceivedStats = toPerceivedStatsDTO;

/**
 * Transform descriptors and potential bands.
 */
export function toDescriptorDTO(
  r: Rikishi,
  rng: SeededRNG,
  world?: WorldState
): RikishiDescriptorDTO {
  const age = rikishiAge(r, world);
  // Fogged lens — perceived PA (0–200) rescaled to the legacy 0–100 seed
  // domain; never the hidden talentSeed. Neutral 50 when no observer exists.
  const perceivedSeed = world?.playerHeyaId ? perceivedPA(world, world.playerHeyaId, r) / 2 : 50;
  return {
    // The no-world DTO fallback reconstructs the historical 25-year-old
    // band default explicitly; with a world, the year is canonical.
    descriptor: toRikishiDescriptor(rng, r, r.descriptor, world?.year ?? r.birthYear + 25),
    potentialBand: NarrativeService.getPotentialBand(perceivedSeed),
    // Engine condition/motivation are 0-100; the descriptor bands are 0-1.
    conditionDescriptor: NarrativeService.getConditionDescriptor(rng, (r.condition ?? 50) / 100)
      .label,
    moraleDescriptor: NarrativeService.getMoraleDescriptor(rng, (r.motivation ?? 50) / 100).label,
    potentialDescriptor: NarrativeService.getPotentialDescriptor(rng, perceivedSeed).label,
    ageDescriptor: NarrativeService.getAgeLabel(rng, NarrativeService.getAgeBand(age)),
    weightDescriptor: NarrativeService.getWeightLabel(
      rng,
      NarrativeService.getWeightBand(r.weight ?? 0)
    ),
    heightDescriptor: NarrativeService.getHeightLabel(
      rng,
      NarrativeService.getHeightBand(r.height ?? 0)
    ),
  };
}
