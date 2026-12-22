/**
 * boutNarrativeResolution.ts — D4 relocation: render-side bout narrative
 * regeneration from the captured snapshot.
 *
 * Generation is deterministic given its inputs (key-derived rng streams), so
 * passing the snapshot miniature AS the world/east/west params into the
 * unmodified generation pipeline reproduces bout-time text bit-identically —
 * proven by tests/unit/engine/bout/boutSnapshotCapture.test.ts.
 *
 * The miniature reconstructs container semantics the codec serializes as
 * plain records: rikishi/heyas/personIdentities/standings become Maps again,
 * because the unmodified beat code calls `.get()` on them.
 */
import type { BoutResult, BashoName } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";
import type { BoutNarrativeSnapshot } from "@/engine/bout/narrativeSnapshot";
import { generateBoutNarrative } from "@/engine/bout/boutNarrative";

function toMap<V>(rec: Record<string, V> | undefined): Map<string, V> {
  return new Map(Object.entries(rec ?? {}));
}

/** Reconstruct the generation inputs from the snapshot. */
export function reconstructNarrativeInputs(snapshot: BoutNarrativeSnapshot): {
  east: Rikishi;
  west: Rikishi;
  world: WorldState;
  bashoName: BashoName | undefined;
  day: number;
} {
  const mini = snapshot.worldMini;
  const basho = mini.competition?.basho;

  const world = {
    year: mini.year,
    playerHeyaId: mini.playerHeyaId,
    rikishi: toMap(mini.rikishi),
    heyas: toMap(mini.heyas),
    personIdentities: toMap(mini.personIdentities),
    competition: {
      basho: basho
        ? {
            bashoName: basho.bashoName,
            day: basho.day,
            id: basho.id,
            reenteredOnDay: basho.reenteredOnDay,
            standings: toMap(basho.standings as Record<string, never>),
            boutMetrics: basho.boutMetrics,
          }
        : undefined,
      ozekiKadoban: mini.competition?.ozekiKadoban,
    },
    narrative: {
      rivalriesState: mini.narrative?.rivalriesState ?? { version: "1.0.0", pairs: {} },
      culture: mini.narrative?.culture,
      events: mini.narrative?.events ?? { version: "1.0.0", log: [], dedupe: {} },
    },
    history: mini.history,
  } as unknown as WorldState;

  return {
    east: snapshot.east as Rikishi,
    west: snapshot.west as Rikishi,
    world,
    bashoName: basho?.bashoName as BashoName | undefined,
    day: basho?.day ?? 1,
  };
}

/**
 * Regenerate the bout's pbpLines from its captured snapshot, writing them
 * onto `result.pbpLines` exactly as worker-side generation did. Idempotent:
 * safe to call on a result whose pbpLines were stripped or never generated.
 */
export function resolveBoutNarrativeFromSnapshot(
  result: BoutResult,
  snapshot: BoutNarrativeSnapshot
): void {
  const { east, west, world, bashoName, day } = reconstructNarrativeInputs(snapshot);
  // The bout's contested day lives on the result itself (bout.day at resolution
  // time); the snapshot's basho.day is only the fallback for legacy captures.
  generateBoutNarrative(result, east, west, bashoName, result.day ?? day, `${result.boutId}-pbp`, world);
}
