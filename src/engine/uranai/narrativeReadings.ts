import { compareCivilDates, diffDaysCivil } from "@/engine/calendar/civilDate";
import { getWorldCivilDate } from "@/engine/calendar/worldCivilDate";
import type { Rikishi } from "@/engine/types/rikishi";
import type { CulturalReading } from "@/engine/types/uranai";
import type { WorldState } from "@/engine/types/world";

/** Latest observer-visible cultural reading for a rikishi within a bounded
 * recency window. This is narrative-safe state: readings are already generated
 * from consultation outcomes and contain no raw hidden belief values. */
export function recentCulturalReadingForRikishi(
  world: WorldState,
  rikishi: Rikishi,
  maxAgeDays = 7
): CulturalReading | undefined {
  const personId = rikishi.personId;
  if (!personId) return undefined;
  const readings = world.narrative.culture?.heyas?.[rikishi.heyaId]?.readings;
  if (!readings) return undefined;
  const today = getWorldCivilDate(world);
  return Object.values(readings)
    .filter((reading) => {
      if (reading.personId !== personId) return false;
      const ageDays = diffDaysCivil(reading.date, today);
      return ageDays >= 0 && ageDays <= maxAgeDays;
    })
    .sort((a, b) => compareCivilDates(b.date, a.date) || a.actionKey.localeCompare(b.actionKey))[0];
}
