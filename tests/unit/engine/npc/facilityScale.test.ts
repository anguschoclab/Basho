/**
 * facilityScale.test.ts — L1 red-test gate for the facility scale bug
 * (plan-d4440296c7a233a4 §4 L1 item: cap-5 → canonical 0–100).
 *
 * Binding contracts pinned here:
 *  1. The NPC weekly executor's facility upgrade fires for a heya whose
 *     weakest axis is level 30 — RED today because the executor's local
 *     FACILITY_MAX_LEVEL = 5 makes any axis ≥ 5 ineligible, contradicting
 *     the canonical MAX_FACILITY_LEVEL = 100 scale.
 *  2. Pricing parity: the exact funds deducted equal getUpgradeCostEstimate
 *     for identical inputs — the same canonical table the player path uses.
 */
import { describe, it, expect } from "vitest";
import { executeAgentDecisions } from "@/engine/npc/execution";
import { getUpgradeCostEstimate } from "@/engine/economy/facilities";
import {
  createWorldFixture,
  createHeyaFixture,
  createOyakataFixture,
} from "@tests/helpers/utils/factoryCore";
import type { AgentDecisions } from "@/engine/npc/npcTypes";

function facilityOnlyDecisions(): AgentDecisions {
  return {
    finance: {
      shouldBuyMyoseki: false,
      shouldInvestInFacilities: true,
      shouldBuildReserves: false,
      riskLevel: "moderate",
    },
    governance: {
      shouldReduceScandal: false,
      shouldUsePoliticalFavor: false,
      shouldSabotageRival: false,
    },
    recruitment: { maxBid: 0, shouldBid: false, bidStrategy: "conservative" },
    rivalry: {
      escalateRivalry: false,
      deescalateRivalry: false,
      targetRivalForMatchmaking: [],
    },
    narrative: { shouldTriggerEvent: false, narrativeTone: "neutral" },
  };
}

describe("NPC facility upgrade — canonical 0–100 scale", () => {
  function buildWorldWithLevel30Heya() {
    const heya = createHeyaFixture("h1", {
      funds: 500_000_000,
      runwayBand: "secure",
      facilities: { training: 30, recovery: 30, nutrition: 30 },
    } as Parameters<typeof createHeyaFixture>[1]);
    const world = createWorldFixture();
    world.heyas.set("h1", heya);
    return { world, heya };
  }

  it("executes an upgrade when the weakest axis is level 30", () => {
    const { world } = buildWorldWithLevel30Heya();
    const oyakata = createOyakataFixture("oya-1", { heyaId: "h1" });
    const impact = executeAgentDecisions(world, "h1", facilityOnlyDecisions(), oyakata);
    const heyaUpdate = impact.entities?.heyaUpdates?.get("h1") as
      | { facilities?: { training: number; recovery: number; nutrition: number } }
      | undefined;
    expect(
      heyaUpdate?.facilities,
      "no facility upgrade executed — cap-5 defect still present"
    ).toBeTruthy();
    const upgraded = heyaUpdate!.facilities!;
    const totalLevels = upgraded.training + upgraded.recovery + upgraded.nutrition;
    expect(totalLevels).toBe(91); // 30 + 30 + 30 + exactly one point
  });

  it("raises the weakest axis exactly one point", () => {
    const { world } = buildWorldWithLevel30Heya();
    const heya = world.heyas.get("h1")!;
    heya.facilities = { training: 30, recovery: 32, nutrition: 34 };
    const oyakata = createOyakataFixture("oya-1", { heyaId: "h1" });
    const impact = executeAgentDecisions(world, "h1", facilityOnlyDecisions(), oyakata);
    const heyaUpdate = impact.entities?.heyaUpdates?.get("h1") as
      | { facilities?: { training: number; recovery: number; nutrition: number } }
      | undefined;
    expect(heyaUpdate?.facilities?.training).toBe(31);
    expect(heyaUpdate?.facilities?.recovery).toBe(32);
    expect(heyaUpdate?.facilities?.nutrition).toBe(34);
  });

  it("charges exactly getUpgradeCostEstimate for identical inputs (player-path parity)", () => {
    const { world, heya } = buildWorldWithLevel30Heya();
    const preFunds = heya.funds;
    const expectedCost = getUpgradeCostEstimate(heya, "training", 1);
    expect(expectedCost).toBeGreaterThan(0);
    const oyakata = createOyakataFixture("oya-1", { heyaId: "h1" });
    const impact = executeAgentDecisions(world, "h1", facilityOnlyDecisions(), oyakata);
    const heyaUpdate = impact.entities?.heyaUpdates?.get("h1") as { funds?: number } | undefined;
    expect(heyaUpdate?.funds).toBe(preFunds - expectedCost);
  });

  it("does not execute beyond the canonical maximum level", () => {
    const heya = createHeyaFixture("h1", {
      funds: 500_000_000,
      runwayBand: "secure",
      facilities: { training: 100, recovery: 100, nutrition: 100 },
    } as Parameters<typeof createHeyaFixture>[1]);
    const world = createWorldFixture();
    world.heyas.set("h1", heya);
    const oyakata = createOyakataFixture("oya-1", { heyaId: "h1" });
    const impact = executeAgentDecisions(world, "h1", facilityOnlyDecisions(), oyakata);
    const heyaUpdate = impact.entities?.heyaUpdates?.get("h1") as
      | { facilities?: unknown }
      | undefined;
    expect(heyaUpdate?.facilities).toBeUndefined();
  });
});
