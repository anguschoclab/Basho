import { describe, it, expect, beforeEach } from "vitest";
import { WorldState } from "@/engine/types/world";
import { Heya } from "@/engine/types/heya";
import { Oyakata } from "@/engine/types/oyakata";
import { evaluateGovernanceStrategy } from "@/engine/npc/strategy/NPCGovernanceCalculator";
import { mockOyakata as mockOyakataFactory } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";

describe("NPC Sabotage Logic", () => {
  let mockWorld: WorldState;
  let mockHeya: Heya;
  let mockOyakata: Oyakata;
  let rivalHeya: Heya;

  beforeEach(() => {
    mockWorld = makeMockWorld({ playerHeyaId: "player_1", dayIndexGlobal: 0 });

    mockHeya = makeMockHeya("heya_1", { name: "Saboteur Stable", politicalCapital: 50, scandalScore: 0 });

    mockOyakata = mockOyakataFactory("oyakata_1", {
      name: "Evil Master",
      archetype: "tyrant",
      traits: { ambition: 90, risk: 50, tradition: 50 },
      temperament: "Vindictive",
    });

    rivalHeya = makeMockHeya("heya_rival", {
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
