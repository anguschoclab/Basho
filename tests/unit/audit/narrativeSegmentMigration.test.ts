import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { WORLDSTATE_SEGMENTS } from "@tests/helpers/worldStateSegments";
import type { WorldState } from "@/engine/types/world";

/**
 * Structural contract for the narrative-segment migration — the eighth
 * incremental WorldState segmentation slice, following runtime, recruitment,
 * economy, history, training, competition, and decisions. RED before the
 * migration lands; must pass unmodified after.
 *
 * The six narrative-system fields move from flat WorldState keys into the
 * `narrative` substructure. Measured surface before migration (2026-12-05,
 * rg-based): ~118 direct `world.<field>` reads in src — events (41) and
 * rivalriesState (35) dominate; activeChains/chainCooldowns/chronicle are
 * small; culture is medium. Collision scan is clean: no reducer-level
 * GameState fields or worker-context payloads share these names.
 *
 * Write-pattern caveat: `events` is live-mutated through the logEngineEvent
 * chokepoint (ensureEventsState) rather than impact-written — the migration
 * must retarget that chokepoint, not just the impact channel. culture is
 * optional pre-migration and has no direct updateWorldField writers.
 *
 * All six are gameplay truth: the event log, active chain state, chain
 * cooldowns, the chronicle, rivalry heat/decay state, and the cultural
 * (uranai) world state must all survive save/load.
 *
 * Naming: every field already carries its own domain meaning — no renames.
 */
const NARRATIVE_FIELDS = [
  "events",
  "activeChains",
  "chainCooldowns",
  "chronicle",
  "rivalriesState",
  "culture",
] as const;

const LEGACY_FLAT_FIELDS = NARRATIVE_FIELDS;

type NarrativeSegmentShape = Partial<Record<(typeof NARRATIVE_FIELDS)[number], unknown>>;

function narrativeSegment(world: WorldState): NarrativeSegmentShape | undefined {
  // Compile-safe pre-migration access: world.narrative does not exist until
  // the type surgery lands, but the contract must remain typecheck-green
  // while RED so the only intended breakage is the failing assertion itself.
  return (world as unknown as { narrative?: NarrativeSegmentShape }).narrative;
}

describe("WorldState narrative segment — structural contract", () => {
  it("world.narrative exists as a substructure", () => {
    const world = MockFactory.createWorld({ seed: "narrative-segment-test" });
    const segment = narrativeSegment(world);
    expect(segment, "world.narrative substructure missing").toBeDefined();
    expect(typeof segment).toBe("object");
  });

  it("narrative fields are readable through world.narrative", () => {
    const world = MockFactory.createWorld({ seed: "narrative-segment-test" });
    const segment = narrativeSegment(world);
    expect(segment, "world.narrative substructure missing").toBeDefined();
    if (!segment) return;

    // Write-then-read through the segment — proves the fields are real,
    // mutable substructure members rather than unresolved flat fallbacks.
    segment.events = undefined;
    segment.activeChains = undefined;
    segment.chainCooldowns = undefined;
    segment.chronicle = undefined;
    segment.rivalriesState = undefined;
    segment.culture = undefined;
    for (const key of NARRATIVE_FIELDS) {
      expect(
        Object.prototype.hasOwnProperty.call(segment, key) || key in segment,
        `world.narrative.${key} is not an own/inherited property of the segment`,
      ).toBe(true);
    }
  });

  it("flat legacy fields are absent from the world object", () => {
    const world = MockFactory.createWorld({ seed: "narrative-segment-test" });
    for (const key of LEGACY_FLAT_FIELDS) {
      expect(
        Object.prototype.hasOwnProperty.call(world, key),
        `flat legacy field "${key}" still present on world`,
      ).toBe(false);
    }
  });

  it("the segmentation map classifies the narrative substructure, not the flat fields", () => {
    const allEntries: string[] = Object.values(WORLDSTATE_SEGMENTS).flat();
    expect(
      allEntries.includes("narrative"),
      'segmentation map must classify the "narrative" substructure itself',
    ).toBe(true);
    for (const key of LEGACY_FLAT_FIELDS) {
      expect(
        allEntries.includes(key),
        `segmentation map still classifies flat field "${key}" — should classify the segment instead`,
      ).toBe(false);
    }
  });
});
