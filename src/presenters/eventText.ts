/**
 * eventText.ts
 * =======================================================
 * Render-time resolution of event display text (D4 narrative relocation,
 * Phase 1). Events carry no frozen central-presentation text — resolution is
 * a pure function of the structured payload: type + data, with entity names
 * snapshotted into the data at apply time (enrichEventDataForStorage).
 *
 * Bit-exactness contract: given the same structured payload, output reproduces
 * the pre-relocation frozen strings byte-for-byte. Enforced by the corpus
 * oracle in tests/slow/engine/events/eventResolutionEquivalence.test.ts.
 */

import type { EngineEvent, NarrativeContext } from "@/engine/types/events";
import { presentEvent } from "@/presenters/eventPresentation";

/** Resolved display text for one event. */
export interface ResolvedEventText {
  title: string;
  summary: string;
}

/** "BOUT_RESOLVED" -> "Bout Resolved" — the last-resort type-only label. */
function humanizeEventType(type: string): string {
  return type
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Entity-aware factual one-liner — the generic fallback when no presentation
 * policy covers the type. Mirrors the pre-relocation ImpactResolver helper
 * exactly; the data is already apply-time-enriched, so entity names resolve
 * without world access.
 */
function summarizeEventData(type: string, data: NarrativeContext): string {
  const winner = typeof data.winner === "string" && data.winner ? data.winner : undefined;
  const loser = typeof data.loser === "string" && data.loser ? data.loser : undefined;
  const kimarite = typeof data.kimarite === "string" && data.kimarite ? data.kimarite : undefined;
  if (winner && loser) {
    return kimarite
      ? `${winner} defeated ${loser} by ${kimarite}.`
      : `${winner} defeated ${loser}.`;
  }
  const shikona = typeof data.shikona === "string" && data.shikona ? data.shikona : undefined;
  const label = humanizeEventType(type);
  return shikona ? `${label}: ${shikona}.` : `${label}.`;
}

/**
 * Resolve an event's display text purely from its structured payload.
 *
 * Fallback chain mirroring the pre-relocation apply-time chain exactly:
 *   title   = frozen authored title   ?? presented?.title   ?? humanize(type)
 *   summary = frozen authored summary ?? presented?.summary ?? summarize(data)
 *
 * Frozen fields exist only for the producer-authored-content tier (events
 * whose producer wrote prose into data.title/data.summary — frozen at apply
 * time as content). Everything else resolves through the central policy.
 */
export function resolveEventText(event: EngineEvent): ResolvedEventText {
  const data = (event.data ?? {}) as NarrativeContext;
  const presented = presentEvent(event.type, data);
  const title = event.title ?? presented?.title ?? humanizeEventType(event.type);
  const summary = event.summary ?? presented?.summary ?? summarizeEventData(event.type, data);
  return { title, summary };
}

/**
 * Resolve a digest item's display text. Event-sourced items resolve through
 * their carried structured event; digest-native items fall back to their
 * hand-written title/detail. Centralizes the contract so widgets never
 * branch on the item shape themselves.
 */
export function resolveDigestItemText(item: {
  title?: string;
  detail?: string;
  event?: EngineEvent;
}): { title: string; detail: string | undefined } {
  if (item.event) {
    const resolved = resolveEventText(item.event);
    return { title: resolved.title, detail: resolved.summary };
  }
  return { title: item.title ?? "", detail: item.detail };
}
