/**
 * events.ts
 * =======================================================
 * Canon Event Infrastructure (A11) - Bard Engine v2.2
 * - WorldState.events is the authoritative append-only log (JSON-safe).
 * - Deterministic IDs and dedupe keys prevent double-logging.
 *
 * EventBus factory methods live in ./EventBus.ts
 */

import { rngForWorld } from "@/engine/core/rng";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";
import type { WorldState } from "@/engine/types/world";
import {
  type EngineEvent,
  type EventsState,
  type EventCategory,
  type EventPhase,
  type EventImportance,
  type EventScope,
  type EngineEventType,
  type NarrativeContext,
} from "@/engine/types/events";
export type {
  EngineEvent,
  EventsState,
  EventCategory,
  EventPhase,
  EventImportance,
  EventScope,
} from "@/engine/types/events";
import type { Id } from "@/engine/types/common";

export { EventBus } from "@/engine/events/EventBus";

/**
 * Ensure events state exists on the world object, initializing it if needed.
 *
 * While this performs a benign initial assignment if events are undefined,
 * actual event appending (via `logEngineEvent`) is strictly Coordinator-only.
 * Pure simulation phases must queue events via `ImpactBuilder.logEvent()`
 * rather than writing to this state directly.
 */
export function ensureEventsState(world: WorldState): EventsState {
  const nested = world.narrative.events;
  if (nested && nested.version && Array.isArray(nested.log)) {
    if (!nested.dedupe) nested.dedupe = {};
    return nested;
  }
  world.narrative.events = { version: "1.0.0", log: [], dedupe: {} }; // @world-builder
  return world.narrative.events;
}

/** Defines the structure for log engine event params. */
export interface LogEngineEventParams {
  type: EngineEventType;
  category: EventCategory;
  phase?: EventPhase;
  importance?: EventImportance;
  scope?: EventScope;
  heyaId?: Id;
  rikishiId?: Id;
  /**
   * Producer-authored display text — supplied only when the producer itself
   * authored prose (the authored-content tier). Centrally-resolved events
   * omit these entirely; render-time `resolveEventText` derives display text
   * from the structured payload.
   */
  title?: string;
  summary?: string;
  data: NarrativeContext;
  tags?: string[];
  causalEventId?: Id;
  dedupeKey?: string;
}

/**
 * Deterministic serialization for dedupe-key hashing — object keys sorted
 * recursively, undefined dropped (JSON semantics). Event data is JSON-safe
 * by contract, so circular references cannot occur.
 */
export function stableStringify(value: unknown): string {
  if (value === undefined) return "";
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "";
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const keys = Object.keys(value as Record<string, unknown>).sort();
  const parts: string[] = [];
  for (const k of keys) {
    const v = (value as Record<string, unknown>)[k];
    if (v === undefined) continue;
    parts.push(`${JSON.stringify(k)}:${stableStringify(v)}`);
  }
  return `{${parts.join(",")}}`;
}

