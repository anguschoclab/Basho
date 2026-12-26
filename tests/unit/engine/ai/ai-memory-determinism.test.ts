import { describe, it, expect } from "vitest";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { buildAIContext } from "@/engine/npc/contextBuilder";
import { createPlan } from "@/engine/npc/StrategicPlanner";
import { chooseTactic } from "@/engine/bout/BoutAI";
import { SeededRNG } from "@/engine/core/rng";

describe("AI memory and decision determinism", () => {
  it("StrategicPlanner.createPlan returns the same plan for identical contexts", () => {
    const world = createWorldFixture();
    const heya = createHeyaFixture("h1", { runwayBand: "critical", oyakataId: "o1" });
    world.heyas.set("h1", heya);
    world.oyakata.set("o1", createOyakataFixture("o1", {
      name: "Oya",
      archetype: "traditionalist",
      traits: { starBias: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, patience: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    }));
    const ctx = buildAIContext(world, "h1", world.oyakata.get("o1"));
    const a = createPlan(ctx);
    const b = createPlan(ctx);
    expect(a).toEqual(b);
  });

  it("BoutAI.chooseTactic is deterministic for identical inputs", () => {
    const cpu = createRikishiFixture("cpu", { style: "yotsu", stats: { technique: 70, speed: 60 } });
    const opponent = createRikishiFixture("opp", {
      style: "oshi",
      stats: { technique: 50, speed: 50 },
    });
    const rng = new SeededRNG("seed");
    const a = chooseTactic(cpu, opponent, {
      rng,
      bashoDay: 8,
      cpuRecord: { wins: 5, losses: 3 },
      rivalryHeat: 0,
    });
    const rng2 = new SeededRNG("seed");
    const b = chooseTactic(cpu, opponent, {
      rng: rng2,
      bashoDay: 8,
      cpuRecord: { wins: 5, losses: 3 },
      rivalryHeat: 0,
    });
    expect(a).toBe(b);
  });
});
