/**
 * PerceptionPresenter.ts — Logic for transforming raw engine state into UI perceptions.
 * This prevents "Perception Logic Leakage" into React components.
 */

import { Rikishi } from "@/engine/types/rikishi";
import { MediaTone } from "@/engine/types/media";
import { MEDIA_HEAT_COLORS, PERCEPTION_TICKS } from "@/constants/ui/drawingPalette";

export type HealthBadge = "Fresh" | "Worn" | "Struggling" | "Critical" | "Recovering";

/**
 * Maps numeric health/injury state to UI badge.
 */
export function getHealthBadge(rikishi: Rikishi): HealthBadge {
  if (rikishi.injured && rikishi.injuryWeeksRemaining > 0) return "Recovering";

  const stamina = rikishi.stats?.stamina ?? 50;
  const fatigue = rikishi.fatigue ?? 0;
  const health = stamina - fatigue;

  if (health >= 80) return "Fresh";
  if (health >= 50) return "Worn";
  if (health >= 20) return "Struggling";
  return "Critical";
}

/**
 * Maps heat score to UI label.
 */
/** Media-heat display bands — per-rikishi press attention, a separate
 *  concept from pairwise rivalry heat (RIVALRY_HEAT_BANDS) and from the
 *  NPC aggregate perception bands in engine/npc/perception.ts. */
export type MediaHeatDisplayBand = "redHot" | "rising" | "notable" | "underTheRadar";

export const MEDIA_HEAT_RED_HOT_MIN = 85;
export const MEDIA_HEAT_RISING_MIN = 60;
export const MEDIA_HEAT_NOTABLE_MIN = 30;

/** Ordered hottest-first; the first band whose `min` the heat meets wins. */
export const MEDIA_HEAT_BANDS: ReadonlyArray<{
  band: MediaHeatDisplayBand;
  min: number;
  label: string;
}> = [
  { band: "redHot", min: MEDIA_HEAT_RED_HOT_MIN, label: "Red Hot" },
  { band: "rising", min: MEDIA_HEAT_RISING_MIN, label: "Rising" },
  { band: "notable", min: MEDIA_HEAT_NOTABLE_MIN, label: "Notable" },
  { band: "underTheRadar", min: -Infinity, label: "Under the Radar" },
];

export function getMediaHeatLabel(heat: number): { label: string; color: string } {
  for (const { band, min, label } of MEDIA_HEAT_BANDS) {
    if (heat >= min) return { label, color: MEDIA_HEAT_COLORS[band] };
  }
  return { label: "Under the Radar", color: MEDIA_HEAT_COLORS.underTheRadar };
}

/**
 * Color mapping for media tones.
 */
export function getMediaToneColor(tone: MediaTone): string {
  switch (tone) {
    case "praise":
      return PERCEPTION_TICKS.technique; // emerald-400
    case "hype":
      return PERCEPTION_TICKS.strength; // pink-400
    case "concern":
      return PERCEPTION_TICKS.agility; // amber-400
    case "controversy":
      return PERCEPTION_TICKS.hinkaku; // red-400
    case "disrespect":
      return PERCEPTION_TICKS.intelligence; // gray-400
    default:
      return PERCEPTION_TICKS.default; // slate-400
  }
}
