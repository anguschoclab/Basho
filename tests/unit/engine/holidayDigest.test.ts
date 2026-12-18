// @vitest-environment node
import { describe, it, expect } from "vitest";
import { buildHolidayDigest, type HolidayGateTriggered } from "@/engine/calendar/holiday";
import { makeMockWorld, mockEngineEvent } from "@tests/unit/engine/utils";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import type { EngineEvent, EngineEventType } from "@/engine/types/events";
import type { WorldState } from "@/engine/types/world";

// These tests exercise the REAL production digest builder. Legacy substring
// branches (type.includes("STAFF"/"YUSHO")) are migration-tolerant paths for
// event types that predate the current EngineEventType union — no valid
// current type contains those substrings, so those cases go through the
// documented malformedInput escape as legacy-save inputs.

const LEGACY_TYPE_REASON =
  "legacy save event types predate the current EngineEventType union; the digest substring branches are migration-tolerant";

function legacyType(type: string): EngineEventType {
  return malformedInput<EngineEventType>(type, LEGACY_TYPE_REASON);
}

function makeWorld(events: EngineEvent[]): WorldState {
  return makeMockWorld({
    events: { version: "1.0.0", log: events, dedupe: {} },
  });
}

describe("buildHolidayDigest", () => {
  it("returns no categories and 'No time passed' headline when daysAdvanced is 0 and no gate", () => {
    const world = makeWorld([]);
    const digest = buildHolidayDigest(world, 0, 0, null);
    expect(digest.categories).toHaveLength(0);
    expect(digest.headline).toBe("No time passed.");
  });

  it("includes welfare events in stable category", () => {
    const events = [
      mockEngineEvent({
        id: "e1",
        type: "WELFARE_COMPLIANCE",
        category: "welfare",
        title: "Welfare Check",
        week: 10,
      }),
    ];
    const world = makeWorld(events);
    const digest = buildHolidayDigest(world, 0, 5, null);
    const stable = digest.categories.find((c) => c.id === "stable");
    expect(stable).toBeDefined();
    expect(stable?.items).toContain("Welfare Check");
  });

  it("includes training events in stable category", () => {
    const events = [
      mockEngineEvent({
        id: "e1",
        type: "TRAINING_UPDATE",
        category: "training",
        title: "Training Update",
        week: 10,
      }),
    ];
    const world = makeWorld(events);
    const digest = buildHolidayDigest(world, 0, 5, null);
    const stable = digest.categories.find((c) => c.id === "stable");
    expect(stable).toBeDefined();
    expect(stable?.items).toContain("Training Update");
  });

  it("includes legacy events with type containing STAFF in stable category", () => {
    const events = [
      mockEngineEvent({
        id: "e1",
        type: legacyType("STAFF_HIRED"),
        category: "misc",
        title: "Staff Hired",
        week: 10,
      }),
    ];
    const world = makeWorld(events);
    const digest = buildHolidayDigest(world, 0, 5, null);
    const stable = digest.categories.find((c) => c.id === "stable");
    expect(stable).toBeDefined();
    expect(stable?.items).toContain("Staff Hired");
  });

  it("includes basho category events in basho category", () => {
    const events = [
      mockEngineEvent({
        id: "e1",
        type: "BASHO_STATUS",
        category: "basho",
        title: "Basho Update",
        week: 10,
      }),
    ];
    const world = makeWorld(events);
    const digest = buildHolidayDigest(world, 0, 5, null);
    const basho = digest.categories.find((c) => c.id === "basho");
    expect(basho).toBeDefined();
    expect(basho?.items).toContain("Basho Update");
  });

  it("includes legacy events with type containing YUSHO in basho category", () => {
    const events = [
      mockEngineEvent({
        id: "e1",
        type: legacyType("BASHO_YUSHO_WIN"),
        category: "misc",
        title: "Yusho Award",
        week: 10,
      }),
    ];
    const world = makeWorld(events);
    const digest = buildHolidayDigest(world, 0, 5, null);
    const basho = digest.categories.find((c) => c.id === "basho");
    expect(basho).toBeDefined();
  });

  it("includes economy category events in economy category", () => {
    const events = [
      mockEngineEvent({
        id: "e1",
        type: "FINANCIAL_ALERT",
        category: "economy",
        title: "Financial Alert",
        week: 10,
      }),
    ];
    const world = makeWorld(events);
    const digest = buildHolidayDigest(world, 0, 5, null);
    const econ = digest.categories.find((c) => c.id === "economy");
    expect(econ).toBeDefined();
    expect(econ?.items).toContain("Financial Alert");
  });

  it("includes sponsor category events in economy category", () => {
    const events = [
      mockEngineEvent({
        id: "e1",
        type: "FINANCIAL_ALERT",
        category: "sponsor",
        title: "Sponsor Deal",
        week: 10,
      }),
    ];
    const world = makeWorld(events);
    const digest = buildHolidayDigest(world, 0, 5, null);
    const econ = digest.categories.find((c) => c.id === "economy");
    expect(econ).toBeDefined();
    expect(econ?.items).toContain("Sponsor Deal");
  });

  it("includes discipline category events in governance category", () => {
    const events = [
      mockEngineEvent({
        id: "e1",
        type: "GOVERNANCE_RULING",
        category: "discipline",
        title: "Governance Ruling",
        week: 10,
      }),
    ];
    const world = makeWorld(events);
    const digest = buildHolidayDigest(world, 0, 5, null);
    const gov = digest.categories.find((c) => c.id === "governance");
    expect(gov).toBeDefined();
    expect(gov?.items).toContain("Governance Ruling");
  });

  it("includes career category events in history category", () => {
    const events = [
      mockEngineEvent({
        id: "e1",
        type: "RETIREMENT_ANNOUNCED",
        category: "career",
        title: "Retirement",
        week: 10,
      }),
    ];
    const world = makeWorld(events);
    const digest = buildHolidayDigest(world, 0, 5, null);
    const history = digest.categories.find((c) => c.id === "history");
    expect(history).toBeDefined();
    expect(history?.items).toContain("Retirement");
  });

  it("allows the same event to appear in multiple categories", () => {
    // A legacy event whose type contains both STAFF and BASHO with a welfare
    // category lands in both stable (welfare) and basho (type substring).
    const events = [
      mockEngineEvent({
        id: "e1",
        type: legacyType("STAFF_BASHO"),
        category: "welfare",
        title: "Multi-category",
        week: 10,
      }),
    ];
    const world = makeWorld(events);
    const digest = buildHolidayDigest(world, 0, 5, null);
    const stable = digest.categories.find((c) => c.id === "stable");
    const basho = digest.categories.find((c) => c.id === "basho");
    expect(stable).toBeDefined();
    expect(basho).toBeDefined();
    expect(stable?.items).toContain("Multi-category");
    expect(basho?.items).toContain("Multi-category");
  });

  it("limits stable category to 8 items", () => {
    const events = Array.from({ length: 12 }, (_, i) =>
      mockEngineEvent({
        id: `e${i}`,
        type: "WELFARE_COMPLIANCE",
        category: "welfare",
        title: `Welfare ${i}`,
        week: 10,
      })
    );
    const world = makeWorld(events);
    const digest = buildHolidayDigest(world, 0, 5, null);
    const stable = digest.categories.find((c) => c.id === "stable");
    expect(stable).toBeDefined();
    expect(stable?.items).toHaveLength(8);
  });

  it("limits non-stable categories to 5 items", () => {
    const events = Array.from({ length: 10 }, (_, i) =>
      mockEngineEvent({
        id: `e${i}`,
        type: "BASHO_STATUS",
        category: "basho",
        title: `Basho ${i}`,
        week: 10,
      })
    );
    const world = makeWorld(events);
    const digest = buildHolidayDigest(world, 0, 5, null);
    const basho = digest.categories.find((c) => c.id === "basho");
    expect(basho).toBeDefined();
    expect(basho?.items).toHaveLength(5);
  });

  it("excludes events before startWeek", () => {
    const startDay = 70; // week 10
    const events = [
      mockEngineEvent({
        id: "e1",
        type: "WELFARE_COMPLIANCE",
        category: "welfare",
        title: "Old Event",
        week: 5,
      }),
      mockEngineEvent({
        id: "e2",
        type: "WELFARE_COMPLIANCE",
        category: "welfare",
        title: "New Event",
        week: 10,
      }),
    ];
    const world = makeWorld(events);
    const digest = buildHolidayDigest(world, startDay, 5, null);
    const stable = digest.categories.find((c) => c.id === "stable");
    expect(stable).toBeDefined();
    expect(stable?.items).toContain("New Event");
    expect(stable?.items).not.toContain("Old Event");
  });

  it("includes gate message in headline when gate is triggered", () => {
    const world = makeWorld([]);
    const gate: HolidayGateTriggered = {
      gate: "insolvencyWarning",
      message: "Solvency risk rising.",
      dayIndex: 5,
    };
    const digest = buildHolidayDigest(world, 0, 5, gate);
    expect(digest.headline).toContain("Holiday interrupted after 5 days");
    expect(digest.headline).toContain("Solvency risk rising.");
  });

  it("generates correct headline for single day", () => {
    const world = makeWorld([]);
    const digest = buildHolidayDigest(world, 0, 1, null);
    expect(digest.headline).toBe("1 day passed — 0 events recorded while you were away.");
  });

  it("generates correct headline for multiple days with events", () => {
    const events = [
      mockEngineEvent({
        id: "e1",
        type: "WELFARE_COMPLIANCE",
        category: "welfare",
        title: "Event 1",
        week: 10,
      }),
      mockEngineEvent({
        id: "e2",
        type: "TRAINING_UPDATE",
        category: "training",
        title: "Event 2",
        week: 10,
      }),
    ];
    const world = makeWorld(events);
    const digest = buildHolidayDigest(world, 0, 7, null);
    expect(digest.headline).toBe("7 days passed — 2 events recorded while you were away.");
  });
});
