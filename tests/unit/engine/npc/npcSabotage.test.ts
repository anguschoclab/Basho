import { describe, it, expect, beforeEach } from "vitest";
import { WorldState } from "@/engine/types/world";
import { Heya } from "@/engine/types/heya";
import { Oyakata } from "@/engine/types/oyakata";
import { executeAgentDecisions } from "@/engine/npc/execution";
import type { AgentDecisions } from "@/engine/npc/npcTypes";
import { createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";

/**
 * L2 convergence migration: sabotage evaluation/execution moved from the
 * retired monthly governance stack into the weekly kernel path. These pins
 * now cover the execution mechanics (political-capital debit + leaked-memo
 * crisis event) through executeAgentDecisions — the single dispatcher.
 * Evaluation heuristics live in GovernanceAgent and are covered there.
 */
describe("NPC Sabotage Logic", () => {
  let mockWorld: WorldState;
  let mockHeya: Heya;
  let mockOyakata: Oyakata;
  let rivalHeya: Heya;

  function decisionsWithSabotage(targetId?: string): AgentDecisions {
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
        shouldSabotageRival: true,
        sabotageTargetId: targetId,
      },
      recruitment: { maxBid: 0, shouldBid: false, bidStrategy: "conservative" },
      rivalry: { escalateRivalry: false, deescalateRivalry: false, targetRivalForMatchmaking: [] },
      narrative: { shouldTriggerEvent: false, narrativeTone: "neutral" },
    };
  }

  beforeEach(() => {
    mockWorld = createWorldFixture({ playerHeyaId: "player_1", dayIndexGlobal: 0 });

    mockHeya = createHeyaFixture("heya_1", { name: "Saboteur Stable", politicalCapital: 50, scandalScore: 0 });

    mockOyakata = createOyakataFixture("oyakata_1", {
      name: "Evil Master",
      archetype: "tyrant",
      heyaId: mockHeya.id,
      traits: { starBias: 0.9, riskTolerance: 0.5, identityRigidity: 0.5, patience: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5, welfareSensitivity: 0.5 },
      rivalrySensitivity: 0.9,
    });

    rivalHeya = createHeyaFixture("heya_rival", {
      name: "Victim Stable",
      politicalCapital: 10,
      scandalScore: 20, // Targetable scandal
    });

    mockWorld.heyas.set(mockHeya.id, mockHeya);
    mockWorld.heyas.set(rivalHeya.id, rivalHeya);
    mockWorld.oyakata.set(mockOyakata.id, mockOyakata);
  });

  it("sabotage execution leaks a memo against the selected rival and debits political capital", () => {
    const impact = executeAgentDecisions(
      mockWorld,
      mockHeya.id,
      decisionsWithSabotage(rivalHeya.id),
      mockOyakata
    );

    // The leaked-memo crisis event targets the victim stable.
    const sabotageEvent = (impact.events || []).find(
      (e) => e.type === "NARRATIVE_CRISIS_TRIGGERED" && e.data.heyaId === rivalHeya.id
    );
    expect(sabotageEvent?.data.title).toContain("Leaked");

    // The saboteur's political capital is debited by the exact monthly-stack cost.
    const heyaPatch = impact.entities?.heyaUpdates?.get(mockHeya.id);
    expect(heyaPatch?.politicalCapital).toBe(50 - 30);
  });

  it("does NOT execute sabotage when political capital is too low", () => {
    const poorHeya = { ...mockHeya, politicalCapital: 10 };
    mockWorld.heyas.set(mockHeya.id, poorHeya);

    const impact = executeAgentDecisions(
      mockWorld,
      mockHeya.id,
      decisionsWithSabotage(rivalHeya.id),
      mockOyakata
    );

    const sabotageEvent = (impact.events || []).find(
      (e) => e.type === "NARRATIVE_CRISIS_TRIGGERED"
    );
    expect(sabotageEvent).toBeUndefined();
  });

  it("does NOT execute sabotage without a valid rival target", () => {
    const impact = executeAgentDecisions(
      mockWorld,
      mockHeya.id,
      decisionsWithSabotage(undefined),
      mockOyakata
    );

    const sabotageEvent = (impact.events || []).find(
      (e) => e.type === "NARRATIVE_CRISIS_TRIGGERED"
    );
    expect(sabotageEvent).toBeUndefined();
  });
});
