import { describe, it, expect } from "vitest";
import { spawnNarrativeAgent } from "@/engine/npc/agents/NarrativeAgent";
import type { Oyakata } from "@/engine/types/oyakata";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";

function makeOyakata(overrides: Partial<Oyakata> = {}): Oyakata {
  return {
    id: "oyakata-1",
    heyaId: "heya-1",
    name: "Test Oyakata",
    shikona: "TestShikona",
    age: 55,
    archetype: "traditional",
    traits: { starBias: 0.5, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    quirks: ["old_school_stickler"],
    yearsInCharge: 10,
    ...overrides,
  } as Oyakata;
}

describe("NarrativeAgent — phase checks", () => {
  it("active_basho triggers media_spotlight for publicity hawk", () => {
    const oyakata = makeOyakata({
      traits: { starBias: 0.5, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.3, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
      quirks: ["media_operator"],
    });
    const topRikishi = [createRikishiFixture("r1", { shikona: "Star" })];

    const result = spawnNarrativeAgent({
      oyakata,
      topRikishi,
      recentAchievements: [],
      currentBashoPhase: "active_basho",
    });

    expect(result.shouldTriggerEvent).toBe(true);
    expect(result.eventType).toBe("media_spotlight");
  });

  it("post_basho triggers championship_celebration for yusho", () => {
    const oyakata = makeOyakata({
      traits: { starBias: 0.7, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    });
    const topRikishi = [createRikishiFixture("r1", { shikona: "Champion" })];

    const result = spawnNarrativeAgent({
      oyakata,
      topRikishi,
      recentAchievements: ["yusho"],
      currentBashoPhase: "post_basho",
    });

    expect(result.shouldTriggerEvent).toBe(true);
    expect(result.eventType).toBe("championship_celebration");
  });

  it("interim phase → no media_spotlight or post_basho events", () => {
    const oyakata = makeOyakata({
      traits: { starBias: 0.5, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
      quirks: ["media_operator"],
    });
    const topRikishi = [createRikishiFixture("r1", { shikona: "Star" })];

    const result = spawnNarrativeAgent({
      oyakata,
      topRikishi,
      recentAchievements: [],
      currentBashoPhase: "interim",
    });

    // media_spotlight only fires during active_basho, not interim
    expect(result.eventType).not.toBe("media_spotlight");
  });

  it("pre_basho phase → no media_spotlight", () => {
    const oyakata = makeOyakata({
      traits: { starBias: 0.5, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.3, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
      quirks: ["media_operator"],
    });
    const topRikishi = [createRikishiFixture("r1", { shikona: "Star" })];

    const result = spawnNarrativeAgent({
      oyakata,
      topRikishi,
      recentAchievements: [],
      currentBashoPhase: "pre_basho",
    });

    expect(result.eventType).not.toBe("media_spotlight");
  });
});
