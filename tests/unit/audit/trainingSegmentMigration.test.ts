import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { WORLDSTATE_SEGMENTS } from "@tests/helpers/worldStateSegments";
import type { WorldState } from "@/engine/types/world";

/**
 * Structural contract for the training-segment migration — the fifth
 * incremental WorldState segmentation slice, following runtime, recruitment,
 * economy, and history. RED before the migration lands; must pass unmodified
 * after.
 *
 * The four training-cycle fields move from flat WorldState keys into the
 * `training` substructure. Measured surface before migration: ~260 mentions
 * across 71 files (32 production files), with ~84 direct-ish world reads and
 * ~40 write-ish sites. All four are persisted truth: mid-week training plans,
 * sparring chemistry, active-basho NPC posture, and player custom kesho
 * configuration must all survive save/load.
 *
 * Naming decision pinned here: the per-heya `trainingState` map is renamed
 * to `heyaStates` as it enters the segment, so the canonical path is
 * `world.training.heyaStates` rather than the needlessly repetitive
 * `world.training.trainingState`. The other three field names already carry
 * their own domain meaning and remain unchanged.
 */
const TRAINING_FIELDS = [
  "heyaStates",
  "sparringPairs",
  "bashoNpcPosture",
  "customKeshoConfigs",
] as const;

const LEGACY_FLAT_FIELDS = [
  "trainingState",
  "sparringPairs",
  "bashoNpcPosture",
  "customKeshoConfigs",
] as const;

type TrainingSegmentShape = Partial<Record<(typeof TRAINING_FIELDS)[number], unknown>>;

function trainingSegment(world: WorldState): TrainingSegmentShape | undefined {
  // Compile-safe pre-migration access: world.training does not exist until
  // the type surgery lands, but the contract must remain typecheck-green
  // while RED so the only intended breakage is the failing assertion itself.
  return (world as unknown as { training?: TrainingSegmentShape }).training;
}

describe("WorldState training segment — structural contract", () => {
  it("world.training exists as a substructure", () => {
    const world = MockFactory.createWorld({ seed: "training-segment-test" });
    const segment = trainingSegment(world);
    expect(segment, "world.training substructure missing").toBeDefined();
    expect(typeof segment).toBe("object");
  });

  it("training fields are readable through world.training, with trainingState renamed", () => {
    const world = MockFactory.createWorld({ seed: "training-segment-test" });
    const segment = trainingSegment(world);
    expect(segment, "world.training substructure missing").toBeDefined();
    if (!segment) return;

    segment.heyaStates = new Map();
    segment.sparringPairs = new Map();
    segment.bashoNpcPosture = {};
    segment.customKeshoConfigs = {};
    for (const key of TRAINING_FIELDS) {
      expect(key in segment, `training segment field "${key}" is not writable`).toBe(true);
    }
    expect(
      "trainingState" in segment,
      'inner per-heya map must be named "heyaStates", not "trainingState"',
    ).toBe(false);
  });

  it("flat legacy training fields no longer exist on the world object", () => {
    // Supply every flat field explicitly. They are all optional, so a default
    // factory world would make this test vacuously green pre-migration; after
    // migration the factory must fold these legacy convenience overrides into
    // the nested segment instead of emitting flat keys.
    const world = MockFactory.createWorld({
      seed: "training-segment-test",
      trainingState: new Map(),
      sparringPairs: new Map(),
      bashoNpcPosture: {},
      customKeshoConfigs: {},
    });
    for (const key of LEGACY_FLAT_FIELDS) {
      expect(
        key in world,
        `legacy flat field "${key}" still present on world — migration incomplete`,
      ).toBe(false);
    }
  });

  it("the segmentation map classifies the training substructure, not the flat fields", () => {
    const map = WORLDSTATE_SEGMENTS.training as readonly string[];
    expect(map).toContain("training");
    for (const key of LEGACY_FLAT_FIELDS) {
      expect(
        map.includes(key),
        `segmentation map still classifies flat field "${key}" as top-level`,
      ).toBe(false);
    }
  });
});
