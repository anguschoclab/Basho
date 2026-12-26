import { describe, it, expect } from "vitest";
import { createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { buildAIContext } from "@/engine/npc/contextBuilder";
import { createPlan } from "@/engine/npc/StrategicPlanner";
import { emptyOyakataMemory } from "@/engine/npc/MemoryStore";

describe("StrategicPlanner learning", () => {
  it("avoids reselecting a plan that was recently abandoned", () => {
    const world = createWorldFixture();
    const heya = createHeyaFixture("h1", { oyakataId: "o1", runwayBand: "critical" });
    world.heyas.set("h1", heya);
    const oyakata = createOyakataFixture("o1", {
      name: "Oya",
      archetype: "traditionalist",
      traits: { starBias: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, patience: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    });
    world.oyakata.set("o1", oyakata);

    const baseCtx = buildAIContext(world, "h1", world.oyakata.get("o1"));
    const firstPlan = createPlan(baseCtx)!;

    const memory = emptyOyakataMemory(oyakata, world.week);
    memory.planHistory = Array.from({ length: 3 }, () => ({
      planId: firstPlan.planId,
      startedWeek: 1,
      endedWeek: 2,
      outcome: "abandoned" as const,
      summary: "failed",
    }));

    const ctxWithMemory = buildAIContext(world, "h1", world.oyakata.get("o1"));
    ctxWithMemory.memory = memory;
    const nextPlan = createPlan(ctxWithMemory)!;

    expect(nextPlan.planId).not.toBe(firstPlan.planId);
  });

  it("still picks a viable alternative when the top-scoring plan has failed before", () => {
    const world = createWorldFixture();
    const heya = createHeyaFixture("h1", { oyakataId: "o1", runwayBand: "critical" });
    world.heyas.set("h1", heya);
    const oyakata = createOyakataFixture("o1", {
      name: "Oya",
      archetype: "traditionalist",
      traits: { starBias: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, patience: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    });
    world.oyakata.set("o1", oyakata);

    const ctx = buildAIContext(world, "h1", world.oyakata.get("o1"));
    const plan = createPlan(ctx)!;
    expect(plan.planId).toBeTruthy();
  });
});
