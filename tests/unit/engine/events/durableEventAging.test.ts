// D27-R1 — durable-event aging: the hot event log retains durable events
// only within a bounded horizon; older durable events are cold-archived
// (fire-and-forget, same pattern as basho/awards archival) and dropped from
// the hot log. Facts with unbounded-scan consumers (kanreki dohyo-iri) are
// denormalized onto the rikishi before the event can age out.

import { describe, expect, it, vi } from "vitest";
import {
  createWorldFixture,
  createRikishiFixture,
} from "@tests/helpers/utils/factoryCore";
import {
  ageDurableEvents,
  DURABLE_EVENT_HOT_HORIZON_YEARS,
} from "@/engine/events/durableEventAging";
import {
  hasHadKanrekiCeremony,
  performKanrekiCeremony,
} from "@/engine/governance/ceremonies/kanrekiCeremony";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { EngineEvent } from "@/engine/types/events";
import type { WorldState } from "@/engine/types/world";

const opfsArchiveEventsMock = vi.hoisted(() => vi.fn(() => Promise.resolve()));
const electronArchiveEventsMock = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("@/engine/persistence/storage/opfsArchive", () => ({
  opfsArchiveService: {
    archiveEvents: opfsArchiveEventsMock,
    retrieveEvents: vi.fn(() => Promise.resolve([])),
  },
}));
vi.mock("@/engine/persistence/storage/electronArchive", () => ({
  electronArchiveService: {
    archiveEvents: electronArchiveEventsMock,
    retrieveEvents: vi.fn(() => Promise.resolve([])),
  },
}));

function makeEvent(
  id: string,
  year: number,
  overrides: Partial<EngineEvent> = {}
): EngineEvent {
  return {
    id,
    type: "BASHO_STATUS",
    year,
    week: year * 52,
    category: "milestone",
    importance: "headline",
    scope: "world",
    title: `event ${id}`,
    data: {},
    tags: [],
    ...overrides,
  } as EngineEvent;
}

function worldWithEvents(year: number, log: EngineEvent[]): WorldState {
  return createWorldFixture({
    year,
    narrative: {
      events: { version: "1.0.0" as const, log, dedupe: { k1: "e1" } },
    },
  } as never);
}

describe("ageDurableEvents", () => {
  it("drops durable events older than the horizon and retains younger durable events", () => {
    const ancient = makeEvent("ancient", 2030);
    const atBoundary = makeEvent("boundary", 2040 - DURABLE_EVENT_HOT_HORIZON_YEARS);
    const recent = makeEvent("recent", 2039);
    const world = worldWithEvents(2040, [ancient, atBoundary, recent]);

    const builder = createImpactBuilder("test");
    ageDurableEvents(world, builder);
    const next = resolveImpacts(world, [builder.build()]);

    const ids = next.narrative.events.log.map((e) => e.id);
    expect(ids).not.toContain("ancient");
    expect(ids).toContain("recent");
    // Horizon boundary: events exactly at the cutoff year are still hot —
    // aging is strictly-older-than the horizon.
    expect(ids).toContain("boundary");
  });

  it("never touches non-durable events regardless of age — they are the rolling cap's domain", () => {
    const ancientNoise = makeEvent("noise", 2020, {
      category: "narrative",
      importance: "minor",
    });
    const world = worldWithEvents(2040, [ancientNoise]);

    const builder = createImpactBuilder("test");
    ageDurableEvents(world, builder);
    const next = resolveImpacts(world, [builder.build()]);

    expect(next.narrative.events.log.map((e) => e.id)).toContain("noise");
  });

  it("is a no-op when nothing crosses the horizon — no narrative write, no archival", () => {
    opfsArchiveEventsMock.mockClear();
    const recent = makeEvent("recent", 2039);
    const world = worldWithEvents(2040, [recent]);

    const builder = createImpactBuilder("test");
    ageDurableEvents(world, builder);
    const built = builder.build();

    expect(built.narrativeUpdates).toBeUndefined();
    expect(opfsArchiveEventsMock).not.toHaveBeenCalled();
  });

  it("preserves the dedupe map wholesale when aging", () => {
    const ancient = makeEvent("ancient", 2030);
    const world = worldWithEvents(2040, [ancient]);

    const builder = createImpactBuilder("test");
    ageDurableEvents(world, builder);
    const next = resolveImpacts(world, [builder.build()]);

    expect(next.narrative.events.dedupe).toEqual({ k1: "e1" });
  });

  it("archives aged events to cold storage grouped by source year", () => {
    opfsArchiveEventsMock.mockClear();
    const e2030 = makeEvent("a", 2030);
    const e2030b = makeEvent("b", 2030);
    const e2031 = makeEvent("c", 2031);
    const world = worldWithEvents(2040, [e2030, e2030b, e2031]);

    const builder = createImpactBuilder("test");
    ageDurableEvents(world, builder);

    expect(opfsArchiveEventsMock).toHaveBeenCalledTimes(2);
    expect(opfsArchiveEventsMock).toHaveBeenCalledWith(
      2030,
      expect.arrayContaining([
        expect.objectContaining({ id: "a" }),
        expect.objectContaining({ id: "b" }),
      ])
    );
    expect(opfsArchiveEventsMock).toHaveBeenCalledWith(2031, [
      expect.objectContaining({ id: "c" }),
    ]);
  });

  it("denormalizes the kanreki fact onto the rikishi when the ceremony event ages out", () => {
    const rikishi = createRikishiFixture("r1");
    const kanrekiEvent = makeEvent("kanreki", 2030, {
      data: { status: "kanreki_dohyo_iri", rikishiId: "r1" },
    });
    const base = worldWithEvents(2040, [kanrekiEvent]);
    const world = { ...base, rikishi: new Map([["r1", rikishi]]) } as WorldState;

    const builder = createImpactBuilder("test");
    ageDurableEvents(world, builder);
    const next = resolveImpacts(world, [builder.build()]);

    // The event is gone from the hot log but the fact survives on the entity.
    expect(next.narrative.events.log).toHaveLength(0);
    expect(next.rikishi.get("r1")?.kanrekiDohyoIriPerformed).toBe(true);
    expect(hasHadKanrekiCeremony(next, "r1")).toBe(true);
  });

  it("same-batch events survive aging — logged events land after the filtered log", () => {
    // The year-end phase logs many events in the same impact batch that
    // ages the log (HoF inductions etc.). Application order — narrative
    // updates first, then the impact's queued events — must leave those
    // fresh events appended to the retained log, never filtered away.
    const ancient = makeEvent("ancient", 2030);
    const world = worldWithEvents(2040, [ancient]);

    const builder = createImpactBuilder("test");
    ageDurableEvents(world, builder);
    builder.logEvent(
      "LIFECYCLE_EVENT",
      "career",
      { description: "fresh year-end event" },
      { importance: "headline" }
    );
    const next = resolveImpacts(world, [builder.build()]);

    const log = next.narrative.events.log;
    expect(log.some((e) => e.id === "ancient")).toBe(false);
    expect(log.some((e) => e.data?.description === "fresh year-end event")).toBe(true);
    // The input world's log is untouched — no mutation leak.
    expect(world.narrative.events.log.map((e) => e.id)).toEqual(["ancient"]);
  });

  it("does not write kanreki flags for rikishi no longer active", () => {
    const kanrekiEvent = makeEvent("kanreki", 2030, {
      data: { status: "kanreki_dohyo_iri", rikishiId: "r-retired" },
    });
    const world = worldWithEvents(2040, [kanrekiEvent]);

    const builder = createImpactBuilder("test");
    ageDurableEvents(world, builder);
    const built = builder.build();

    expect(built.entities?.rikishiUpdates?.size ?? 0).toBe(0);
  });
});

