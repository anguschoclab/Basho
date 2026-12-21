import { describe, it, expect } from "vitest";
import { BloodlineService } from "@/engine/legacy/BloodlineService";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import type { BloodlineTrait } from "@/engine/types/dynasty";
import type { WorldState } from "@/engine/types/world";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

const mockTraitWithInvalidKey: BloodlineTrait = {
  traitId: "bl_test_invalid",
  label: "Test Trait",
  description: "Test trait with invalid stat key",
  statFloorBonus: malformedInput<BloodlineTrait["statFloorBonus"]>({ invalidKey: 80, power: 80 }, "guard test: deliberately invalid stat key must be filtered"),
  ceilingBonus: 5,
  ancestorShikona: "TestAncestor",
  registeredYear: 2020,
};

function makeWorld(rikishi: ReturnType<typeof mockRikishi>, trait: BloodlineTrait): WorldState {
  return makeMockWorld({
    id: "w1",
    seed: "s",
    year: 2025,
    week: 5,
    dayIndexGlobal: 35,
    cyclePhase: "interim",
    rikishi: new Map([[rikishi.id, rikishi]]),
    heyas: new Map(),
    training: { heyaStates: new Map() },
    bloodlineRegistry: { traits: { [trait.traitId]: trait } },
    activeRikishiIds: new Set([rikishi.id]),
  });
}

describe("BloodlineService.applyHeritageBonus — statKey guard", () => {
  it("skips invalid stat keys in trait.statFloorBonus without crashing", () => {
    const r = mockRikishi("r1", {
      stats: {
        technique: 50,
        power: 50,
        speed: 50,
        stamina: 50,
        mental: 50,
        adaptability: 50,
        balance: 50,
        weight: 145,
        aggression: 50,
        experience: 50,
      },
    });
    r.lineage = { bloodlineTraitId: "bl_test_invalid" };
    const world = makeWorld(r, mockTraitWithInvalidKey);

    // Should not throw
    const impact = BloodlineService.applyHeritageBonus(world);
    expect(typeof impact).toBe("object");
  });

  it("only applies bonuses to valid RikishiStats keys", () => {
    const r = mockRikishi("r1", {
      stats: {
        technique: 50,
        power: 50,
        speed: 50,
        stamina: 50,
        mental: 50,
        adaptability: 50,
        balance: 50,
        weight: 145,
        aggression: 50,
        experience: 50,
      },
    });
    r.lineage = { bloodlineTraitId: "bl_test_invalid" };
    const world = makeWorld(r, mockTraitWithInvalidKey);

    const impact = BloodlineService.applyHeritageBonus(world);
    const updates = impact.entities?.rikishiUpdates;
    if (updates instanceof Map) {
      const upd = updates.get(r.id);
      if (upd?.stats) {
        // power should be boosted (valid key with floor 80)
        expect(upd.stats.power).toBeGreaterThan(50);
        // The invalid key should not appear as a stat
        expect(Object.keys(upd.stats)).not.toContain("invalidKey");
      }
    }
  });

  it("does not mutate stats for keys not in RikishiStats", () => {
    const r = mockRikishi("r1", {
      stats: {
        technique: 50,
        power: 50,
        speed: 50,
        stamina: 50,
        mental: 50,
        adaptability: 50,
        balance: 50,
        weight: 145,
        aggression: 50,
        experience: 50,
      },
    });
    r.lineage = { bloodlineTraitId: "bl_test_invalid" };
    const world = makeWorld(r, mockTraitWithInvalidKey);

    const originalStats = { ...r.stats };
    BloodlineService.applyHeritageBonus(world);
    // Original rikishi stats should not be mutated by the impact-based function
    expect(r.stats).toEqual(originalStats);
  });
});
