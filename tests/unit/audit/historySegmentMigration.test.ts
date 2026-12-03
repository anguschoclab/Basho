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
 * Note the naming collision the slice must handle deliberately: the flat
 * field `history` (the event/record ledger) nests inside the `history`
 * segment, yielding `world.history.history` unless the slice renames the
 * inner field. The migration plan must document which choice it makes and
 * pin it here.
 */
const HISTORY_FIELDS = [
  "history",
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
  it("world.history exists as a substructure", () => {
    const world = MockFactory.createWorld({ seed: "history-segment-test" });
    expect(world.history, "world.history substructure missing").toBeDefined();
    expect(typeof world.history).toBe("object");
  });

  it("history fields are readable through world.history", () => {
    const world = MockFactory.createWorld({ seed: "history-segment-test" });
    world.history.records = {} as never;
    expect(world.history.records).toEqual({});
  });

  it("flat legacy history fields no longer exist on the world object", () => {
    const world = MockFactory.createWorld({ seed: "history-segment-test" });
    for (const key of HISTORY_FIELDS) {
      expect(
        key in world,
        `legacy flat field "${key}" still present on world — migration incomplete`,
      ).toBe(false);
    }
  });

  it("the segmentation map classifies the history segment, not the flat fields", () => {
    const classified = Object.keys(WORLDSTATE_SEGMENTS);
    expect(classified).toContain("history");
    for (const key of HISTORY_FIELDS) {
      if (key === "history") continue; // the field and segment share a name
      expect(
        classified,
        `segmentation map still classifies flat "${key}" — should classify the segment`,
      ).not.toContain(key);
    }
  });
});
