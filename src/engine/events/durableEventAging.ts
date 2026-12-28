/**
 * durableEventAging.ts
 * ====================
 * D27-R1 — hot-horizon aging for durable events.
 *
 * Durability semantics (isDurableEvent) exempt headline + career/basho/
 * milestone/discipline/promotion events from the rolling live-log cap, so
 * the durable tail grows linearly forever (+4.3k → +5.5k entries/yr,
 * accelerating — measured in docs/audit/d22-retention-policy.md). The
 * consumer audit shows every hot reader uses small recent windows
 * (limit 20/120); the single unbounded-scan consumer (kanreki ceremony
 * uniqueness) is denormalized onto the rikishi entity. The tail is
 * write-only accumulation in hot memory and in every save file.
 *
 * This module ages durable events out of the hot log once they cross a
 * multi-year horizon. Aged events are NOT deleted — they are written to
 * cold storage (fire-and-forget, the same pattern as basho/awards
 * archival in BashoHistory.ts), so folk-memory substrate survives while
 * hot memory and save weight stay bounded. The horizon is deliberately
 * generous: measured consumers never read beyond a few hundred entries,
 * and the write-only finding means any horizon past the year scale is
 * operationally indistinguishable from infinity for current consumers.
 */

import type { WorldState } from "@/engine/types/world";
import type { EngineEvent } from "@/engine/types/events";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { isDurableEvent } from "@/engine/events/events";
import { opfsArchiveService } from "@/engine/persistence/storage/opfsArchive";
import { electronArchiveService } from "@/engine/persistence/storage/electronArchive";

/**
 * Years of durable events retained in the hot log. Three years covers a
 * full yokozuna-arc/rivalry narrative window for media texture — far beyond
 * any proven consumer depth — while bounding a 25-year campaign's hot log
 * at roughly one-eighth of the unbounded accumulation.
 */
export const DURABLE_EVENT_HOT_HORIZON_YEARS = 3;

function archiveService() {
  return typeof window !== "undefined" && window.__ELECTRON__ === true
    ? electronArchiveService
    : opfsArchiveService;
}

/**
 * Age durable events older than the horizon out of the hot event log.
 *
 * - Events strictly older than `world.year - DURABLE_EVENT_HOT_HORIZON_YEARS`
 *   are partitioned out; the cutoff year itself stays hot.
 * - Non-durable events are never touched here — their lifecycle is the
 *   rolling cap in events.ts.
 * - Kanreki-ceremony facts carried by aging events are denormalized onto
 *   still-active rikishi before the event leaves the log (covers saves
 *   written before the ceremony started writing the flag itself).
 * - Aged events are archived to cold storage grouped by source year,
 *   fire-and-forget — identical durability contract to archiveBanzuke.
 *
 * No-op (no narrative write, no archival) when nothing crosses the horizon.
 */
export function ageDurableEvents(world: WorldState, builder: ImpactBuilder): void {
  const events = world.narrative.events;
  if (!events || events.log.length === 0) return;

  const cutoffYear = world.year - DURABLE_EVENT_HOT_HORIZON_YEARS;
  const aged: EngineEvent[] = [];
  const retained: EngineEvent[] = [];

  for (const e of events.log) {
    if (isDurableEvent(e) && e.year < cutoffYear) aged.push(e);
    else retained.push(e);
  }

  if (aged.length === 0) return;

  // Denormalize facts with unbounded-scan consumers before the substrate
  // event leaves the log. Currently exactly one: kanreki dohyo-iri
  // uniqueness (hasHadKanrekiCeremony). Only still-active rikishi need the
  // flag — ceremonies are an active-yokozuna concern.
  for (const e of aged) {
    if (
      e.type === "BASHO_STATUS" &&
      e.category === "milestone" &&
      e.data?.status === "kanreki_dohyo_iri"
    ) {
      const rikishiId = e.data?.rikishiId as string | undefined;
      if (!rikishiId) continue;
      const rikishi = world.rikishi.get(rikishiId);
      if (rikishi && !rikishi.kanrekiDohyoIriPerformed) {
        builder.updateRikishi(rikishiId, { kanrekiDohyoIriPerformed: true });
      }
    }
  }

  // Cold-archive grouped by source year — steady state ages exactly one
  // source-year per pass; the first pass over a legacy save can span
  // several years in one batch.
  const byYear = new Map<number, EngineEvent[]>();
  for (const e of aged) {
    const bucket = byYear.get(e.year);
    if (bucket) bucket.push(e);
    else byYear.set(e.year, [e]);
  }
  const service = archiveService();
  for (const [year, yearEvents] of byYear) {
    void service.archiveEvents(year, yearEvents);
  }

  // Dedupe copied wholesale — same-batch logEngineEvent appends write into
  // events.dedupe in place, and the resolver's detach-copy only triggers on
  // object identity with the pre-resolution world, which this replacement
  // breaks. The copy is cheap: dedupe keys are same-day-scoped.
  builder.updateNarrative({
    events: { ...events, log: retained, dedupe: { ...events.dedupe } },
  });
}
