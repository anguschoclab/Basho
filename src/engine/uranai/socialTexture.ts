import type { WorldState } from "@/engine/types/world";
import { assessAishoCompatibility, type CompatibilityBand } from "@/engine/uranai/compatibility";

export interface StableAishoClimate {
  pairCount: number;
  averageScore: number;
  climate: "cohesive" | "warm" | "mixed" | "brittle" | "unformed";
  summary: string;
  notablePairs: Array<{
    personAId: string;
    personBId: string;
    targetAName: string;
    targetBName: string;
    band: CompatibilityBand;
    score: number;
    note: string;
  }>;
  /** Compatibility is social folklore and narrative vocabulary only. */
  objectiveAbilityEffect: false;
}

function rikishiName(rikishi: { shikona?: string; name?: string; id: string }): string {
  return rikishi.shikona ?? rikishi.name ?? rikishi.id;
}

/** Aggregate roster compatibility into a bounded social-texture reading.
 * This deliberately does not feed training, bout physics, morale math, or any
 * objective ability model. */
export function assessStableAishoClimate(world: WorldState, heyaId: string): StableAishoClimate {
  const roster = Array.from(world.rikishi.values())
    .filter(
      (rikishi) =>
        rikishi.heyaId === heyaId &&
        !rikishi.isRetired &&
        rikishi.personId &&
        world.personIdentities?.has(rikishi.personId)
    )
    .sort((a, b) => a.id.localeCompare(b.id));
  const pairs: StableAishoClimate["notablePairs"] = [];
  let total = 0;
  let count = 0;
  for (let i = 0; i < roster.length; i += 1) {
    for (let j = i + 1; j < roster.length; j += 1) {
      const a = roster[i];
      const b = roster[j];
      const personA = a.personId ? world.personIdentities?.get(a.personId) : undefined;
      const personB = b.personId ? world.personIdentities?.get(b.personId) : undefined;
      if (!personA || !personB) continue;
      const result = assessAishoCompatibility(personA, personB, {
        includeBloodTypeFolklore: false,
      });
      total += result.score;
      count += 1;
      pairs.push({
        personAId: personA.id,
        personBId: personB.id,
        targetAName: rikishiName(a),
        targetBName: rikishiName(b),
        band: result.band,
        score: result.score,
        note: result.dimensions.sukuyo,
      });
    }
  }
  if (count === 0) {
    return {
      pairCount: 0,
      averageScore: 0,
      climate: "unformed",
      summary: "Too few paired personalities are present for stable aishō folklore.",
      notablePairs: [],
      objectiveAbilityEffect: false,
    };
  }
  const averageScore = Math.round((total / count) * 100) / 100;
  const climate =
    averageScore >= 1
      ? "cohesive"
      : averageScore >= 0.35
        ? "warm"
        : averageScore <= -0.75
          ? "brittle"
          : "mixed";
  const notablePairs = pairs
    .sort(
      (a, b) => Math.abs(b.score) - Math.abs(a.score) || a.targetAName.localeCompare(b.targetAName)
    )
    .slice(0, 4);
  return {
    pairCount: count,
    averageScore,
    climate,
    summary: `Traditional compatibility folklore reads the stable climate as ${climate} across ${count} pairings (average ${averageScore}). This is social vocabulary for interviews and relationships only; it never changes talent, training, health, or bout outcomes.`,
    notablePairs,
    objectiveAbilityEffect: false,
  };
}
