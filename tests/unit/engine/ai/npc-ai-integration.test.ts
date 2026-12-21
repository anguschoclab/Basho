import { describe, it, expect } from "vitest";
import { mockOyakata } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { buildAIContext } from "@/engine/npc/contextBuilder";
import { createPlan } from "@/engine/npc/StrategicPlanner";
import { makeNPCWeeklyDecision } from "@/engine/npc/weekly";

describe("NPC AI integration", () => {
  it("runs a full weekly decision pipeline for each archetype without crashing", () => {
    // "scientist" carries the analytical bent the invented "modernist" label
    // intended; "nurturer" the relational bent of the invented "diplomat".
    const archetypes = ["traditionalist", "scientist", "strategist", "tyrant", "nurturer"] as const;
    for (const archetype of archetypes) {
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
      world.oyakata.set(
        "o1",
        mockOyakata("o1", {
          name: "Oya",
          archetype,
          traits: { ambition: 50, risk: 50, tradition: 50, patience: 50, compassion: 50 },
        })
      );

      const ctx = buildAIContext(world, "h1", world.oyakata.get("o1"));
      const plan = createPlan(ctx);
      const decision = makeNPCWeeklyDecision(world, "h1", plan ?? undefined);

      expect(["conservative", "balanced", "intensive", "punishing"]).toContain(
        decision.trainingIntensity
      );
      expect(["none", "passive", "active", "aggressive"]).toContain(decision.scoutingPriority);
    }
  });
});
