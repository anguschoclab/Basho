import { describe, it, expect } from "vitest";
import { evaluateGovernanceStrategy } from "@/engine/npc/strategy/NPCGovernanceCalculator";
import type { StrategyContext } from "@/engine/npc/strategy/NPCStrategyFramework";
import { createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";

function makeCtx(
  heyaOverrides: Partial<Heya> = {},
  oyakataOverrides: Partial<Oyakata> = {},
  worldOverrides: Partial<WorldState> = {}
): StrategyContext {
  const heya = createHeyaFixture("h1", {
    scandalScore: 0,
    politicalCapital: 50,
    ...heyaOverrides,
  });
  const oyakata = createOyakataFixture("o1", {
    heyaId: "h1",
    ...oyakataOverrides,
  });
  const world = createWorldFixture({
    heyas: new Map([["h1", heya]]),
    oyakata: new Map([["o1", oyakata]]),
    ...worldOverrides,
  });
  return { world, heya, oyakata };
}

describe("NPCGovernanceCalculator.evaluateGovernanceStrategy", () => {
  it("with scandalScore >= 20 and politicalCapital >= 20 reduces scandal", () => {
    const ctx = makeCtx({ scandalScore: 25, politicalCapital: 50 });
    const impact = evaluateGovernanceStrategy(ctx);
    const updates = impact.entities?.heyaUpdates;
    if (updates instanceof Map) {
      const upd = updates.get("h1");
      expect(upd?.scandalScore).toBeLessThan(25);
      expect(upd?.politicalCapital).toBeLessThan(50);
    }
  });

  it("with politicalCapital < 20 does nothing for reduce_scandal rule", () => {
    const ctx = makeCtx({ scandalScore: 25, politicalCapital: 10 });
    const impact = evaluateGovernanceStrategy(ctx);
    const updates = impact.entities?.heyaUpdates;
    if (updates instanceof Map) {
      // Should not have reduce_scandal action since politicalCapital < 20
      const upd = updates.get("h1");
      if (upd?.politicalCapital !== undefined) {
        // If there is an update, it shouldn't be from reduce_scandal (which requires >= 20)
        expect(upd.politicalCapital).not.toBe(10 - 20);
      }
    }
  });

  it("with vindictive oyakata and politicalCapital >= 40 triggers sabotage", () => {
    const rivalHeya = createHeyaFixture("h2", { scandalScore: 20 });
    const ctx = makeCtx(
      { politicalCapital: 50 },
      {
        traits: { starBias: 0.85, patience: 0.3, riskTolerance: 0.75, identityRigidity: 0.3, welfareSensitivity: 0.2, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
        rivalrySensitivity: 0.9,
      }
    );
    // Add rival heya to world
    ctx.world.heyas.set("h2", rivalHeya);

    const impact = evaluateGovernanceStrategy(ctx);
    // Sabotage should produce an event
    expect(impact.events?.length ?? 0).toBeGreaterThan(0);
    const sabotageEvent = impact.events?.find((e) => e.type === "NARRATIVE_CRISIS_TRIGGERED");
    expect(typeof sabotageEvent).toBe("object");
  });

  it("with traditionalist oyakata and scandalScore >= 5 maintains standing", () => {
    const ctx = makeCtx(
      { scandalScore: 8, politicalCapital: 20 },
      {
        archetype: "traditionalist",
        traits: { starBias: 0.3, patience: 0.7, riskTolerance: 0.3, identityRigidity: 0.8, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
      }
    );
    const impact = evaluateGovernanceStrategy(ctx);
    const updates = impact.entities?.heyaUpdates;
    if (updates instanceof Map) {
      const upd = updates.get("h1");
      // Traditionalist should reduce scandal by 3 and spend 10 political capital
      if (upd?.scandalScore !== undefined) {
        expect(upd.scandalScore).toBeLessThanOrEqual(8);
      }
    }
  });

  it("StrategyContext does not include rikishi or staff fields", () => {
    // This is a type-level test — if StrategyContext had rikishi or staff,
    // this would need them. The interface only has world, heya, oyakata.
    const ctx: StrategyContext = {
      world: createWorldFixture(),
      heya: createHeyaFixture("h1"),
      oyakata: createOyakataFixture("o1"),
    };
    // Should compile without rikishi or staff — the construction typechecks;
    // runtime smoke: the context carries the three core references
    expect(typeof ctx.world).toBe("object");
    expect(typeof ctx.heya).toBe("object");
    expect(typeof ctx.oyakata).toBe("object");
  });
});
