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
import { boundOpponentModels } from "@/engine/npc/opponentLearning";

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

  // L6 — opponent-model re-bounding at the consolidation seam. The per-write
  // cap in opponentLearning is structurally defeated by batch composition:
  // disjoint writes deep-union their keys at merge, so the map grows past
  // MAX_OPPONENT_MODELS across a basho day. The weekly consolidation is the
  // one per-oyakata seam that reads the merged state — re-bounding here makes
  // the cap real and bounds memory growth (the L6 acceptance gate).
  //
  // Eviction requires explicit undefined tombstones: entity-patch merge
  // honors undefined-as-deletion, but deep-union composition NEVER deletes
  // by omission — a capped object written without tombstones unions the
  // evicted keys straight back in at apply time (the measured 570-key
  // growth defect). diffToPatch emits undefined only for keys present in
  // the patch object itself, so the tombstones must live on the object.
  if (memory.opponentModels && Object.keys(memory.opponentModels).length > 0) {
    // Compact first: previously-applied tombstones persist in-memory as
    // undefined-valued keys (deep-merge overwrite semantics) — they are
    // logically deleted and must not feed the bounding arithmetic.
    const liveEntries = Object.entries(memory.opponentModels).filter(
      ([, v]) => v !== undefined
    ) as [string, NonNullable<(typeof memory.opponentModels)[string]>][];
    const live = Object.fromEntries(liveEntries) as typeof memory.opponentModels;
    const bounded = boundOpponentModels(live);
    const tombstoned: Record<string, unknown> = { ...bounded };
    for (const key of Object.keys(live)) {
      if (!(key in bounded)) tombstoned[key] = undefined;
    }
    memory = {
      ...memory,
      opponentModels: tombstoned as typeof memory.opponentModels,
    };
  }

  memory = { ...memory, lastConsolidationTick: tick };
  return memory;
}
