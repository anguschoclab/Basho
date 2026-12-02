import { compareCivilDates } from "@/engine/calendar/civilDate";
import { getWorldCivilDate } from "@/engine/calendar/worldCivilDate";
import type { Rikishi } from "@/engine/types/rikishi";
import type { CulturalActiveEffect } from "@/engine/types/uranai";
import type { WorldState } from "@/engine/types/world";

/** Resolve the currently active cultural effect for a rikishi's canonical
 * person, scoped strictly to the heya that purchased it and its expiry date. */
export function getActiveCulturalEffect(world: WorldState | undefined, rikishi: Rikishi): CulturalActiveEffect | undefined {
  if (!world || !rikishi.personId) return undefined;
  const effect = world.culture?.heyas?.[rikishi.heyaId]?.activeEffects?.[rikishi.personId];
  if (!effect) return undefined;
  return compareCivilDates(getWorldCivilDate(world), effect.expiresOn) <= 0 ? effect : undefined;
}

/** Apply the tiny bounded ritual-confidence effect to a bout clone only. */
export function applyCulturalBoutEffect(world: WorldState | undefined, rikishi: Rikishi): Rikishi {
  const effect = getActiveCulturalEffect(world, rikishi);
  if (!effect || effect.boutEfficiency === 1) return { ...rikishi, stats: { ...rikishi.stats } };
  const mult = Math.min(1.005, Math.max(0.995, effect.boutEfficiency));
  return {
    ...rikishi,
    stats: {
      ...rikishi.stats,
      power: rikishi.stats.power * mult,
      speed: rikishi.stats.speed * mult,
      technique: rikishi.stats.technique * mult,
      balance: rikishi.stats.balance * mult,
      stamina: rikishi.stats.stamina * mult,
      mental: rikishi.stats.mental * mult,
    },
  };
}

/** Bounded training multiplier consumed by the weekly training pipeline. */
export function culturalTrainingMultiplier(world: WorldState, rikishi: Rikishi): number {
  const effect = getActiveCulturalEffect(world, rikishi);
  if (!effect) return 1;
  return Math.min(1.01, Math.max(0.99, effect.trainingMultiplier));
}
