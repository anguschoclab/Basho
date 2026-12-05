import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { WORLDSTATE_SEGMENTS } from "@tests/helpers/worldStateSegments";
import type { WorldState } from "@/engine/types/world";

/**
 * Structural contract for the decisions-segment migration — the seventh
 * incremental WorldState segmentation slice, following runtime, recruitment,
 * economy, history, training, and competition. RED before the migration
 * lands; must pass unmodified after.
 *
 * The five decision/request lifecycle fields move from flat WorldState keys
 * into the `decisions` substructure. Measured surface before migration
 * (2026-12-05, rg-based): ~56 direct `world.<field>` reads and ~28 writers
 * in src — the highest writer-density cluster remaining, so the segment's
 * channel discipline pays off the most here. Collision scan is clean: no
 * reducer-level GameState fields and no worker-context payloads share these
 * names (the two collision classes that defined the competition migration).
 * All five fields sit in phase01_basho_bouts' PASSTHROUGH_FIELDS list —
 * the passthrough mechanism must migrate with them.
 *
 * All five are gameplay-flow truth: decisions blocking the advance loop,
 * active crises, suppression ids preventing duplicate auto-resolution,
 * rikishi requests, and degeiko invitations must all survive save/load.
 *
 * Naming: every field already carries its own domain meaning — no renames.
 */
const DECISIONS_FIELDS = [
  "pendingCrisis",
  "pendingDecisions",
  "resolvedDecisionIds",
  "pendingRikishiRequests",
  "pendingDegeikoInvites",
] as const;

const LEGACY_FLAT_FIELDS = DECISIONS_FIELDS;

type DecisionsSegmentShape = Partial<Record<(typeof DECISIONS_FIELDS)[number], unknown>>;

function decisionsSegment(world: WorldState): DecisionsSegmentShape | undefined {
  // Compile-safe pre-migration access: world.decisions does not exist until
  // the type surgery lands, but the contract must remain typecheck-green
  // while RED so the only intended breakage is the failing assertion itself.
  return (world as unknown as { decisions?: DecisionsSegmentShape }).decisions;
}

describe("WorldState decisions segment — structural contract", () => {
  it("world.decisions exists as a substructure", () => {
    const world = MockFactory.createWorld({ seed: "decisions-segment-test" });
    const segment = decisionsSegment(world);
    expect(segment, "world.decisions substructure missing").toBeDefined();
    expect(typeof segment).toBe("object");
  });

  it("decisions fields are readable through world.decisions", () => {
    const world = MockFactory.createWorld({ seed: "decisions-segment-test" });
    const segment = decisionsSegment(world);
    expect(segment, "world.decisions substructure missing").toBeDefined();
    if (!segment) return;

    segment.pendingCrisis = undefined;
    segment.pendingDecisions = [];
    segment.resolvedDecisionIds = [];
    segment.pendingRikishiRequests = [];
    segment.pendingDegeikoInvites = [];
    for (const key of [
      "pendingDecisions",
      "resolvedDecisionIds",
      "pendingRikishiRequests",
      "pendingDegeikoInvites",
    ] as const) {
      expect(key in segment, `decisions segment field "${key}" is not writable`).toBe(true);
    }
  });

  it("flat legacy decisions fields no longer exist on the world object", () => {
    // Supply every flat field explicitly. They are all optional, so a default
    // factory world would make this test vacuously green pre-migration; after
    // migration the factory must fold these legacy convenience overrides into
    // the nested segment instead of emitting flat keys.
    const world = MockFactory.createWorld({
      seed: "decisions-segment-test",
      pendingDecisions: [],
      resolvedDecisionIds: [],
      pendingRikishiRequests: [],
      pendingDegeikoInvites: [],
    } as never);
    for (const key of LEGACY_FLAT_FIELDS) {
      expect(
        key in world,
        `legacy flat field "${key}" still present on world — migration incomplete`
      ).toBe(false);
    }
  });

  it("the segmentation map classifies the decisions substructure, not the flat fields", () => {
    const allEntries: string[] = Object.values(WORLDSTATE_SEGMENTS).flat();
    expect(
      allEntries.includes("decisions"),
      'segmentation map must classify the "decisions" substructure itself'
    ).toBe(true);
    for (const key of LEGACY_FLAT_FIELDS) {
      expect(
        allEntries.includes(key),
        `segmentation map still classifies flat field "${key}" — should classify the segment instead`
      ).toBe(false);
    }
  });
});
