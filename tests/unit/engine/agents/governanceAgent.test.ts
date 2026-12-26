import { createWorldFixture } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect } from "vitest";
import {
  spawnGovernanceAgent,
  type GovernanceAgentContext,
} from "@/engine/npc/agents/GovernanceAgent";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Heya } from "@/engine/types/heya";

function makeOyakata(overrides: Partial<Oyakata> = {}): Oyakata {
  return {
    id: "o1",
    name: "Oya",
    archetype: "strategist",
    traits: { starBias: 0.5, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    ...overrides,
  } as Oyakata;
}

function makeCtx(overrides: Partial<GovernanceAgentContext> = {}): GovernanceAgentContext {
  return {
    heya: { id: "h1", name: "Heya", funds: 10_000_000 } as Heya,
    oyakata: makeOyakata(),
    world: createWorldFixture({}),
    scandalScore: 0,
    politicalCapital: 0,
    governanceStatus: "good",
    ...overrides,
  };
}

describe("spawnGovernanceAgent", () => {
  it("ignores low scandal scores", () => {
    const result = spawnGovernanceAgent(makeCtx());
    expect(result.shouldReduceScandal).toBe(false);
    expect(result.shouldUsePoliticalFavor).toBe(false);
    expect(result.shouldSabotageRival).toBe(false);
  });

  it("triggers scandal reduction at high scandal", () => {
    const result = spawnGovernanceAgent(makeCtx({ scandalScore: 35 }));
    expect(result.shouldReduceScandal).toBe(true);
  });

  it("uses political favor when ambitious and has capital", () => {
    const result = spawnGovernanceAgent(
      makeCtx({
        oyakata: makeOyakata({
          traits: { starBias: 0.8, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.3, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
        }),
        politicalCapital: 50,
      })
    );
    expect(result.shouldUsePoliticalFavor).toBe(true);
  });

  it("selects governance pardon when sanctioned", () => {
    const result = spawnGovernanceAgent(
      makeCtx({
        oyakata: makeOyakata({
          traits: { starBias: 0.8, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.3, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
        }),
        politicalCapital: 50,
        governanceStatus: "sanctioned",
      })
    );
    expect(result.shouldUsePoliticalFavor).toBe(true);
    expect(result.favorType).toBe("governance_pardon");
  });
});
