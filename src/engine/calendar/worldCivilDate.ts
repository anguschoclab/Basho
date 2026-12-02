import type { CivilDate } from "@/engine/calendar/civilDate";
import type { WorldState } from "@/engine/types/world";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";

/** Complete civil date represented by the world's calendar fields. */
export function getWorldCivilDate(world: WorldState): CivilDate {
  return {
    year: world.calendar?.year ?? world.year ?? DEFAULT_START_YEAR,
    month: world.calendar?.month ?? 1,
    day: world.calendar?.currentDay ?? 1,
  };
}
