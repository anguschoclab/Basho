import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { WORLDSTATE_SEGMENTS } from "@tests/helpers/worldStateSegments";

/**
 * Structural contract for the economy-segment migration — the third
 * incremental WorldState segmentation slice, following the runtime and
 * recruitment templates. RED before the migration lands; must pass
 * unmodified after.
 *
 * The nine economy fields move from flat WorldState keys into the `economy`
 * substructure. Unlike the prior slices, ALL nine are persisted truth
 * (governance rulings, faction state, the myoseki market, sponsor pool,
 * media state, rikishi council, encouragement log) — no ephemeral exceptions,
 * so the serialized segment nests wholesale.
 */
const ECONOMY_FIELDS = [
  "governanceLog",
  "factions",
  "factionPostures",
  "jsaBoard",
  "myosekiMarket",
  "sponsorPool",
  "mediaState",
  "rikishiCouncil",
  "encouragementLog",
] as const;

describe("WorldState economy segment — structural contract", () => {
  it("world.economy exists as a substructure", () => {
    const world = MockFactory.createWorld({ seed: "economy-segment-test" });
    expect(world.economy, "world.economy substructure missing").toBeDefined();
    expect(typeof world.economy).toBe("object");
  });

  it("economy fields are readable through world.economy", () => {
    const world = MockFactory.createWorld({ seed: "economy-segment-test" });
    world.economy.governanceLog = [];
    expect(world.economy.governanceLog).toEqual([]);
  });

  it("flat legacy economy fields no longer exist on the world object", () => {
    const world = MockFactory.createWorld({ seed: "economy-segment-test" });
    for (const key of ECONOMY_FIELDS) {
      expect(
        key in world,
        `legacy flat field "${key}" still present on world — migration incomplete`,
      ).toBe(false);
    }
  });

  it("the segmentation map classifies the economy substructure, not the flat fields", () => {
    const map = WORLDSTATE_SEGMENTS.economy as readonly string[];
    expect(map).toContain("economy");
    for (const key of ECONOMY_FIELDS) {
      expect(
        map.includes(key),
        `segmentation map still classifies flat field "${key}" as top-level`,
      ).toBe(false);
    }
  });
});
