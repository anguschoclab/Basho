import { describe, it, expect } from "vitest";
import {
  ensureEventsState,
  logEngineEvent,
  queryEvents,
  EventBus,
  MAX_LIVE_EVENT_LOG,
  EVENT_LOG_TRIM_SLACK,
  isDurableEvent,
} from "@/engine/events/events";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import type { EngineEventType, EventsState } from "@/engine/types/events";
import type { WorldState } from "@/engine/types/world";
import { mockOyakata } from "@tests/unit/engine/utils";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

describe("events.test.ts - Core Bus", () => {
  describe("ensureEventsState", () => {
    it("initializes missing events state on world", () => {
      // Defensive-initialization probe: a world whose narrative segment is
      // missing the required events state (corrupted save / legacy payload).
      // NOTE: production reads world.narrative.events — the dead top-level
      // 'events' key this test once poked was vacuous theater.
      const base = MockFactory.createWorld();
      const narrative: Partial<typeof base.narrative> = { ...base.narrative };
      delete narrative.events;
      const world = malformedInput<WorldState>(
        { ...base, narrative },
        "world missing narrative.events — ensureEventsState defensive initialization"
      );

      const eventsState = ensureEventsState(world);

      expect(eventsState).toBeDefined();
      expect(eventsState.version).toBe("1.0.0");
      expect(Array.isArray(eventsState.log)).toBe(true);
      expect(eventsState.dedupe).toBeDefined();

      // Modifies original object reference
      expect(world.narrative.events).toBe(eventsState);
    });

    it("returns existing events state if already present", () => {
      const world = MockFactory.createWorld();
      const existingState: EventsState = { version: "1.0.0", log: [], dedupe: {} };
      world.narrative.events = existingState;

      const eventsState = ensureEventsState(world);
      expect(eventsState).toBe(existingState);
    });
  });

  describe("logEngineEvent", () => {
    it("appends a new event and returns it", () => {
      const world = MockFactory.createWorld();

      const event = logEngineEvent(world, {
        type: "GOVERNANCE_RULING" as EngineEventType,
        category: "career",
        title: "Test Event",
        summary: "This is a test event.",
        data: {},
      });

      expect(event?.id).toBeDefined();
      expect(event?.id.startsWith("EV-")).toBe(true);
      expect(event?.type).toBe("GOVERNANCE_RULING");
      expect(event?.year).toBe(world.year);
      expect(event?.week).toBe(world.week);

      expect(world.narrative.events.log.length).toBe(1);
      expect(world.narrative.events.log[0]).toBe(event);
    });

    it("prevents duplicates based on dedupe key", () => {
      const world = MockFactory.createWorld();

      const event1 = logEngineEvent(world, {
        type: "GOVERNANCE_RULING" as EngineEventType,
        category: "career",
        title: "Duplicate Me",
        summary: "A test.",
        dedupeKey: "explicit-key-1",
        data: {},
      });

      const event2 = logEngineEvent(world, {
        type: "GOVERNANCE_RULING" as EngineEventType,
        category: "career",
        title: "Duplicate Me Again",
        summary: "Another test.",
        dedupeKey: "explicit-key-1", // Same key!
        data: {},
      });

      expect(world.narrative.events.log.length).toBe(1);
      expect(event2).toBe(event1);
    });

    it("generates predictable default dedupe keys avoiding double logging in same week", () => {
      const world = MockFactory.createWorld();

      const event1 = logEngineEvent(world, {
        type: "GOVERNANCE_RULING" as EngineEventType,
        category: "career",
        title: "Auto",
        summary: "A",
        heyaId: "h1",
        data: {},
      });

      const event2 = logEngineEvent(world, {
        type: "GOVERNANCE_RULING" as EngineEventType,
        category: "career",
        title: "Auto", // Same title, same type, same heya, same week = same default dedupe key
        summary: "B",
        heyaId: "h1",
        data: {},
      });

      expect(world.narrative.events.log.length).toBe(1);
      expect(event2).toBe(event1);
    });

    it("returns undefined when deduped original has rolled off the log", () => {
      const world = MockFactory.createWorld();
      world.dayIndexGlobal = 1;

      const originalEvent = logEngineEvent(world, {
        type: "GOVERNANCE_RULING" as EngineEventType,
        category: "career",
        title: "Target Event",
        summary: "First occurrence",
        dedupeKey: "rolling-key",
        data: {},
      });

      expect(originalEvent).toBeDefined();
      world.narrative.events.log = [];

      const duplicateEvent = logEngineEvent(world, {
        type: "GOVERNANCE_RULING" as EngineEventType,
        category: "career",
        title: "Target Event",
        summary: "Second occurrence",
        dedupeKey: "rolling-key",
        data: {},
      });

      expect(duplicateEvent).toBeUndefined();
      expect(world.narrative.events.log.length).toBe(0);
    });
  });

  describe("queryEvents", () => {
    it("filters and sorts events newest-first", () => {
      const world = MockFactory.createWorld();
      world.year = 2025;

      // Older event
      logEngineEvent(world, {
        type: "GOVERNANCE_RULING" as EngineEventType,
        category: "career",
        title: "T1",
        summary: "S1",
        dedupeKey: "k1",
        data: {},
      });
      world.narrative.events.log[0].year = 2024;

      // Newer event
      logEngineEvent(world, {
        type: "BASHO_STATUS" as EngineEventType,
        category: "basho",
        title: "T2",
        summary: "S2",
        dedupeKey: "k2",
        data: {},
      });

      // Same time event
      logEngineEvent(world, {
        type: "GOVERNANCE_RULING" as EngineEventType,
        category: "career",
        title: "T3",
        summary: "S3",
        dedupeKey: "k3",
        data: {},
      });

      const results = queryEvents(world, {});

      expect(results.length).toBe(3);
      // Newest should be 2025, oldest 2024
      expect(results[2].year).toBe(2024);
    });

    it("filters by category", () => {
      const world = MockFactory.createWorld();
      logEngineEvent(world, {
        type: "GOVERNANCE_RULING" as EngineEventType,
        category: "injury",
        title: "T1",
        summary: "S1",
        dedupeKey: "k1",
        data: {},
      });
      logEngineEvent(world, {
        type: "GOVERNANCE_RULING" as EngineEventType,
        category: "career",
        title: "T2",
        summary: "S2",
        dedupeKey: "k2",
        data: {},
      });

      const results = queryEvents(world, { category: "injury" });
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results.some((e) => e.category === "injury")).toBe(true);
    });

    it("filters by minImportance", () => {
      const world = MockFactory.createWorld();
      logEngineEvent(world, {
        type: "GOVERNANCE_RULING" as EngineEventType,
        category: "injury",
        importance: "minor",
        title: "T1",
        summary: "S1",
        dedupeKey: "k1",
        data: {},
      });
      logEngineEvent(world, {
        type: "GOVERNANCE_RULING" as EngineEventType,
        category: "injury",
        importance: "headline",
        title: "T2",
        summary: "S2",
        dedupeKey: "k2",
        data: {},
      });

      const results = queryEvents(world, { minImportance: "major" });
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results.some((e) => e.importance === "headline")).toBe(true);
    });

    it("filters by types array and scope correctly", () => {
      const world = MockFactory.createWorld();
      logEngineEvent(world, {
        type: "BOUT_RESOLVED",
        category: "match",
        scope: "world",
        title: "Bout 1",
        summary: "Bout resolved",
        data: {},
      });
      logEngineEvent(world, {
        type: "MEDICAL_REPORT",
        category: "injury",
        scope: "heya",
        title: "Injury 1",
        summary: "Injury reported",
        data: {},
      });
      logEngineEvent(world, {
        type: "GOVERNANCE_RULING",
        category: "career",
        scope: "world",
        title: "Ruling 1",
        summary: "Ruling issued",
        data: {},
      });

      const typesFilter = queryEvents(world, { types: ["BOUT_RESOLVED", "MEDICAL_REPORT"] });
      expect(typesFilter.length).toBe(2);
      expect(
        typesFilter.every((e) => e.type === "BOUT_RESOLVED" || e.type === "MEDICAL_REPORT")
      ).toBe(true);

      const scopeFilter = queryEvents(world, { scope: "heya" });
      expect(scopeFilter.length).toBe(1);
      expect(scopeFilter[0].scope).toBe("heya");
    });

    it("filters by heyaId and rikishiId simultaneously and preserves sort order", () => {
      const world = MockFactory.createWorld();
      world.year = 2026;
      if (world.calendar) {
        world.calendar.currentWeek = 5;
        world.calendar.currentDay = 1;
      }
      world.week = 5;

      const e1 = logEngineEvent(world, {
        type: "TRAINING_UPDATE",
        category: "training",
        heyaId: "h1",
        rikishiId: "r1",
        title: "E1",
        summary: "S1",
        data: {},
      });

      if (world.calendar) {
        world.calendar.currentWeek = 6;
        world.calendar.currentDay = 3;
      }
      world.week = 6;
      const e2 = logEngineEvent(world, {
        type: "TRAINING_UPDATE",
        category: "training",
        heyaId: "h1",
        rikishiId: "r1",
        title: "E2",
        summary: "S2",
        data: {},
      });

      logEngineEvent(world, {
        type: "TRAINING_UPDATE",
        category: "training",
        heyaId: "h2",
        rikishiId: "r1",
        title: "E3",
        summary: "S3",
        data: {},
      });

      const matched = queryEvents(world, { heyaId: "h1", rikishiId: "r1" });
      expect(matched.length).toBe(2);
      // Descending time: e2 (week 6) before e1 (week 5)
      expect(matched[0].id).toBe(e2?.id);
      expect(matched[1].id).toBe(e1?.id);
    });
  });
});

