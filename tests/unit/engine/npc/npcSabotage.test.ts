import { describe, it, expect, beforeEach } from "vitest";
import { WorldState } from "@/engine/types/world";
import { Heya } from "@/engine/types/heya";
import { Oyakata } from "@/engine/types/oyakata";
import { evaluateGovernanceStrategy } from "@/engine/npc/strategy/NPCGovernanceCalculator";
import { createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";

describe("NPC Sabotage Logic", () => {
  let mockWorld: WorldState;
  let mockHeya: Heya;
  let mockOyakata: Oyakata;
  let rivalHeya: Heya;

  beforeEach(() => {
    mockWorld = createWorldFixture({ playerHeyaId: "player_1", dayIndexGlobal: 0 });

    mockHeya = createHeyaFixture("heya_1", { name: "Saboteur Stable", politicalCapital: 50, scandalScore: 0 });

    mockOyakata = createOyakataFixture("oyakata_1", {
      name: "Evil Master",
      archetype: "tyrant",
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
  });

  it("should trigger sabotage if oyakata is vindictive and rival has high scandal", () => {
    const impact = evaluateGovernanceStrategy({
      world: mockWorld,
      heya: mockHeya,
      oyakata: mockOyakata,
    });

    // Check if a NARRATIVE_CRISIS_TRIGGERED event exists for the rival
    const sabotageEvent = (impact.events || []).find(
      (e) => e.type === "NARRATIVE_CRISIS_TRIGGERED" && e.data.heyaId === rivalHeya.id
    );

    expect(sabotageEvent?.data.title).toContain("Leaked");
  });

  it("should NOT trigger sabotage if political capital is too low", () => {
    mockHeya.politicalCapital = 10;
    const impact = evaluateGovernanceStrategy({
      world: mockWorld,
      heya: mockHeya,
      oyakata: mockOyakata,
    });

    const sabotageEvent = (impact.events || []).find(
      (e) => e.type === "NARRATIVE_CRISIS_TRIGGERED"
    );
    expect(sabotageEvent).toBeUndefined();
  });
});
