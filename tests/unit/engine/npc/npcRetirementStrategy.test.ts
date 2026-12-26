import { describe, it, expect } from "vitest";
import { DefaultRetirementStrategy } from "@/engine/npc/strategy/npcRetirementStrategy";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { Oyakata } from "@/engine/types/oyakata";

function mockOyakata(overrides: Partial<Oyakata> = {}): Oyakata {
  return {
    id: "oyakata-1",
    heyaId: "heya-1",
    name: "Test Oyakata",
    shikona: "Test Shikona",
    age: 55,
    archetype: "traditionalist",
    traits: { starBias: 0.3, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    yearsInCharge: 10,
    quirks: ["cold_pragmatist"],
    rivalrySensitivity: 0.5,
    mood: "content",
    ...overrides,
  };
}

describe("npcRetirementStrategy — force-retire rule (W5.1: natural duplicate removed)", () => {
  it("natural retirement is no longer the NPC strategy's job — only the basho-end batch evaluates it", () => {
    // W5.1 extinction pin: a mandatory-age rikishi in an NPC heya must NOT be
    // retired by the monthly strategy — the unified basho-end batch is the only
    // natural-retirement path, uniform across modes and ownership. Pre-W5.1 the
    // monthly NATURAL_RULE duplicate doubled NPC-roster exposure (parity defect).
    const r = createRikishiFixture("r45", { birthYear: 2005, rank: "maegashira", stats: { power: 60 } });
    const heya = createHeyaFixture("heya-1", { rikishiIds: ["r45"] });
    const world = createWorldFixture({
      year: 2050,
      calendar: { currentWeek: 1 },
      seed: "test-npc-no-natural",
    });
    world.rikishi.set("r45", r);

    const impact = DefaultRetirementStrategy.evaluateRetirements(world, heya, mockOyakata());
    const resolved = resolveImpacts(world, [impact]);
    const still = resolved.rikishi.get("r45");
    expect(still?.isRetired).toBeFalsy();
    expect(resolved.historicalRikishi.has("r45")).toBe(false);
  });

  it("force-retire rule never targets rikishi under age 28", () => {
    // 16 rikishi all age 20 (born 2030 at world.year 2050), heya full at 16
    const ids: string[] = [];
    const world = createWorldFixture({
      year: 2050,
      calendar: { currentWeek: 1 },
      seed: "test-npc-force",
    });
    for (let i = 0; i < 16; i++) {
      const id = `young_${i}`;
      ids.push(id);
      world.rikishi.set(id, createRikishiFixture(id, { birthYear: 2030, rank: "jonokuchi", stats: { power: 30 } }));
    }
    const heya = createHeyaFixture("heya-1", { rikishiIds: ids });
    const oyakata = mockOyakata({
      traits: { starBias: 0.8, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    });

    const impact = DefaultRetirementStrategy.evaluateRetirements(world, heya, oyakata);
    const resolved = resolveImpacts(world, [impact]);

    // No rikishi under 28 should be retired
    for (const id of ids) {
      const r = resolved.rikishi.get(id);
      expect(r?.isRetired).toBeFalsy();
    }
  });
});