/** FNV-1a 32-bit hash — small, deterministic across platforms. */
function fnv1a(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

/**
 * Content hash for the dedupe base key. The key historically embedded the
 * frozen title — an accidental content hash that was blind to distinct
 * payloads rendering identical text (false merges) and coupled dedupe
 * semantics to presentation. The structured payload is the honest
 * discriminator: genuinely-duplicate events carry identical data.
 */
export function eventDataDedupeHash(data: NarrativeContext | undefined): string {
  return fnv1a(stableStringify(data ?? {}));
}

/**
 * Log an engine event.
 *
 * CONTRACT: This function MUTATES `world.narrative.events` directly.
 * Do NOT call this function (or `EventBus` methods) directly from inside pure simulation phases.
 * Instead, simulation phases must push event definitions to `StateImpact.events`,
 * which will be applied atomically by `ImpactResolver`.
 *
 * @contract Deduplication is strictly scoped to the current `world.dayIndexGlobal`.
 * The dedupe map (`world.narrative.events.dedupe`) resets entirely on day rollover to prevent unbounded growth.
 * Therefore, duplicate events spanning across different days will NOT be deduplicated.
 *
 * @contract Dedupe hits return the ORIGINAL event object from the live log.
 * If a dedupe hit occurs but the original event has been evicted from the `MAX_LIVE_EVENT_LOG` bounds,
 * this function returns `undefined`. Callers must handle the `undefined` case.
 *
 * @returns The logged EngineEvent, or `undefined` if evicted after a dedupe hit.
 */
export function logEngineEvent(
  world: WorldState,
  params: LogEngineEventParams
): EngineEvent | undefined {
  const events = ensureEventsState(world);

  const year = world.year ?? DEFAULT_START_YEAR;
  const week = world.calendar?.currentWeek ?? world.week ?? 0;
  const month = world.calendar?.month ?? 1;
  // Basho-scoped events carry basho coordinates (B{n} D{d}), not the
  // calendar month-day — EngineEvent.day is documented as day-of-basho 1-15
  // and formatEventTime only renders B{n} when bashoNumber is populated.
  const basho = world.competition.basho;
  const day = basho?.day ?? world.calendar?.currentDay ?? 1;
  const bashoNumber = basho?.bashoNumber;

  const baseDedupeKey =
    params.dedupeKey ??
    `${year}|${week}|${params.type}|${params.scope ?? "world"}|${params.heyaId ?? ""}|${params.rikishiId ?? ""}|${eventDataDedupeHash(params.data)}`;

  // Include day index to scope deduplication to current tick only
  const dayIndex = world.dayIndexGlobal ?? 0;

  // Dedupe keys are versioned with `@dayIndex`, so keys from prior days can
  // never match. Reset the map on day rollover instead of letting it grow
  // unboundedly — ImpactResolver detaches (copies) this map for every
  // eventful impact, so dead keys have real cost in long sims.
  if (events.dedupeDay !== dayIndex) {
    events.dedupe = {};
    events.dedupeDay = dayIndex;
  }

  const versionedDedupeKey = `${baseDedupeKey}@${dayIndex}`;

  // On a dedupe hit return the ORIGINAL event (not the tail of the log —
  // `log[len-1]` silently returned an unrelated event once anything else
  // logged in between). Same-day hits sit near the end of the log, so scan
  // backward. If the original rolled off the live cap the hit yields nothing.
  const dedupedId = events.dedupe[versionedDedupeKey];
  if (dedupedId) {
    for (let i = events.log.length - 1; i >= 0; i--) {
      const e = events.log[i];
      if (e.id === dedupedId) return e;
    }
    return undefined;
  }

  // dayIndex belongs in the label: baseDedupeKey is day-blind and
  // events.log.length saturates at the rolling cap, so a repeat event on a
  // later day would remint the identical EV id (per-instance uuid counters).
  const idRngLabel = `${versionedDedupeKey}::${events.log.length}`;
  const rng = rngForWorld(world, "events", idRngLabel);
  const id = rng.uuid("EV");

  const ev: EngineEvent = {
    id,
    type: params.type,
    causalEventId: params.causalEventId,
    year,
    week,
    month,
    day,
    bashoNumber,
    phase: params.phase ?? "weekly",
    category: params.category,
    importance: params.importance ?? "minor",
    scope: params.scope ?? "world",
    heyaId: params.heyaId,
    rikishiId: params.rikishiId,
    // Authored-content tier only — centrally-resolved events omit frozen text.
    ...(params.title !== undefined ? { title: params.title } : {}),
    ...(params.summary !== undefined ? { summary: params.summary } : {}),
    data: params.data,
    tags: params.tags ?? [],
  };

  events.log.push(ev);
  events.dedupe[versionedDedupeKey] = ev.id;

  // Bound the live log. Noise events (training deltas, narrative flavor,
  // per-bout records) accumulate ~10k/basho and were never pruned — the
  // serialized world grew ~12MB per basho, which OOMs the renderer's
  // save/sync paths within a year. Durable classes stay regardless of age
  // (long-range checks like hasHadKanrekiCeremony, gomenfuda counts, and
  // retirement ceremonies scan them); the rest roll off past the cap.
  const liveLen = events.log.length;
  const appends = (events.appendsSinceTrim ?? 0) + 1;
  if (appends >= EVENT_LOG_TRIM_SLACK && liveLen > MAX_LIVE_EVENT_LOG) {
    const cutoff = liveLen - MAX_LIVE_EVENT_LOG;
    events.log = events.log.filter((e, i) => i >= cutoff || isDurableEvent(e));
    events.appendsSinceTrim = 0;
  } else {
    events.appendsSinceTrim = appends;
  }
  return ev;
}

/** Max unprotected entries retained in the live event log. */
export const MAX_LIVE_EVENT_LOG = 10_000;
/** Overshoot allowed before a trim pass runs (amortizes the O(n) filter). */
export const EVENT_LOG_TRIM_SLACK = 2_000;

/** Events with durable semantics — kept regardless of the rolling cap. */
export function isDurableEvent(e: Pick<EngineEvent, "category" | "importance">): boolean {
  return (
    e.importance === "headline" ||
    e.category === "career" ||
    e.category === "basho" ||
    e.category === "milestone" ||
    e.category === "discipline" ||
    e.category === "promotion"
  );
}

/**
 * Query events.
 */
const IMPORTANCE_SCORE: Record<EventImportance, number> = {
  minor: 0,
  notable: 1,
  major: 2,
  headline: 3,
};

/** Filter options for {@link scanRecentEvents}. */
export interface ScanRecentEventsOptions {
  limit?: number;
  types?: readonly string[];
  category?: EventCategory;
  scope?: EventScope;
  heyaId?: Id;
  rikishiId?: Id;
  minImportance?: EventImportance;
  /**
   * Arbitrary event predicate applied per-element before the limit counts —
   * for filters on `data.*` fields or other event properties not covered by
   * the structured options. Predicate-matching entries are collected until
   * `limit` is reached; non-matching entries never count toward it.
   */
  predicate?: (e: EngineEvent) => boolean;
}

/**
 * Canonical most-recent-first extraction over the append-only `events.log`.
 *
 * The log is chronological — the only writers are `logEngineEvent`'s `push`
 * and an order-preserving eviction `filter` — so scanning backwards collects
 * the most recent matches in O(N) worst case (typically O(k)), then a
 * defensive re-sort of the bounded result by (year, week, day) descending
 * guards the contract against any future non-append-only writer. Events
 * sharing a timestamp keep insertion-recency order (later-pushed = more
 * recent). Callers should NOT chain a `.filter().sort().slice()` pipeline on
 * the raw log — use this.
 */
export function scanRecentEvents(
  log: readonly EngineEvent[] | undefined,
  opts: ScanRecentEventsOptions = {}
): EngineEvent[] {
  if (!log || log.length === 0) return [];
  const typesSet = opts.types?.length ? new Set(opts.types) : undefined;
  const minImp = opts.minImportance !== undefined ? IMPORTANCE_SCORE[opts.minImportance] : -1;
  const limit = opts.limit ?? Infinity;

  const out: EngineEvent[] = [];
  for (let i = log.length - 1; i >= 0 && out.length < limit; i--) {
    const e = log[i];
    if (typesSet && !typesSet.has(e.type)) continue;
    if (opts.category && e.category !== opts.category) continue;
    if (opts.scope && e.scope !== opts.scope) continue;
    if (opts.heyaId && e.heyaId !== opts.heyaId) continue;
    if (opts.rikishiId && e.rikishiId !== opts.rikishiId) continue;
    if (minImp >= 0 && IMPORTANCE_SCORE[e.importance ?? "minor"] < minImp) continue;
    if (opts.predicate && !opts.predicate(e)) continue;
    out.push(e);
  }

  if (out.length > 1) {
    out.sort((a, b) => {
      const ta = a.year * 1e6 + a.week * 100 + (a.day ?? 0);
      const tb = b.year * 1e6 + b.week * 100 + (b.day ?? 0);
      return tb - ta;
    });
  }
  return out;
}

/**
 * Query the world event log by category/type/heya/rikishi with a recency limit.
 */
export function queryEvents(
  world: WorldState,
  filters: {
    limit?: number;
    category?: EventCategory;
    scope?: EventScope;
    heyaId?: Id;
    rikishiId?: Id;
    minImportance?: EventImportance;
    types?: string[];
  }
): EngineEvent[] {
  const events = ensureEventsState(world).log;
  return scanRecentEvents(events, {
    limit: filters.limit ?? 50,
    category: filters.category,
    scope: filters.scope,
    heyaId: filters.heyaId,
    rikishiId: filters.rikishiId,
    types: filters.types,
    minImportance: filters.minImportance,
  });
}
