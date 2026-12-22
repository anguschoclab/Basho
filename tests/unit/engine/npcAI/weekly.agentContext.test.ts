import { describe, it, expect } from "vitest";
import { mockTalentPoolState } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya, createWorldFixture as makeMockWorld, createOyakataFixture as mockOyakata } from "@tests/helpers/utils/factoryCore";
import { makeNPCWeeklyDecision } from "@/engine/npc/weekly";
import { perceivedTalentSeed } from "@/engine/recruitment/perceivedTalent";
import type { AIPlan } from "@/engine/npc/types";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { assertDefined } from "@tests/helpers/assertions";

/**
 * Characterization coverage for the agent-context plumbing inside
 * makeNPCWeeklyDecision: the agents must receive real heya data
 * (governanceStatus, roster-derived burn, own-roster rikishi, strongest
 * candidate) and plan constraints must survive the post-pass adjustments.
 */
function setupWorld(heyaOverrides: Parameters<typeof makeMockHeya>[1] = {}) {
  const world = makeMockWorld();
  const heya = makeMockHeya("h1", {
    oyakataId: "o1",
    runwayBand: "comfortable",
    rikishiIds: [],
    ...heyaOverrides,
  });
  world.heyas.set("h1", heya);
  // "hardliner" was never a valid archetype — the high-risk/low-patience trait
  // block carries the intent; "tyrant" is the matching real archetype.
  world.oyakata.set("o1", mockOyakata("o1", {
    heyaId: "h1",
    name: "Oya",
    archetype: "tyrant",
    traits: { ambition: 80, risk: 80, tradition: 50, patience: 20, compassion: 10 },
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

  it("computes runway from a roster-derived monthly burn instead of a hardcoded 0", () => {
    const { world, heya } = setupWorld({ funds: 15_000_000 });
    for (let i = 0; i < 10; i++) {
      world.rikishi.set(`r${i}`, mockRikishi(`r${i}`, { heyaId: "h1" }));
    }
    heya.rikishiIds = Array.from({ length: 10 }, (_, i) => `r${i}`);

    const decision = makeNPCWeeklyDecision(world, "h1");
    // 10 rikishi * 150k burn = 1.5M/mo; 15M funds / 1.5M = 10.0 months.
    expect(decision.reasoning.some((r) => /Current runway: 10\.0 months/.test(r))).toBe(true);
    expect(decision.reasoning.some((r) => /999/.test(r))).toBe(false);
  });

  it("evaluates the strongest available talent-pool candidate through the fog channel", () => {
    const { world } = setupWorld();
    world.recruitment.talentPool = {
      ...mockTalentPoolState(),
      candidates: {
        weak: MockFactory.createCandidate("weak", { talentSeed: 30, availabilityState: "available" }),
        strong: MockFactory.createCandidate("strong", { talentSeed: 95, availabilityState: "available" }),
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
    world.rikishi.set("oz", mockRikishi("oz", { heyaId: "h1", rank: "ozeki" }));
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
