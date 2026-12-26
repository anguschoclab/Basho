import { describe, it, expect } from "vitest";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { makeNPCWeeklyDecision } from "@/engine/npc/weekly";

/**
 * Characterization coverage for the rosterSize-ratio branch inside
 * applyInjuryRiskReduction: when high-risk rikishi exceed
 * HIGH_RISK_RATIO_THRESHOLD of the roster, punishing intensity is downgraded.
 * Guards the dedup-removal change (rosterSize now reads array length directly).
 */
function setupWorld() {
  const world = createWorldFixture();
  const heya = createHeyaFixture("h1", {
    oyakataId: "o1",
    runwayBand: "comfortable",
    rikishiIds: [],
  });
  world.heyas.set("h1", heya);
  // "tyrant" carries the hard-driving semantics the original "hardliner"
  // label intended — the invented archetype was hidden by the cast.
  world.oyakata.set("o1", createOyakataFixture("o1", {
    name: "Oya",
    archetype: "tyrant",
    traits: { starBias: 0.8, riskTolerance: 0.8, identityRigidity: 0.5, patience: 0.2, welfareSensitivity: 0.1, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
  }));
  world.playerHeyaId = "player";
  return { world, heya };
}

describe("makeNPCWeeklyDecision — rosterSize injury-risk ratio", () => {
  it("downgrades punishing intensity when the high-risk share exceeds the threshold", () => {
    const { world, heya } = setupWorld();
    // All 3 roster members are high-risk -> ratio = 1.0 > threshold
    for (const id of ["r1", "r2", "r3"]) {
      world.rikishi.set(id, createRikishiFixture(id, { heyaId: "h1", condition: 15, fatigue: 70 }));
    }
    heya.rikishiIds = ["r1", "r2", "r3"];

    const decision = makeNPCWeeklyDecision(world, "h1");
    expect(decision.individualProtects.length).toBe(3);
    expect(decision.trainingIntensity).not.toBe("punishing");
  });

  it("does not downgrade when the high-risk share stays under the threshold", () => {
    const { world, heya } = setupWorld();
    world.rikishi.set("r1", createRikishiFixture("r1", { heyaId: "h1", condition: 15, fatigue: 70 }));
    for (const id of ["r2", "r3", "r4", "r5", "r6", "r7", "r8", "r9", "r10", "r11"]) {
      world.rikishi.set(id, createRikishiFixture(id, { heyaId: "h1", condition: 95, fatigue: 5 }));
    }
    heya.rikishiIds = ["r1", "r2", "r3", "r4", "r5", "r6", "r7", "r8", "r9", "r10", "r11"];

    const decision = makeNPCWeeklyDecision(world, "h1");
    expect(decision.individualProtects).toContain("r1");
  });
});
