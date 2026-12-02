import type { StateImpact } from "@/engine/core/StateImpact";
import type { WorldState } from "@/engine/types/world";
import { getWorldCivilDate } from "@/engine/calendar/worldCivilDate";
import { prepareCultureForDate } from "@/engine/uranai/datePreparation";

/** Daily chronological culture phase: due rituals, expiry, observances. Runs immediately after calendar preflight. */
export function phase01_culture_date(world: WorldState): StateImpact {
  return prepareCultureForDate(world, getWorldCivilDate(world));
}
