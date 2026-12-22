/**
 * holidayDigestProjections.ts — projects holiday return digest for Dashboard.
 *
 * Reads HOLIDAY_RETURN events from the event log to surface a digest
 * of what happened while the player was on holiday.
 */
import type { WorldState } from "@/engine/types/world";
import { resolveEventText } from "@/presenters/eventText";

export interface HolidayDigestDTO {
  returnEventId: string;
  target: string;
  daysAdvanced: number;
  summary: string;
  incidents: Array<{
    type: string;
    description: string;
    heyaId?: string;
  }>;
}

export function selectHolidayDigest(world: WorldState): HolidayDigestDTO | null {
  const log = world.narrative.events?.log ?? [];

  // Find the most recent holiday return event
  for (let i = log.length - 1; i >= 0; i--) {
    const event = log[i];
    const data = event.data;
    if (data?.eventId === "holiday_return" || data?.status === "holiday_return") {
      const rawIncidents = (data.incidents as Array<Record<string, unknown>>) ?? [];
      // Structured incident references resolve render-side: look up the source
      // event in the log and resolve its display text. References whose events
      // have rotated out of the capped log degrade to nothing — skipped.
      const byId = new Map(log.map((e) => [e.id, e]));
      const incidents = rawIncidents.flatMap((inc) => {
        const refId = inc.eventId as string | undefined;
        const source = refId ? byId.get(refId) : undefined;
        if (!source) return [];
        return [
          {
            type: (inc.type as string) ?? "info",
            description: resolveEventText(source).title,
            heyaId: source.heyaId,
          },
        ];
      });
      return {
        returnEventId: (event.data?.eventId as string) ?? "holiday_return",
        target: (data.target as string) ?? "—",
        daysAdvanced: (data.daysAdvanced as number) ?? 0,
        summary: (data.summary as string) ?? "Holiday completed.",
        incidents,
      };
    }
  }

  return null;
}
