import { describe, expect, it } from "vitest";
import { publishBanzukeUpdate } from "@/engine/banzuke/BanzukePublisher";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import {
  createRikishiFixture,
  createWorldFixture,
  createBashoFixture,
  mockBashoResult,
} from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

function baseWorld(): WorldState {
  return createWorldFixture({ cyclePhase: "post_basho", history: [] });
}

function publishWith(
  world: WorldState,
  standings: Map<string, { wins: number; losses: number; absences?: number }>
) {
  const basho = createBashoFixture({ bashoName: "hatsu", standings });
  world.competition.basho = basho;
  world.history.ledger.push(
    mockBashoResult({ year: 2025, bashoNumber: 1, bashoName: "hatsu", yusho: "none" })
  );
  const impact = publishBanzukeUpdate(world);
  return resolveImpacts(world, [impact]);
}

describe("careerBashoCount — W AB2 lifetime counter", () => {
  it("increments by exactly one per publish for a banzuke rikishi", () => {
    const world = baseWorld();
    world.rikishi.set(
      "r1",
      createRikishiFixture("r1", { rank: "maegashira", division: "makuuchi", careerBashoCount: 3 })
    );
    const newWorld = publishWith(
      world,
      new Map([["r1", { wins: 8, losses: 7, absences: 0 }]])
    );
    expect(newWorld.rikishi.get("r1")?.careerBashoCount).toBe(4);
  });

  it("increments even for a fully-absent (kyujo) basho — tournaments count absence-inclusive", () => {
    const world = baseWorld();
    world.rikishi.set(
      "r1",
      createRikishiFixture("r1", { rank: "maegashira", division: "makuuchi", careerBashoCount: 5 })
    );
    const newWorld = publishWith(world, new Map([["r1", { wins: 0, losses: 0 }]]));
    expect(newWorld.rikishi.get("r1")?.careerBashoCount).toBe(6);
  });

  it("does not disturb consecutiveBashoFought semantics — absences still reset the iron-man streak", () => {
    const world = baseWorld();
    world.rikishi.set(
      "r1",
      createRikishiFixture("r1", {
        rank: "maegashira",
        division: "makuuchi",
        careerBashoCount: 5,
        consecutiveBashoFought: 5,
      })
    );
    const newWorld = publishWith(world, new Map([["r1", { wins: 0, losses: 0 }]]));
    expect(newWorld.rikishi.get("r1")?.consecutiveBashoFought).toBe(0);
    expect(newWorld.rikishi.get("r1")?.careerBashoCount).toBe(6);
  });

  it("treats a missing counter as zero before incrementing (legacy-generated rikishi)", () => {
    const world = baseWorld();
    world.rikishi.set(
      "r1",
      createRikishiFixture("r1", { rank: "maegashira", division: "makuuchi" })
    );
    const newWorld = publishWith(
      world,
      new Map([["r1", { wins: 8, losses: 7, absences: 0 }]])
    );
    expect(newWorld.rikishi.get("r1")?.careerBashoCount).toBe(1);
  });
});
