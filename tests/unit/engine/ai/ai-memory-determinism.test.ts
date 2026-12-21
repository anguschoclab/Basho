import { describe, it, expect } from "vitest";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";
import { buildAIContext } from "@/engine/npc/contextBuilder";
import { createPlan } from "@/engine/npc/StrategicPlanner";
import { chooseTactic } from "@/engine/bout/BoutAI";
import { SeededRNG } from "@/engine/core/rng";
import { mockOyakata } from "@tests/unit/engine/utils";

describe("AI memory and decision determinism", () => {
  it("StrategicPlanner.createPlan returns the same plan for identical contexts", () => {
    const world = makeMockWorld();
    const heya = makeMockHeya("h1", { runwayBand: "critical", oyakataId: "o1" });
    world.heyas.set("h1", heya);
    world.oyakata.set("o1", mockOyakata("o1", {
      name: "Oya",
      archetype: "traditionalist",
      traits: { ambition: 50, risk: 50, tradition: 50, patience: 50, compassion: 50 },
    }));
    const ctx = buildAIContext(world, "h1", world.oyakata.get("o1"));
    const a = createPlan(ctx);
    const b = createPlan(ctx);
    expect(a).toEqual(b);
  });

  it("BoutAI.chooseTactic is deterministic for identical inputs", () => {
    const cpu = mockRikishi("cpu", { style: "yotsu", stats: { technique: 70, speed: 60 } });
    const opponent = mockRikishi("opp", {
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
