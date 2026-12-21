import { describe, it, expect } from "vitest";
import { mockOyakata } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { makeNPCWeeklyDecision } from "@/engine/npc/weekly";
import type { AIPlan } from "@/engine/npc/types";
import type { OyakataArchetype } from "@/engine/types/oyakata";

describe("makeNPCWeeklyDecision plan-aware", () => {
  function setupWorld(archetype: OyakataArchetype) {
    const world = makeMockWorld();
    const heya = makeMockHeya("h1", {
      oyakataId: "o1",
      runwayBand: "comfortable",
      rikishiIds: ["r1"],
    });
    world.heyas.set("h1", heya);
    world.rikishi.set(
      "r1",
      mockRikishi("r1", { heyaId: "h1", rank: "maegashira", division: "makuuchi" })
    );
    world.activeRikishiIds.add("r1");
    world.oyakata.set("o1", mockOyakata("o1", {
      name: "Oya",
      archetype,
      traits: { ambition: 50, risk: 50, tradition: 50, patience: 50, compassion: 50 },
    }));
    return world;
  }

  it("respects a max_intensity constraint from a strategic plan", () => {
    const world = setupWorld("traditionalist");
    const plan: AIPlan = {
      heyaId: "h1",
      archetype: "traditionalist",
      planId: "rebuild",
      goals: [],
      constraints: [{ domain: "training", type: "max_intensity", value: "balanced" }],
      estimatedWeeks: 4,
      startedWeek: 1,
      reasoning: [],
    };
    const decision = makeNPCWeeklyDecision(world, "h1", plan);
    expect(decision.trainingIntensity).not.toBe("punishing");
  });

  it("uses plan goals to raise scouting priority for recruitment blitz", () => {
    const world = setupWorld("strategist");
    const plan: AIPlan = {
      heyaId: "h1",
      archetype: "strategist",
      planId: "recruitment_blitz",
      goals: [{ domain: "recruitment", target: "sign_2_sekitori", priority: 9 }],
      constraints: [],
      estimatedWeeks: 4,
      startedWeek: 1,
      reasoning: [],
    };
    const decision = makeNPCWeeklyDecision(world, "h1", plan);
    expect(["active", "aggressive"]).toContain(decision.scoutingPriority);
  });
});
