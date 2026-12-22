/**
 * eventText.ts
 * =======================================================
 * CONTRACT SCAFFOLD — D4 narrative relocation, Phase 1 (events surface).
 *
 * Render-time resolution of event display text. Post-relocation, events cease
 * freezing `title`/`summary` at log time; text becomes a pure function of the
 * event's structured payload (type + data, enriched at apply time), resolved
 * lazily in the presenter layer.
 *
 * This module currently carries the contract types and a throwing stub —
 * the test gate (tests/slow/engine/events/eventResolutionEquivalence.test.ts)
 * is red against it for exactly that reason. Implementation lands only after
 * the full gate exists, per the program's test-first rule.
 */

import type { EngineEvent } from "@/engine/types/events";

/** Resolved display text for one event. */
export interface ResolvedEventText {
  title: string;
  summary: string;
}

/**
 * Resolve an event's display text purely from its structured payload.
 *
 * Post-relocation contract: the event's `data` carries every input resolution
 * needs (entity names enriched at apply time), so this function is pure in the
 * event — no world access, no rng. Bit-exactness against the pre-relocation
 * frozen text is enforced by the characterization corpus oracle.
 */
export function resolveEventText(_event: EngineEvent): ResolvedEventText {
  throw new Error("resolveEventText: not implemented — Phase 1 implementation pending test gate");
}
