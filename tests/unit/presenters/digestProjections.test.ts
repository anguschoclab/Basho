import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect } from "vitest";
import { buildWeeklyDigest } from "@/presenters/projections/digestProjections";
import type { WorldState } from "@/engine/types/world";
import type { EngineEvent } from "@/engine/types/events";
import type { WeeklyTrainingDelta } from "@/engine/types/training";
import { assertDefined } from "@tests/helpers/assertions";

/**
 * WS2 — the digest Training Report reads the structured
 * `world.training.weeklyStatDeltas` channel instead of querying
 * TRAINING_STAT_DELTA events (which no longer exist — they were pure
 * telemetry polluting the narrative log at ~30% of total event volume).
 */

function makeEvent(overrides: Partial<EngineEvent> & { id: string; type: string }): EngineEvent {
  const { id, type, ...rest } = overrides;
  return {
    id,
    type,
    year: 2025,
    week: 5,
    month: 1,
    day: 1,
    phase: "weekly",
    category: "training",
    importance: "minor",
    scope: "world",
    title: "",
    summary: "",
    data: {},
    tags: [],
    ...rest,
  } as EngineEvent;
}

function makeDelta(overrides: Partial<WeeklyTrainingDelta> = {}): WeeklyTrainingDelta {
  return {
    year: 2025,
    week: 5,
    heyaId: "h1",
    rikishiId: "r1",
    shikona: "Wrestler-r1",
    focus: "neutral",
    intensity: "balanced",
    deltas: { power: 0.3, speed: 0.2 },
    ...overrides,
  };
}

function makeDigestWorld(
  deltas: WeeklyTrainingDelta[],
  events: EngineEvent[] = [],
  overrides: Partial<WorldState> = {}
): WorldState {
  return makeMockWorld({
    week: 5,
    year: 2025,
    playerHeyaId: "h1",
    events: { version: "1.0.0", log: events, dedupe: {} },
    training: { weeklyStatDeltas: deltas },
    ...overrides,
  });
}

describe("buildWeeklyDigest — Training Report section (structured channel)", () => {
  it("includes training-report section when player-heya deltas exist for this week", () => {
    const world = makeDigestWorld([makeDelta()]);
    const digest = buildWeeklyDigest(world);

    expect(digest).not.toBeNull();
    const section = digest!.sections.find((s) => s.id === "training-report");
    expect(assertDefined(section).title).toBe("Training Report");
    expect(assertDefined(section).items).toHaveLength(1);
    expect(assertDefined(section).items[0].kind).toBe("training");
    expect(assertDefined(section).items[0].title).toBe("Wrestler-r1");
    expect(assertDefined(section).items[0].detail).toContain("power +0.3");
    expect(assertDefined(section).items[0].detail).toContain("speed +0.2");
    expect(assertDefined(section).items[0].rikishiId).toBe("r1");
    expect(assertDefined(section).items[0].heyaId).toBe("h1");
  });

  it("excludes deltas from other heyas", () => {
    const world = makeDigestWorld([
      makeDelta({ rikishiId: "r1", shikona: "R1", heyaId: "h1" }),
      makeDelta({ rikishiId: "r2", shikona: "R2", heyaId: "h2" }),
    ]);
    const digest = buildWeeklyDigest(world);

    const section = digest!.sections.find((s) => s.id === "training-report");
    expect(assertDefined(section).items).toHaveLength(1);
    expect(assertDefined(section).items[0].title).toBe("R1");
  });

  it("excludes deltas from prior weeks", () => {
    const world = makeDigestWorld([
      makeDelta({ rikishiId: "r1", shikona: "R1", week: 5 }),
      makeDelta({ rikishiId: "r2", shikona: "R2", week: 4 }),
    ]);
    const digest = buildWeeklyDigest(world);

    const section = digest!.sections.find((s) => s.id === "training-report");
    expect(assertDefined(section).items).toHaveLength(1);
    expect(assertDefined(section).items[0].title).toBe("R1");
  });

  it("excludes deltas from prior years even in the same week number", () => {
    const world = makeDigestWorld([makeDelta({ rikishiId: "r1", shikona: "R1", year: 2024, week: 5 })]);
    const digest = buildWeeklyDigest(world);

    const section = digest!.sections.find((s) => s.id === "training-report");
    expect(section).toBeUndefined();
  });

  it("negative deltas render with their sign", () => {
    const world = makeDigestWorld([makeDelta({ deltas: { power: 0.4, stamina: -0.2 } })]);
    const digest = buildWeeklyDigest(world);

    const section = digest!.sections.find((s) => s.id === "training-report");
    expect(section!.items[0].detail).toContain("power +0.4");
    expect(section!.items[0].detail).toContain("stamina -0.2");
  });

  it("no training-report section when weeklyStatDeltas is empty or absent", () => {
    for (const training of [
      { weeklyStatDeltas: [] },
      {},
    ]) {
      const world = makeMockWorld({
        week: 5,
        year: 2025,
        playerHeyaId: "h1",
        events: { version: "1.0.0", log: [], dedupe: {} },
        training,
      });
      const digest = buildWeeklyDigest(world);
      expect(digest!.sections.find((s) => s.id === "training-report")).toBeUndefined();
    }
  });

  it("training section contains real training events (milestones, medical) in order", () => {
    const events = [
      makeEvent({
        id: "t2",
        type: "TRAINING_UPDATE",
        week: 5,
        heyaId: "h1",
        rikishiId: "r2",
        title: "R2 milestone",
        summary: "Power threshold crossed",
        data: {},
      }),
      makeEvent({
        id: "t4",
        type: "MEDICAL_REPORT",
        week: 5,
        heyaId: "h1",
        rikishiId: "r4",
        category: "training",
        title: "R4 medical",
        summary: "Cleared to train",
        data: {},
      }),
    ];

    const world = makeDigestWorld([makeDelta()], events);
    const digest = buildWeeklyDigest(world);

    const training = digest!.sections.find((s) => s.id === "training");
    const ids = assertDefined(training).items.map((i) => i.id);
    expect(ids).toEqual(["t4", "t2"]); // order preserved (most-recent-first)
    expect(assertDefined(training).items.every((i) => i.kind === "training")).toBe(true);
  });

  it("counts.trainingEvents reflects only real training events, never stat telemetry", () => {
    const events = [
      makeEvent({
        id: "t2",
        type: "TRAINING_UPDATE",
        week: 5,
        heyaId: "h1",
        rikishiId: "r2",
        title: "R2 milestone",
        summary: "Power threshold crossed",
        data: {},
      }),
    ];

    const world = makeDigestWorld([makeDelta(), makeDelta({ rikishiId: "r2" })], events);
    const digest = buildWeeklyDigest(world);

    // Two delta records exist in the channel but are NOT events — the
    // count must reflect only the single TRAINING_UPDATE event.
    expect(digest!.counts.trainingEvents).toBe(1);
  });
});
