/**
 * Legacy-tier derivation, training bonuses, and dynasty reporting.
 *
 * Extracted from DynastyService.ts in the Wave 6 monolith split — these
 * three functions form the lineage-effects responsibility: pure reads over
 * heya dynasty state with no succession-execution logic. DynastyService
 * retains eligibility, retirement/aging, heir loans, and trustee/fallback.
 */

import type { WorldState } from "@/engine/types/world";
import { getHeya } from "@/engine/core/queries";
import { TrainingPhilosophyService } from "@/engine/legacy/TrainingPhilosophyService";

/** Derives the legacy tier from yusho count and succession depth. */
export function deriveLegacyTier(
  heya: ReturnType<WorldState["heyas"]["get"]> & object,
  successionCount: number
): "emerging" | "established" | "dynasty" | "legend" {
  const yusho = heya.historicalYusho ?? 0;
  if (successionCount >= 5 && yusho >= 20) return "legend";
  if (successionCount >= 3 && yusho >= 10) return "dynasty";
  if (successionCount >= 1 && yusho >= 3) return "established";
  return "emerging";
}

/**
 * Returns the training multiplier bonus granted by a stable's legacy tier.
 * Dynasty tier gives +5% as per the design decision.
 */
export function getLegacyTierTrainingBonus(tier: string | undefined): number {
  switch (tier) {
    case "legend":
      return 1.1; // +10%
    case "dynasty":
      return 1.05; // +5%
    case "established":
      return 1.02;
    default:
      return 1.0;
  }
}

/** Builds the dynasty report for the Chronicle Room; null when no dynasty or bankrupt. */
export function generateDynastyReport(world: WorldState, heyaId: string) {
  const heya = getHeya(world, heyaId);
  if (!heya?.dynasty) return null;

  // Bankrupt stables get a "Scholarship Quota" of at least 1 (A6.2)
  if (heya.funds < 0) return null;

  return {
    eras: heya.dynasty,
    currentEra: heya.dynasty.length + 1,
    totalYusho: heya.historicalYusho ?? 0,
    legacyTier: heya.legacyTier ?? "emerging",
    trainingPhilosophy: heya.trainingPhilosophy ?? TrainingPhilosophyService.getDefault(),
    trainingBonus: getLegacyTierTrainingBonus(heya.legacyTier),
  };
}
