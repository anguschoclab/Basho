import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { WORLDSTATE_SEGMENTS } from "@tests/helpers/worldStateSegments";

/**
 * Structural contract for the history-segment migration — the fourth
 * incremental WorldState segmentation slice, following the runtime,
 * recruitment, and economy templates. RED before the migration lands;
 * must pass unmodified after.
 *
 * The ten history fields move from flat WorldState keys into the `history`
 * substructure. Measured surface before migration: ~290 read sites
 * (~113 direct production world-access), 16 impact-write sites — fewer
 * writers than economy (37), so channel composition is simpler; the cost
 * is receiver diversity, same as recruitment.
 *
 * Naming decision pinned by the campaign plan: the flat `history` ledger is
 * renamed to `ledger` as it enters the segment, so the canonical path is
 * `world.history.ledger` rather than the needlessly confusing
 * `world.history.history`. Because the segment and the old flat field share
 * the top-level key `history`, absence of the legacy field cannot be tested
 * by key presence; it is tested by the object shape instead.
 */
const HISTORY_FIELDS = [
  "ledger",
  "historyIndex",
  "hallOfFame",
  "awardLog",
  "almanacSnapshots",
  "records",
  "globalKimariteStats",
  "allTimeKimariteStats",
  "objectivesState",
  "achievements",
] as const;

const LEGACY_FLAT_FIELDS = [
  "historyIndex",
  "hallOfFame",
  "awardLog",
  "almanacSnapshots",
  "records",
  "globalKimariteStats",
  "allTimeKimariteStats",
  "objectivesState",
  "achievements",
] as const;

describe("WorldState history segment — structural contract", () => {
  it("world.history exists as a non-array substructure", () => {
    const world = MockFactory.createWorld({ seed: "history-segment-test" });
    expect(world.history, "world.history substructure missing").toBeDefined();
    expect(typeof world.history).toBe("object");
    expect(
      Array.isArray(world.history),
      "world.history is still the legacy flat BashoResult[] ledger"
    ).toBe(false);
  });

  it("history fields are readable through world.history, with the ledger renamed", () => {
    const world = MockFactory.createWorld({ seed: "history-segment-test" });
    const segment: object = world.history;
    expect(Array.isArray(Reflect.get(segment, "ledger"))).toBe(true);
    expect(Reflect.get(segment, "records")).toBeDefined();
    expect(Reflect.get(segment, "globalKimariteStats")).toBeDefined();
    for (const key of HISTORY_FIELDS) {
      Reflect.set(segment, key, key === "ledger" ? [] : undefined);
      expect(key in segment, `history segment field "${key}" is not writable`).toBe(true);
    }
    expect("history" in segment, 'inner ledger must be named "ledger", not "history"').toBe(false);
  });

  it("flat legacy history fields no longer exist on the world object", () => {
    const world = MockFactory.createWorld({ seed: "history-segment-test" });
    for (const key of LEGACY_FLAT_FIELDS) {
      expect(
        key in world,
        `legacy flat field "${key}" still present on world — migration incomplete`
      ).toBe(false);
    }
  });

  it("the segmentation map classifies the history substructure, not the flat fields", () => {
    const map = WORLDSTATE_SEGMENTS.history as readonly string[];
    expect(map).toContain("history");
    for (const key of LEGACY_FLAT_FIELDS) {
      expect(
        map.includes(key),
        `segmentation map still classifies flat field "${key}" as top-level`
      ).toBe(false);
    }
  });
});
