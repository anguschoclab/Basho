import { describe, it, expect } from "vitest";
import { eventsStateCodec } from "@/engine/persistence/codec/segments";
import type { EngineEvent, EventsState } from "@/engine/types/events";

/**
 * eventCodec — pins save/load round-trip of the STRUCTURED event contract
 * (D4 relocation, Phase 1).
 *
 * Post-relocation events carry no frozen `title`/`summary` — display text is
 * resolved at render time from the structured payload, so persisting prose
 * would be dead weight in every save. Under the program's zero-backwards-
 * compatibility constraint there is no dual-read: the codec serializes the
 * structured shape only.
 *
 * Red-for-the-right-reason pre-implementation, held green on main under
 * `it.fails` (repo transition convention — see tests/unit/meta/repoStructure.test.ts);
 * the Phase-1 implementation commit flips the markers to plain `it`. Today's codec requires
 * `title`/`summary` as mandatory strings, so encoding the structured shape
 * fails inside the codec.
 */

function structuredEvent(): Omit<EngineEvent, "title" | "summary"> {
  return {
    id: "EV-test-1",
    type: "LIFECYCLE_EVENT",
    year: 2026,
    week: 10,
    month: 3,
    day: 4,
    bashoNumber: 2,
    phase: "weekly",
    category: "career",
    importance: "notable",
    scope: "heya",
    heyaId: "h-1",
    rikishiId: "r-1",
    data: {
      rikishiId: "r-1",
      heyaId: "h-1",
      status: "injury",
      severity: "moderate",
      shikona: "Wakamatsu",
      heya: "Isegahama",
    },
    tags: ["injury"],
  };
}

describe("structured event codec round-trip", () => {
  it.fails("an events state whose log entries carry no frozen text round-trips exactly", () => {
    const state = {
      version: "1.0.0",
      log: [structuredEvent() as unknown as EngineEvent],
      dedupe: { someKey: "EV-test-1" },
      dedupeDay: 50,
      appendsSinceTrim: 3,
    } as unknown as EventsState;

    const encoded = eventsStateCodec.encode(state, "test.events");
    const jsonRoundTripped = JSON.parse(JSON.stringify(encoded));
    const decoded = eventsStateCodec.decode(jsonRoundTripped, "test.events");
    expect(decoded).toEqual(state);
  });

  it.fails("the persisted form contains no title/summary keys on log entries", () => {
    const state = {
      version: "1.0.0",
      log: [structuredEvent() as unknown as EngineEvent],
      dedupe: {},
    } as unknown as EventsState;
    const encoded = eventsStateCodec.encode(state, "test.events") as {
      log: Array<Record<string, unknown>>;
    };
    expect(encoded.log[0]).not.toHaveProperty("title");
    expect(encoded.log[0]).not.toHaveProperty("summary");
  });
});
