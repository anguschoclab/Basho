import { compareCivilDates, diffDaysCivil, type CivilDate } from "@/engine/calendar/civilDate";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { mergeImpacts } from "@/engine/core/impactMerge";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { WorldState } from "@/engine/types/world";
import { executeScheduledCulturalActions } from "@/engine/uranai/culturalActions";

/** Chronological cultural maintenance for one entered civil date. */
export function prepareCultureForDate(world: WorldState, date: CivilDate): StateImpact {
  const impacts: StateImpact[] = [];
  const scheduled = executeScheduledCulturalActions(world, date);
  impacts.push(...scheduled.impacts);

  let working = resolveImpacts(world, impacts);
  for (const heyaId of Object.keys(working.culture?.heyas ?? {}).sort()) {
    const active = working.culture?.heyas?.[heyaId]?.activeEffects ?? {};
    const removals: typeof active = {};
    let changed = false;
    for (const [personId, effect] of Object.entries(active)) {
      if (compareCivilDates(date, effect.expiresOn) > 0) {
        removals[personId] = undefined as never;
        changed = true;
      }
    }
    if (changed) {
      const impact = createImpactBuilder("cultureDate.expiry").patchHeyaCulture(heyaId, {
        activeEffects: removals,
      }).build();
      impacts.push(impact);
      working = resolveImpacts(working, [impact]);
    }
  }
  return mergeImpacts(impacts);
}

/** Days until the next due scheduled action or active-effect expiry; 0 when today is a breakpoint. */
export function daysUntilNextCultureBreakpoint(world: WorldState, date: CivilDate): number {
  let best = Number.POSITIVE_INFINITY;
  for (const culture of Object.values(world.culture?.heyas ?? {})) {
    for (const action of Object.values(culture.scheduledActions ?? {})) {
      if (action.status !== "scheduled") continue;
      const delta = diffDaysCivil(date, action.date);
      if (delta >= 0) best = Math.min(best, delta);
    }
    for (const effect of Object.values(culture.activeEffects ?? {})) {
      const delta = diffDaysCivil(date, effect.expiresOn);
      if (delta >= 0) best = Math.min(best, delta);
    }
  }
  return Number.isFinite(best) ? best : Number.MAX_SAFE_INTEGER;
}
