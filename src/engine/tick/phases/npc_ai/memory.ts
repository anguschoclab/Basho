/**
 * memory.ts
 * =========
 * NPC AI memory consolidation helpers.
 * Extracted from phase01_week_npc_ai.ts for modularity.
 */

import type { WorldState } from "@/engine/types/world";
import type { Oyakata } from "@/engine/types/oyakata";
import type { PerceptionSnapshot } from "@/engine/npc/perception";
import { getMemory, addObservation } from "@/engine/npc/MemoryStore";
import { stableStringify } from "@/engine/events/events";

export function consolidateOyakataMemoryPure(
  world: WorldState,
  oyakata: Oyakata,
  perception: PerceptionSnapshot
): NonNullable<Oyakata["memory"]> {
  const tick = world.week;
  let memory = getMemory(oyakata, tick);

  if (
    perception.moraleBand === "mutinous" &&
    oyakata.mood !== "furious" &&
    oyakata.mood !== "anxious"
  ) {
    memory = addObservation(
      memory,
      {
        type: "alignment",
        summary: `Unexpected morale collapse detected.`,
        importance: 8,
      },
      tick
    );
  }

  if (perception.runwayBand === "desperate" || perception.runwayBand === "critical") {
    memory = addObservation(
      memory,
      {
        type: "perception",
        summary: `Financial runway is ${perception.runwayBand}.`,
        importance: 10,
      },
      tick
    );
  }

  // Record this week's heya-scoped incidents (governance rulings, rivalry
  // losses, sanctions) so crisis and plan scoring have recent context.
  const log = world.narrative.events?.log;
  if (log && log.length > 0) {
    const tail = log.slice(-100);
    // Dedupe on structured content (type + data payload) — the semantic
    // analog of the old summary-text dedupe, which collapsed distinct events
    // whose resolved prose happened to be identical.
    const incidentKey = (type: string, data: unknown): string =>
      `${type}|${stableStringify(data ?? {})}`;
    const seenIncidents = new Set<string>();
    for (const o of memory.observations) {
      if (o.tick === tick && o.type === "incident") {
        seenIncidents.add(incidentKey(o.eventType ?? "", o.eventData));
      }
    }
    for (const e of tail) {
      if (e.heyaId !== oyakata.heyaId) continue;
      if (e.week !== tick || e.year !== world.year) continue;
      if (e.category !== "discipline" && e.category !== "rivalry" && e.category !== "welfare") {
        continue;
      }
      const key = incidentKey(e.type, e.data);
      if (seenIncidents.has(key)) continue;
      seenIncidents.add(key);
      memory = addObservation(
        memory,
        {
          type: "incident",
          eventType: e.type,
          eventData: (e.data ?? {}) as Record<string, unknown>,
          importance: e.importance === "major" ? 9 : 6,
        },
        tick
      );
    }
  }

  memory = { ...memory, lastConsolidationTick: tick };
  return memory;
}
