import { describe, it, expect } from "vitest";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture, createCandidate, createTalentPoolFixture } from "@tests/helpers/utils/factoryCore";
import { makeNPCWeeklyDecision } from "@/engine/npc/weekly";
import { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
import { perceivedTalentSeed } from "@/engine/recruitment/perceivedTalent";
import type { AIPlan } from "@/engine/npc/types";
import { assertDefined } from "@tests/helpers/assertions";

/**
 * Characterization coverage for the agent-context plumbing inside
 * makeNPCWeeklyDecision: the agents must receive real heya data
 * (governanceStatus, roster-derived burn, own-roster rikishi, strongest
 * candidate) and plan constraints must survive the post-pass adjustments.
 */
function setupWorld(heyaOverrides: Parameters<typeof createHeyaFixture>[1] = {}) {
  const world = createWorldFixture();
  const heya = createHeyaFixture("h1", {
    oyakataId: "o1",
    runwayBand: "comfortable",
    rikishiIds: [],
    ...heyaOverrides,
  });
  world.heyas.set("h1", heya);
  // "hardliner" was never a valid archetype — the high-risk/low-patience trait
  // block carries the intent; "tyrant" is the matching real archetype.
  world.oyakata.set("o1", createOyakataFixture("o1", {
    heyaId: "h1",
    name: "Oya",
    archetype: "tyrant",
    traits: { starBias: 0.8, riskTolerance: 0.8, identityRigidity: 0.5, patience: 0.2, welfareSensitivity: 0.1, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
  }));
  world.playerHeyaId = "player";
  return { world, heya };
}

describe("makeNPCWeeklyDecision — agent context integrity", () => {
  it("passes heya.governanceStatus (not welfare complianceState) to the governance agent", () => {
    const { world, heya } = setupWorld({
      governanceStatus: "probation",
      scandalScore: 40,
      welfareState: { complianceState: "compliant", activeDiet: "maintenance", weeksInState: 4, welfareRisk: 10 },
    });
    const decision = makeNPCWeeklyDecision(world, "h1");
    expect(heya.governanceStatus).toBe("probation");
    expect(decision.reasoning.some((r) => r.includes("Status: probation"))).toBe(true);
    expect(decision.reasoning.some((r) => r.includes("Status: compliant"))).toBe(false);
  });

  it("computes runway from the exact canonical burn (L1 unified financial truth)", () => {
    const { world, heya } = setupWorld({ funds: 15_000_000 });
    for (let i = 0; i < 10; i++) {
      world.rikishi.set(`r${i}`, createRikishiFixture(`r${i}`, { heyaId: "h1" }));
    }
    heya.rikishiIds = Array.from({ length: 10 }, (_, i) => `r${i}`);

    const decision = makeNPCWeeklyDecision(world, "h1");
    // Exact derivation: calculateHeyaWeeklyFinances.totalBurn × 4 — never the
    // roster-count approximation (C2 rule 1). The expectation recomputes the
    // canonical figure rather than pinning an arithmetic guess.
    const canonical = calculateHeyaWeeklyFinances(world.heyas.get("h1")!, world);
    const expectedMonths = 15_000_000 / (canonical.totalBurn * 4);
    const re = new RegExp(`Current runway: ${expectedMonths.toFixed(1)} months`);
    expect(decision.reasoning.some((r) => re.test(r))).toBe(true);
    expect(decision.reasoning.some((r) => /999/.test(r))).toBe(false);
  });

  it("evaluates the strongest available talent-pool candidate through the fog channel", () => {
    const { world } = setupWorld();
    world.recruitment.talentPool = {
      ...createTalentPoolFixture(),
      candidates: {
        weak: createCandidate("weak", { talentSeed: 30, availabilityState: "available" }),
        strong: createCandidate("strong", { talentSeed: 95, availabilityState: "available" }),
      },
    };
    const decision = makeNPCWeeklyDecision(world, "h1");
    // The stable acts on its scouted estimate — deterministic per
    // (world, heya, candidate) — never the true seed.
    const perceived = perceivedTalentSeed(
      world,
      "h1",
      assertDefined(world.recruitment.talentPool?.candidates.strong, "strong candidate")
    );
    expect(perceived).not.toBe(95); // fog applied — estimate ≠ truth
    expect(
      decision.reasoning.some((r) => r.includes(`Evaluating candidate with talent ${perceived}`))
    ).toBe(true);
  });

  it("re-applies the plan max_intensity cap after promotion/injury post-passes", () => {
    const { world, heya } = setupWorld();
    world.rikishi.set("oz", createRikishiFixture("oz", { heyaId: "h1", rank: "ozeki" }));
    heya.rikishiIds = ["oz"];
    const plan: AIPlan = {
      heyaId: "h1",
      archetype: "tyrant",
      planId: "discipline",
      goals: [],
      constraints: [{ domain: "training", type: "max_intensity", value: "conservative" }],
      estimatedWeeks: 8,
      startedWeek: 0,
      reasoning: [],
    };
    const decision = makeNPCWeeklyDecision(world, "h1", plan);
    // Ozeki post-pass raises conservative/balanced -> intensive; the plan cap
    // must still hold in the final decision.
    expect(decision.trainingIntensity).toBe("conservative");
  });
});
