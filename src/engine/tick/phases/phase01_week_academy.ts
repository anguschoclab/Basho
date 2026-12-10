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

/** Academy prospects age out of the youth pipeline — a 20-year-old either
 * debuts or leaves the development system (nothing ages prospects in stored
 * state, so effective age derives from enrollment). */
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
    if (heya.id === world.playerHeyaId) continue;
    const ready = academy.prospects.find(
      (p) =>
        p.currentAbility >= p.potential || p.age + (world.year - p.enrolledAtYear) >= ACADEMY_AGEOUT
    );
    if (ready) {
      builder.merge(promoteIntake(world, heya.id, ready.id));
    }
  }

  return builder.build();
}