describe("phase06_yearly_boundary vertical slice", () => {
  it("the production year-end phase ages durable events out of the hot log", async () => {
    const { phase06_yearly_boundary } = await import(
      "@/engine/tick/phases/phase06_yearly_boundary"
    );
    const ancient = makeEvent("ancient", 2030);
    const recent = makeEvent("recent", 2039);
    const base = createWorldFixture({
      year: 2040,
      narrative: {
        events: { version: "1.0.0" as const, log: [ancient, recent], dedupe: {} },
      },
    } as never);
    const world = {
      ...base,
      transientContext: {
        ...base.transientContext,
        boundaries: { monthBoundary: true, yearBoundary: true },
      },
    } as WorldState;

    const impact = phase06_yearly_boundary(world);
    const next = resolveImpacts(world, [impact]);

    const ids = next.narrative.events.log.map((e) => e.id);
    expect(ids).not.toContain("ancient");
    expect(ids).toContain("recent");
  });
});

describe("kanreki denormalization", () => {
  it("performKanrekiCeremony writes the persistent flag in the same impact as the event", () => {
    const yokozuna = createRikishiFixture("yoko1", {
      rank: "yokozuna" as never,
      division: "makuuchi" as never,
      birthYear: 1980, // exactly KANREKI_AGE (60) in the fixture year 2040
    });
    const base = createWorldFixture({ year: 2040 });
    const world = { ...base, rikishi: new Map([["yoko1", yokozuna]]) } as WorldState;

    const impact = performKanrekiCeremony(world, yokozuna);
    const next = resolveImpacts(world, [impact]);

    expect(next.rikishi.get("yoko1")?.kanrekiDohyoIriPerformed).toBe(true);
  });

  it("hasHadKanrekiCeremony reads the flag even when the log carries no kanreki event", () => {
    const rikishi = createRikishiFixture("r1", {
      kanrekiDohyoIriPerformed: true,
    } as never);
    const base = worldWithEvents(2040, []);
    const world = { ...base, rikishi: new Map([["r1", rikishi]]) } as WorldState;

    expect(hasHadKanrekiCeremony(world, "r1")).toBe(true);
  });

  it("hasHadKanrekiCeremony still falls back to the log scan for pre-flag saves", () => {
    const rikishi = createRikishiFixture("r1");
    const kanrekiEvent = makeEvent("kanreki", 2039, {
      data: { status: "kanreki_dohyo_iri", rikishiId: "r1" },
    });
    const base = worldWithEvents(2040, [kanrekiEvent]);
    const world = { ...base, rikishi: new Map([["r1", rikishi]]) } as WorldState;

    expect(hasHadKanrekiCeremony(world, "r1")).toBe(true);
  });
});
