import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { WORLDSTATE_SEGMENTS } from "@tests/helpers/worldStateSegments";

/**
 * Structural contract for the recruitment-segment migration — the second
 * incremental WorldState segmentation slice, following the runtime template.
 * RED before the migration lands; must pass unmodified after.
 *
 * The eight recruitment fields move from flat WorldState keys into the
 * `recruitment` substructure. Seven are persisted truth (talent/candidate
 * pools, NPC AI posture, scout missions, staff candidates, player fog-of-war
 * knowledge); `perceptionCache` is deliberately non-persisted (derivable
 * cache) — the migration must preserve that asymmetry exactly.
 */
const RECRUITMENT_FIELDS = [
  "talentPool",
  "candidatePool",
  "activeScoutMissions",
  "npcScoutingPriorities",
  "npcBidPolicies",
  "staffCandidatePool",
  "perceptionCache",
  "playerKnowledge",
] as const;

describe("WorldState recruitment segment — structural contract", () => {
  it("world.recruitment exists as a substructure", () => {
    const world = MockFactory.createWorld({ seed: "recruitment-segment-test" });
    expect(world.recruitment, "world.recruitment substructure missing").toBeDefined();
    expect(typeof world.recruitment).toBe("object");
  });

  it("recruitment fields are readable through world.recruitment", () => {
    const world = MockFactory.createWorld({ seed: "recruitment-segment-test" });
    world.recruitment.npcScoutingPriorities = { h1: "aggressive" };
    expect(world.recruitment.npcScoutingPriorities?.h1).toBe("aggressive");
  });

  it("flat legacy recruitment fields no longer exist on the world object", () => {
    const world = MockFactory.createWorld({ seed: "recruitment-segment-test" });
    for (const key of RECRUITMENT_FIELDS) {
      expect(
        key in world,
        `legacy flat field "${key}" still present on world — migration incomplete`,
      ).toBe(false);
    }
  });

  it("the segmentation map classifies the recruitment substructure, not the flat fields", () => {
    const map = WORLDSTATE_SEGMENTS.recruitment as readonly string[];
    expect(map).toContain("recruitment");
    for (const key of RECRUITMENT_FIELDS) {
      expect(
        map.includes(key),
        `segmentation map still classifies flat field "${key}" as top-level`,
      ).toBe(false);
    }
  });
});
