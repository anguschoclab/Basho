/**
 * phase01_week_academy.ts — Pipeline Phase: Youth Academy Weekly Development.
 *
 * Calls applyWeeklyDevelopment for each heya that has a youth academy.
 * Runs during the off-season weekly pipeline.
 */
import type { WorldState } from "@/engine/types/world";
import type { StateImpact } from "@/engine/core/StateImpact";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import {
  applyWeeklyDevelopment,
  getYouthAcademy,
  promoteIntake,
} from "@/engine/recruitment/YouthAcademyService";
import { getHeyaRosterTarget } from "@/engine/generation/RecruitmentController";

/** Academy prospects age out of the youth pipeline — a 20-year-old either
 * debuts or leaves the development system (nothing keeps prospect ages in
 * stored state, so effective age derives from enrollment). */
const ACADEMY_AGEOUT = 20;

export function phase01_week_academy(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase01_week_academy");

  for (const heya of world.heyas.values()) {
    const academy = getYouthAcademy(heya);
    if (!academy || academy.prospects.length === 0) continue;

    const impact = applyWeeklyDevelopment(world, heya.id);
    builder.merge(impact);

    // NPC auto-graduation — promoteIntake exists only on the player command
    // path, so without this NPC academies never produce a single graduate
    // (parity gap: academy grads were zero across multi-year diagnostics).
    // One graduation per heya per week: promoteIntake rewrites the whole
    // academy prospect list from its input snapshot, so two promotions in
    // one pass would resurrect the first prospect while keeping its rikishi
    // (last-write-wins clone). Ceiling detection lags development by one
    // week — negligible.
    //
    // Demand coupling: graduation respects the heya's rosterTarget headroom,
    // not just the hard roster cap — academies substitute for vacancy intake
    // in thin stables rather than inflating full ones. The un-gated pipeline
    // injected ~40-70/yr demand-insensitively, holding population ~30% above
    // target permanently and displacing the vacancy/scouting recruitment
    // loop entirely (post-fix probe: gap=0 for 10 straight years, mean
    // roster drifting 15.5 → 17.7, big-stable count doubling). Aging-out
    // prospects with no headroom wash out — a 20-year-old who can't debut
    // leaves the sport (real JSA pattern); the academy investment is lost,
    // which is the intended risk of the system. The player heya keeps manual
    // control — overshooting target is the player's economic decision.
    if (heya.id === world.playerHeyaId) continue;
    const rosterSize = heya.rikishiIds?.length ?? 0;
    const hasHeadroom = rosterSize < getHeyaRosterTarget(heya);
    const effectiveAge = (p: { age: number; enrolledAtYear: number }) =>
      p.age + (world.year - p.enrolledAtYear);
    const ready = hasHeadroom
      ? academy.prospects.find(
          (p) => p.currentAbility >= p.potential || effectiveAge(p) >= ACADEMY_AGEOUT
        )
      : undefined;
    if (ready) {
      builder.merge(promoteIntake(world, heya.id, ready.id));
      continue;
    }
    // Washout: aging-out with no headroom leaves the sport, ceilinged or
    // not — at 20 there is no more waiting. Rewrite the prospect list off
    // the PRE-development snapshot — the development write already merged
    // above uses the same base shape, so composing here is consistent
    // last-write-wins on the same field.
    const agingOutBlocked = academy.prospects.filter((p) => effectiveAge(p) >= ACADEMY_AGEOUT);
    if (!hasHeadroom && agingOutBlocked.length > 0) {
      const washedIds = new Set(agingOutBlocked.map((p) => p.id));
      builder.updateHeya(heya.id, {
        youthAcademy: {
          ...academy,
          prospects: academy.prospects.filter((p) => !washedIds.has(p.id)),
        },
      });
    }
  }

  return builder.build();
}
