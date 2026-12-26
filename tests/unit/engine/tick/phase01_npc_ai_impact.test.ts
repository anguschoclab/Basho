import { describe, it, expect } from "vitest";
import { assertDefined } from "@tests/helpers/assertions";
import { createHeyaFixture, createWorldFixture, makeMediaState, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { phase01_week_npc_ai } from "@/engine/tick/phases/phase01_week_npc_ai";
import type { GovernanceRuling } from "@/engine/types/economy";
import type { MediaState } from "@/engine/types/media";

/**
 * Regression coverage for the dropped-impact defect: makeNPCWeeklyDecision
 * builds a StateImpact containing the agent-execution layer results
 * (npcBidPolicies write, executed domain events, cooldown stamps, exhibition /
 * kyujo handling). The phase must merge it — otherwise the entire execution
 * layer is computed and discarded every week.
 */
function setupWorld() {
  const world = createWorldFixture();
  const heya = createHeyaFixture("h1", {
    oyakataId: "o1",
    runwayBand: "comfortable",
    rikishiIds: [],
  });
  world.heyas.set("h1", heya);
  world.oyakata.set("o1", createOyakataFixture("o1", {
      heyaId: "h1",
      name: "Oya",
      // "hardliner" was never a valid archetype — "tyrant" carries the intent.
      archetype: "tyrant",
      traits: { starBias: 0.8, riskTolerance: 0.8, identityRigidity: 0.5, patience: 0.2, welfareSensitivity: 0.1, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    }));
  world.playerHeyaId = "player";
  return { world, heya };
}

describe("phase01_week_npc_ai — decision impact wiring", () => {
  it("merges the NPC decision impact so agent executions reach the world", () => {
    const { world } = setupWorld();
    const impact = phase01_week_npc_ai(world);
    const policies = impact.recruitmentUpdates?.npcBidPolicies as
      Record<string, { shouldBid: boolean }> | undefined;
    expect(policies?.h1?.shouldBid).toBe(true);
  });

  it("does not lose oyakata cooldown stamps when merging decision impact", () => {
    const { world } = setupWorld();
    const impact = phase01_week_npc_ai(world);
    // The phase still writes the consolidated oyakata entity once.
    const oyaUpdate = impact.entities?.oyakataUpdates?.get("o1") as
      { memory?: { lastExecutedAt?: Record<string, number> } } | undefined;
    // If any domain executed, lastExecutedAt must survive the final write.
    // Domain execution is deterministic for this seeded world, so the stamps
    // must be present — a missing object is the regression this test guards.
    const stamps = assertDefined(
      assertDefined(oyaUpdate, "consolidated oyakata update").memory?.lastExecutedAt,
      "executed-domain cooldown stamps"
    );
    expect(Object.keys(stamps).length).toBeGreaterThan(0);
    for (const w of Object.values(stamps)) {
      expect(typeof w).toBe("number");
    }
  });
});

/**
 * Regression coverage for the worldField snapshot-clobber defect: producers
 * compute read-modify-write snapshots (npcBidPolicies, governanceLog,
 * mediaState) off the phase base; a last-write-wins merge keeps only the
 * final producer's snapshot. The phase must compose them through a running
 * overlay so every heya's writes land.
 */
function makeRuling(id: string, heyaId: string): GovernanceRuling {
  return {
    id,
    date: "w1",
    heyaId,
    type: "warning",
    severity: "medium",
    reason: "test ruling",
    effects: {},
  };
}

describe("phase01_week_npc_ai — worldField snapshot composition", () => {
  it("keeps every NPC heya's bid policy, not just the last merged", () => {
    const { world } = setupWorld();
    const heya2 = createHeyaFixture("h2", {
      oyakataId: "o2",
      runwayBand: "comfortable",
      rikishiIds: [],
    });
    world.heyas.set("h2", heya2);
    world.oyakata.set("o2", createOyakataFixture("o2", {
      heyaId: "h2",
      name: "Oya2",
      // "hardliner" was never a valid archetype — "tyrant" carries the intent.
      archetype: "tyrant",
      traits: { starBias: 0.8, riskTolerance: 0.8, identityRigidity: 0.5, patience: 0.2, welfareSensitivity: 0.1, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    }));

    const impact = phase01_week_npc_ai(world);
    const policies = impact.recruitmentUpdates?.npcBidPolicies as
      Record<string, { shouldBid: boolean }> | undefined;
    expect(policies?.h1?.shouldBid).toBe(true);
    expect(policies?.h2?.shouldBid).toBe(true);
  });

  it("marks every unresolved ruling resolved, not just the last merged", () => {
    const { world } = setupWorld();
    world.economy.mediaState = makeMediaState();
    world.economy.governanceLog = [makeRuling("r1", "h1"), makeRuling("r2", "h1")];

    const impact = phase01_week_npc_ai(world);
    const log = (impact.economyUpdates?.governanceLog ?? []);
    const byId = new Map(log.map((r) => [r.id, r]));
    expect(byId.get("r1")?.actorChoice).toBe("deny");
    expect(byId.get("r2")?.actorChoice).toBe("deny");
    expect(byId.get("r1")?.actorId).toBe("h1");
    expect(byId.get("r2")?.actorId).toBe("h1");
  });
});