describe("events.test.ts - Helpers & Cleanup", () => {
  describe("EventBus", () => {
    it("wraps logEngineEvent correctly for standard domains", () => {
      const world = MockFactory.createWorld();

      const injuryEvent = EventBus.medicalReportBase(
        world,
        {
          rikishiId: "r1",
          heyaId: "h1",
          shikona: "Test",
          status: "injury",
          score: 5,
        },
        "headline"
      );
      expect(injuryEvent?.category).toBe("injury");
      expect(injuryEvent?.importance).toBe("headline");

      const bashoEvent = EventBus.bashoStatus(world, {
        status: "started",
        day: 1,
        reason: "hatsu",
      });
      expect(bashoEvent?.type).toBe("BASHO_STATUS");
      expect(bashoEvent?.data?.status).toBe("started");

      expect(world.narrative.events.log.length).toBe(2);
    });
  });

  describe("rolling event log cap", () => {
    it("classifies durable events", () => {
      expect(isDurableEvent({ category: "training", importance: "minor" })).toBe(false);
      expect(isDurableEvent({ category: "narrative", importance: "notable" })).toBe(false);
      expect(isDurableEvent({ category: "match", importance: "notable" })).toBe(false);
      expect(isDurableEvent({ category: "career", importance: "minor" })).toBe(true);
      expect(isDurableEvent({ category: "basho", importance: "minor" })).toBe(true);
      expect(isDurableEvent({ category: "milestone", importance: "minor" })).toBe(true);
      expect(isDurableEvent({ category: "discipline", importance: "minor" })).toBe(true);
      expect(isDurableEvent({ category: "promotion", importance: "minor" })).toBe(true);
      expect(isDurableEvent({ category: "economy", importance: "headline" })).toBe(true);
    });

    it("bounds unprotected events while retaining durable classes", () => {
      const world = MockFactory.createWorld();
      ensureEventsState(world);
      const events = world.narrative.events;

      // Durable events seeded first — must survive regardless of position.
      events.log.push(
        {
          id: "durable-career",
          type: "LIFECYCLE_EVENT" as EngineEventType,
          category: "career",
          importance: "minor",
          year: 2026,
          week: 1,
          month: 1,
          phase: "weekly",
          scope: "world",
          title: "career",
          summary: "s",
          data: {},
          tags: [],
        },
        {
          id: "durable-headline",
          type: "FINANCIAL_ALERT" as EngineEventType,
          category: "economy",
          importance: "headline",
          year: 2026,
          week: 1,
          month: 1,
          phase: "weekly",
          scope: "world",
          title: "headline",
          summary: "s",
          data: {},
          tags: [],
        }
      );

      const noiseCount = MAX_LIVE_EVENT_LOG + EVENT_LOG_TRIM_SLACK + 10;
      for (let i = 0; i < noiseCount; i++) {
        logEngineEvent(world, {
          type: "TRAINING_UPDATE" as EngineEventType,
          category: "training",
          title: `noise-${i}`,
          summary: "n",
          data: {},
        });
      }

      // Cap bound holds: durable (2) + unprotected capped at
      // MAX_LIVE_EVENT_LOG after each trim, plus up to SLACK accumulation
      // before the next trim fires.
      expect(events.log.length).toBeLessThanOrEqual(MAX_LIVE_EVENT_LOG + EVENT_LOG_TRIM_SLACK + 2);
      // Durable events survived despite being the oldest entries.
      expect(events.log.some((e) => e.id === "durable-career")).toBe(true);
      expect(events.log.some((e) => e.id === "durable-headline")).toBe(true);
      // Newest noise retained; oldest noise dropped.
      expect(events.log.some((e) => e.title === `noise-${noiseCount - 1}`)).toBe(true);
      expect(events.log.some((e) => e.title === "noise-0")).toBe(false);
    });
  });

  describe("EventBus - Expanded Factories", () => {
    it("emits OYAKATA_MOOD_SHIFT via oyakataMoodShift factory", () => {
      const world = MockFactory.createWorld();
      EventBus.oyakataMoodShift(world, "h1", { oldMood: "content", newMood: "furious" });

      const events = queryEvents(world, { category: "narrative" });
      expect(events.length).toBe(1);
      expect(events[0].type).toBe("OYAKATA_MOOD_SHIFT");
      expect(events[0].data?.newMood).toBe("furious");
    });

    it("emits NPC_MANAGER_DECISION via managementDecision factory", () => {
      const world = MockFactory.createWorld();
      EventBus.managementDecision(
        world,
        "h1",
        { intensity: "punishing", reasoning: "Test" },
        "notable"
      );

      const events = queryEvents(world, { category: "training" });
      expect(events.length).toBe(1);
      expect(events[0].type).toBe("NPC_MANAGER_DECISION");
      expect(events[0].importance).toBe("notable");
    });

    it("emits FACILITY_UPGRADED via facilityUpdate factory", () => {
      const world = MockFactory.createWorld();
      EventBus.facilityUpdate(world, "h1", { axis: "training", newLevel: 50 }, "UPGRADED");

      const events = queryEvents(world, { category: "facility" });
      expect(events.length).toBe(1);
      expect(events[0].type).toBe("FACILITY_UPGRADED");
      expect(events[0].data?.axis).toBe("training");
    });

    it("emits LIFECYCLE_EVENT via lifecycleAction factory", () => {
      const world = MockFactory.createWorld();
      EventBus.lifecycleAction(
        world,
        { rikishiId: "r1", status: "naturalization" },
        "naturalization"
      );

      const events = queryEvents(world, { category: "career" });
      expect(events.length).toBe(1);
      expect(events[0].type).toBe("LIFECYCLE_EVENT");
      expect(events[0].data?.status).toBe("naturalization");
    });

    it("emits GOVERNANCE_RULING via governanceRuling factory", () => {
      const world = MockFactory.createWorld();
      world.heyas = new Map([["h1", MockFactory.createHeya("h1", { name: "MockHeya" })]]);
      EventBus.governanceRuling(world, "h1", {
        decision: "ban",
        reason: "Scandal",
        incident: "drugs",
      });

      const events = queryEvents(world, { category: "discipline" });
      expect(events.length).toBe(1);
      expect(events[0].type).toBe("GOVERNANCE_RULING");
    });

    it("governanceRuling event has correct heyaId in scope", () => {
      const world = MockFactory.createWorld();
      EventBus.governanceRuling(world, "h1", {
        decision: "suspension",
        reason: "Misconduct",
        incident: "assault",
      });

      const events = queryEvents(world, { category: "discipline" });
      expect(events.length).toBe(1);
      expect(events[0].scope).toBe("heya");
      expect(events[0].heyaId).toBe("h1");
    });

    it("governanceRuling event title and summary are non-empty strings", () => {
      const world = MockFactory.createWorld();
      EventBus.governanceRuling(world, "h1", {
        decision: "warning",
        reason: "Tardiness",
        incident: "discipline",
      });

      const events = queryEvents(world, { category: "discipline" });
      expect(events.length).toBe(1);
      expect(typeof events[0].title).toBe("string");
      expect(events[0].title.length).toBeGreaterThan(0);
      expect(typeof events[0].summary).toBe("string");
      expect(events[0].summary.length).toBeGreaterThan(0);
    });

    it("governanceRuling enriches context with heya name and oyakata name", () => {
      const world = MockFactory.createWorld({
        heyas: new Map([
          ["h1", MockFactory.createHeya("h1", { name: "Isegahama", oyakataId: "o1" })],
        ]),
        oyakata: new Map([
          ["o1", mockOyakata("o1", { name: "Master Isegahama", shikona: "Isegahama-Oyakata" })],
        ]),
      });
      EventBus.governanceRuling(world, "h1", {
        decision: "ban",
        reason: "Scandal",
        incident: "drugs",
      });

      const events = queryEvents(world, { category: "discipline" });
      expect(events.length).toBe(1);
      expect(events[0].data?.heya).toBe("Isegahama");
      expect(events[0].data?.oyakata).toBe("Master Isegahama");
    });
  });
});
