/**
 * Succession aging and retirement effects.
 *
 * Extracted from DynastyService.ts in the Wave 6 monolith split — these
 * functions form the retirement/aging responsibility: ironman career
 * termination, sanyo advisor expiry, and retirement dynasty-record
 * construction. Leaf-ward by design: they are called BY the succession
 * orchestration and never call back into it.
 */

import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";
import type { DynastyRecord } from "@/engine/types/dynasty";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { TrainingPhilosophyService } from "@/engine/legacy/TrainingPhilosophyService";

/** Ends the run in ironman career mode when the player's oyakata is forced out. */
export function endIronmanCareer(
  world: WorldState,
  builder: ImpactBuilder,
  heya: Heya,
  oyakata: Oyakata,
  reason: string
): boolean {
  if (heya.id !== world.playerHeyaId) return false;
  if (world.settings?.careerMode !== "ironman") return false;
  builder.updateWorldField("gameOver", {
    reason: `${oyakata.name} is forced to step down: ${reason}.`,
    oyakataName: oyakata.name,
    year: world.year,
  });
  builder.logEvent(
    "LIFECYCLE_EVENT",
    "discipline",
    {
      incident: "ironman_career_end",
      status: "retired",
      reason: `${oyakata.name}'s career is over: ${reason}. Ironman mode — the run ends here.`,
      heyaId: heya.id,
    },
    { heyaId: heya.id, importance: "headline" }
  );
  return true;
}

/** Retires sanyo advisors whose advisory term has expired. */
export function expireSanyoAdvisors(world: WorldState, builder: ImpactBuilder): void {
  for (const o of world.oyakata?.values() ?? []) {
    if (
      o.elderStatus === "sanyo" &&
      !o.retirementYear &&
      world.year >= (o.sanyoExpiryYear ?? Number.POSITIVE_INFINITY)
    ) {
      builder.updateOyakata(o.id, { retirementYear: world.year });
      builder.logEvent(
        "GOVERNANCE_RULING",
        "narrative",
        {
          incident: "sanyo_advisory_complete",
          shikona: o.name,
          reason: `${o.name} completed his sanyo advisory term at 70 (JSA).`,
        },
        { heyaId: o.heyaId }
      );
    }
  }
}

/** Writes the DynastyRecord for the retiring Oyakata's completed reign. */
export function buildRetirementDynastyRecord(
  world: WorldState,
  heya: Heya,
  currentOyakata: Oyakata
): DynastyRecord {
  const reignFrom = world.year - (currentOyakata.yearsInCharge ?? 0);
  return {
    era: (heya.dynasty?.length ?? 0) + 1,
    oyakataId: currentOyakata.id,
    oyakataName: currentOyakata.name,
    reignFrom,
    reignTo: world.year,
    achievementsInReign: {
      yushoCount: heya.historicalYusho ?? 0,
      globalCupWins: (world.narrative.chronicle?.globalCups ?? []).filter(
        (c) => c.championHeya === heya.id && c.year >= reignFrom && c.year <= world.year
      ).length,
      hofInductees: (world.history.hallOfFame?.inductees ?? [])
        .filter(
          (i) =>
            i.inductionYear >= reignFrom &&
            i.inductionYear <= world.year &&
            (world.rikishi.get(i.rikishiId)?.heyaId ??
              world.historicalRikishi.get(i.rikishiId)?.heyaId) === heya.id
        )
        .map((i) => i.shikona),
      boardSeatsWon: currentOyakata.tenure?.boardSeatsWon ?? 0,
    },
    trainingPhilosophyAtReign: heya.trainingPhilosophy ?? TrainingPhilosophyService.getDefault(),
  };
}
