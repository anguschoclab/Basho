import { createWorldFixture } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect } from "vitest";
import type {
  AIPlan,
  AIGoal,
  AIConstraint,
  AIRecommendation,
  AIContext,
  OyakataMemory,
  OpponentTacticModel,
} from "@/engine/npc/types";

describe("AI types can be constructed", () => {
  it("AIPlan", () => {
    const plan: AIPlan = {
      heyaId: "h1",
      archetype: "traditionalist",
      planId: "test",
      goals: [],
      constraints: [],
      estimatedWeeks: 4,
      startedWeek: 1,
      reasoning: ["r"],
    };
    expect(plan.planId).toBe("test");
  });

  it("AIGoal and AIConstraint", () => {
    const goal: AIGoal = { domain: "finance", target: "save", priority: 5 };
    const constraint: AIConstraint = { domain: "finance", type: "min_reserve", value: 1000 };
    expect(goal.priority).toBe(5);
    expect(constraint.type).toBe("min_reserve");
  });

  it("AIRecommendation", () => {
    const rec: AIRecommendation = {
      id: "r1",
      category: "finance",
      priority: "high",
      title: "T",
      detail: "D",
      reasoning: ["r"],
    };
    expect(rec.priority).toBe("high");
  });

  it("OpponentTacticModel", () => {
    const model: OpponentTacticModel = {
      rikishiId: "r1",
      sampleSize: 5,
      familyCounts: { push: 1, belt: 1, trick: 1, speed: 2 },
      lastUpdated: 1,
    };
    expect(model.sampleSize).toBe(5);
  });

  it("OyakataMemory has required arrays", () => {
    const memory: OyakataMemory = {
      observations: [],
      coreDirectives: [],
      lastConsolidationTick: 0,
      planHistory: [],
      decisionHistory: [],
      opponentModels: {},
    };
    expect(memory.decisionHistory).toEqual([]);
  });

  it("AIContext accepts optional fields", () => {
    const ctx: AIContext = {
      world: createWorldFixture({}),
      heyaId: "h1",
      oyakata: {
        id: "o1",
        archetype: "traditionalist",
        traits: { starBias: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, patience: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
      },
    };
    expect(ctx.heyaId).toBe("h1");
  });
});
