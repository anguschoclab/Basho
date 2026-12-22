/**
 * digestEventRef.test.ts
 *
 * D4 narrative relocation (Phase 1) — digest event-reference contract.
 *
 * The weekly digest is built worker-side, where event text can no longer be
 * resolved (the presentation layer has moved render-side). Digest items built
 * from log events must therefore carry the structured source event instead of
 * baked title/detail strings; resolution happens at render time through
 * resolveEventText. Items NOT sourced from events (injury reports, advisor
 * notes) keep their hand-written title/detail — they are digest-native text,
 * outside the events-relocation surface.
 *
 * Written test-first per the Phase 1 gate discipline: red before the
 * digestProjections conversion, green after.
 */
import { createWorldFixture, createRikishiFixture } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect } from "vitest";
import { buildWeeklyDigest } from "@/presenters/projections/digestProjections";
import { resolveEventText } from "@/presenters/eventText";
import type { EngineEvent } from "@/engine/types/events";
import type { WorldState } from "@/engine/types/world";

function makeStructuredEvent(overrides: Partial<EngineEvent> = {}): EngineEvent {
  // Post-relocation shape: NO frozen title/summary — the central-presentation
  // path resolves text render-side from type + enriched data.
  return {
    id: "ev-structured-1",
    type: "BOUT_RESOLVED",
    year: 2025,
    week: 5,
    month: 1,
    day: 1,
    phase: "weekly",
    category: "basho",
    importance: "notable",
    scope: "world",
    data: { winner: "Eastwin", loser: "Westfall", kimarite: "yorikiri" },
    tags: [],
    ...overrides,
  } as EngineEvent;
}

function worldWithEvents(events: EngineEvent[], extra: Partial<WorldState> = {}): WorldState {
  return createWorldFixture({
    week: 5,
    year: 2025,
    playerHeyaId: "h1",
    events: { version: "1.0.0", log: events, dedupe: {} },
    ...extra,
  });
}

describe("buildWeeklyDigest — event-reference contract (D4 phase 1)", () => {
  it("carries the source event object on event-sourced items", () => {
    const ev = makeStructuredEvent();
    const digest = buildWeeklyDigest(worldWithEvents([ev]));
    const items = digest!.sections.flatMap((s) => s.items);
    const item = items.find((i) => i.id === ev.id);
    expect(item, "digest item for the event").toBeDefined();
    expect(item!.event).toBeDefined();
    expect(item!.event!.id).toBe(ev.id);
    expect(item!.event!.type).toBe(ev.type);
  });

  it("does not bake title/detail text onto event-sourced items", () => {
    const ev = makeStructuredEvent();
    const digest = buildWeeklyDigest(worldWithEvents([ev]));
    const items = digest!.sections.flatMap((s) => s.items);
    const item = items.find((i) => i.id === ev.id);
    expect(item!.title).toBeUndefined();
    expect(item!.detail).toBeUndefined();
  });

  it("resolution of the carried event reproduces display text end-to-end", () => {
    const ev = makeStructuredEvent();
    const digest = buildWeeklyDigest(worldWithEvents([ev]));
    const items = digest!.sections.flatMap((s) => s.items);
    const item = items.find((i) => i.id === ev.id);
    const resolved = resolveEventText(item!.event!);
    expect(resolved.title.length).toBeGreaterThan(0);
    expect(resolved.summary).toContain("Eastwin");
    expect(resolved.summary).toContain("Westfall");
    expect(resolved.summary).toContain("yorikiri");
  });

  it("hand-written frozen text still wins when the event carries it", () => {
    const ev = makeStructuredEvent({
      title: "Authored headline",
      summary: "Authored prose body.",
    });
    const digest = buildWeeklyDigest(worldWithEvents([ev]));
    const items = digest!.sections.flatMap((s) => s.items);
    const item = items.find((i) => i.id === ev.id);
    const resolved = resolveEventText(item!.event!);
    expect(resolved.title).toBe("Authored headline");
    expect(resolved.summary).toBe("Authored prose body.");
  });

  it("non-event digest items (injury report) keep their hand-written title", () => {
    const injured = createRikishiFixture("r-inj", { heyaId: "h1", injured: true });
    const world = worldWithEvents([], {
      rikishi: new Map([["r-inj", injured]]),
    } as Partial<WorldState>);
    const digest = buildWeeklyDigest(world);
    const injurySection = digest!.sections.find((s) => s.id === "injuries");
    expect(injurySection).toBeDefined();
    expect(typeof injurySection!.items[0].title).toBe("string");
    expect(injurySection!.items[0].title!.length).toBeGreaterThan(0);
  });
});
