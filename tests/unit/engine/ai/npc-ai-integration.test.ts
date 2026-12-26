import { describe, it, expect } from "vitest";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { buildAIContext } from "@/engine/npc/contextBuilder";
import { createPlan } from "@/engine/npc/StrategicPlanner";
import { makeNPCWeeklyDecision } from "@/engine/npc/weekly";

describe("NPC AI integration", () => {
  it("runs a full weekly decision pipeline for each archetype without crashing", () => {
    // "scientist" carries the analytical bent the invented "modernist" label
    // intended; "nurturer" the relational bent of the invented "diplomat".
    const archetypes = ["traditionalist", "scientist", "strategist", "tyrant", "nurturer"] as const;
    for (const archetype of archetypes) {
      const world = createWorldFixture();
      const heya = createHeyaFixture("h1", {
        oyakataId: "o1",
        runwayBand: "comfortable",
        rikishiIds: ["r1"],
      });
      world.heyas.set("h1", heya);
      world.rikishi.set(
        "r1",
        createRikishiFixture("r1", { heyaId: "h1", rank: "maegashira", division: "makuuchi" })
      );
      world.activeRikishiIds.add("r1");
      world.oyakata.set(
        "o1",
        createOyakataFixture("o1", {
          name: "Oya",
          archetype,
          traits: { starBias: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, patience: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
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
