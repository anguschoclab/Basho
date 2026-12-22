import { describe, it, expect } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld, createOyakataFixture as mockOyakata } from "@tests/helpers/utils/factoryCore";
import { assertDefined } from "@tests/helpers/assertions";
import { executeAgentDecisions } from "@/engine/npc/execution";
import { applyImpact } from "@/engine/core/ImpactResolver";
import type { AgentDecisions } from "@/engine/npc/npcTypes";
import type { WorldState } from "@/engine/types/world";

/**
 * WS5 contract tests — infrastructure agent decisions execute real staff and
 * academy changes via the canonical services.
 */

function makeDecisions(overrides: Partial<AgentDecisions> = {}): AgentDecisions {
  return {
    finance: {
      shouldBuyMyoseki: false,
      shouldInvestInFacilities: false,
      shouldBuildReserves: false,
      riskLevel: "moderate",
    },
    governance: {
      shouldReduceScandal: false,
      shouldUsePoliticalFavor: false,
      shouldSabotageRival: false,
    },
    recruitment: { maxBid: 0, shouldBid: false, bidStrategy: "conservative" },
    rivalry: { escalateRivalry: false, deescalateRivalry: false, targetRivalForMatchmaking: [] },
    narrative: { shouldTriggerEvent: false, narrativeTone: "neutral" },
    infrastructure: {
      shouldHireStaff: false,
      shouldBuildAcademy: false,
      shouldUpgradeAcademy: false,
    },
    ...overrides,
  };
}

function makeWorld(heyaOverrides: Parameters<typeof MockFactory.createHeya>[1] = {}): WorldState {
  const oyakata = mockOyakata("oya-a", { heyaId: "heya-a" });
  const heya = mockHeya("heya-a", {
    oyakataId: "oya-a",
    funds: 500_000_000,
    ...heyaOverrides,
  });
  return makeMockWorld({
    heyas: new Map([["heya-a", heya]]),
    oyakata: new Map([["oya-a", oyakata]]),
  });
}

describe("executeAgentDecisions — infrastructure", () => {
  it("shouldHireStaff hires a staff member for the heya", () => {
    const world = makeWorld({ staffIds: [] });
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      makeDecisions({
        infrastructure: {
          shouldHireStaff: true,
          staffRole: "technique_coach",
          shouldBuildAcademy: false,
          shouldUpgradeAcademy: false,
        },
      }),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    expect(resolved.heyas.get("heya-a")!.staffIds!.length).toBe(1);
  });

  it("shouldBuildAcademy creates a youth academy when none exists", () => {
    const world = makeWorld();
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      makeDecisions({
        infrastructure: {
          shouldHireStaff: false,
          shouldBuildAcademy: true,
          shouldUpgradeAcademy: false,
        },
      }),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    const academy = assertDefined(assertDefined(resolved.heyas.get("heya-a")).youthAcademy);
    expect(academy.level).toBe(1);
  });

  it("shouldUpgradeAcademy raises academy level when one exists", () => {
    const world = makeWorld({
      youthAcademy: {
        level: 1,
        prospects: [],
        totalGraduated: 0,
        budget: 10_000,
        staff: [],
        lastIntakeYear: 0,
      },
    });
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      makeDecisions({
        infrastructure: {
          shouldHireStaff: false,
          shouldBuildAcademy: false,
          shouldUpgradeAcademy: true,
        },
      }),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    const academy = assertDefined(assertDefined(resolved.heyas.get("heya-a")).youthAcademy);
    expect(academy.level).toBe(2);
  });

  it("academy build is skipped when funds are insufficient", () => {
    const world = makeWorld({ funds: 0 });
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      makeDecisions({
        infrastructure: {
          shouldHireStaff: false,
          shouldBuildAcademy: true,
          shouldUpgradeAcademy: false,
        },
      }),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    expect(resolved.heyas.get("heya-a")!.youthAcademy).toBeUndefined();
  });
});
