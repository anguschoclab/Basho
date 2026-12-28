import { createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect } from "vitest";
import { spawnRivalryAgent } from "@/engine/npc/agents/RivalryAgent";
import type { Oyakata } from "@/engine/types/oyakata";
import type { RivalryPairState } from "@/constants/engine/rivalry";

function makeOyakata(overrides: Partial<Oyakata> = {}): Oyakata {
  return createOyakataFixture("o1", {
    name: "Oya",
    archetype: "strategist",
    ...overrides,
  });
}

function makePair(heat: number): RivalryPairState {
  return {
    key: "r1-r2",
    aId: "r1",
    bId: "r2",
    heat,
    meetings: 1,
    lastMetWeek: 1,
    aWins: 0,
    bWins: 1,
    closeness: 50,
    spite: 30,
    tone: "grudge",
    triggers: {},
    sameHeya: false,
  };
}

describe("spawnRivalryAgent", () => {
  it("does not escalate without active rivalries", () => {
    const result = spawnRivalryAgent({
      oyakata: makeOyakata({
        traits: { starBias: 0.8, riskTolerance: 0.8, identityRigidity: 0.2, welfareSensitivity: 0.2, patience: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
      }),
      scopedPairs: {},
      scopedHeyaPairs: {},
      heyaId: "h-self",
    });
    expect(result.escalateRivalry).toBe(false);
  });

  it("escalates medium-heat rivalries when ambitious", () => {
    const result = spawnRivalryAgent({
      oyakata: makeOyakata({
        traits: { starBias: 0.8, riskTolerance: 0.5, identityRigidity: 0.2, welfareSensitivity: 0.2, patience: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
      }),
      scopedPairs: { "r1-r2": makePair(50) },
      scopedHeyaPairs: {},
      heyaId: "h-self",
    });
    expect(result.escalateRivalry).toBe(true);
    expect(result.target).toEqual({ kind: "pair", pairKey: "r1-r2" });
  });

  it("de-escalates when compassionate and too many high-heat rivalries", () => {
    const activeRivalries: Record<string, RivalryPairState> = {
      a: makePair(75),
      b: makePair(80),
      c: makePair(90),
      d: makePair(95),
    };
    const result = spawnRivalryAgent({
      oyakata: makeOyakata({
        traits: { starBias: 0.3, riskTolerance: 0.2, identityRigidity: 0.5, welfareSensitivity: 0.8, patience: 0.8, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
      }),
      scopedPairs: activeRivalries,
      scopedHeyaPairs: {},
      heyaId: "h-self",
    });
    expect(result.deescalateRivalry).toBe(true);
  });

  it("anxiety overrides escalation", () => {
    const result = spawnRivalryAgent({
      oyakata: makeOyakata({
        traits: { starBias: 0.8, riskTolerance: 0.8, identityRigidity: 0.2, welfareSensitivity: 0.2, patience: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
      }),
      scopedPairs: { "r1-r2": makePair(50) },
      scopedHeyaPairs: {},
      heyaId: "h-self",
      currentMood: "anxious",
    });
    expect(result.escalateRivalry).toBe(false);
  });
});
