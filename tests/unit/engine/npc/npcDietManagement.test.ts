import { describe, it, expect } from "vitest";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { makeNPCWeeklyDecision } from "@/engine/npc/weekly";
import type { Heya } from "@/engine/types/heya";
import type { ManagerTraits } from "@/engine/types/oyakata";
import { NEUTRAL_MANAGER_TRAITS } from "@/engine/npc/personas/NPCPersonaService";

function worldWithHeya(
  welfareRisk: number,
  runwayBand: "secure" | "comfortable" | "tight" | "critical" | "desperate",
  activeDiet: "austerity" | "maintenance" | "heavy_bulk" | "premium" = "maintenance",
  traits: Partial<ManagerTraits> = {}
) {
  const world = createWorldFixture();
  const heya = createHeyaFixture("h1", {
    oyakataId: "o1",
    runwayBand,
    rikishiIds: ["r1"],
  });
  heya.welfareState = {
    welfareRisk,
    activeDiet,
    complianceState: "compliant",
    weeksInState: 0,
  };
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
      archetype: "strategist",
      traits: { ...NEUTRAL_MANAGER_TRAITS, ...traits },
    })
  );
  return world;
}

function dietInImpact(decision: ReturnType<typeof makeNPCWeeklyDecision>): string | undefined {
  const updates = decision.impact?.entities?.heyaUpdates as
    Map<string, { welfareState?: { activeDiet?: string } }> | undefined;
  return updates?.get("h1")?.welfareState?.activeDiet;
}

describe("NPC diet management (parity)", () => {
  it("escalates to premium when welfare risk enters the pre-consequence band with comfortable finances", () => {
    // High-discipline traits: post-W6 the proactive defense is personality-gated
    // (compassion 90 / risk 10 → welfareDiscipline ≈ 0.70, above the critical
    // threshold). The pre-W6 default fixture (discipline ≈ 0.19) would now
    // negligently under-defend — see the dedicated W6 pins below.
    const world = worldWithHeya(40, "comfortable", "maintenance", { starBias: 0.5, riskTolerance: 0.1, identityRigidity: 0.5, patience: 0.5, welfareSensitivity: 0.9 });
    const decision = makeNPCWeeklyDecision(world, "h1");
    expect(dietInImpact(decision)).toBe("premium");
  });

  it("drops to austerity when the runway is critical regardless of risk", () => {
    const world = worldWithHeya(10, "critical");
    const decision = makeNPCWeeklyDecision(world, "h1");
    expect(dietInImpact(decision)).toBe("austerity");
  });

  it("does not escalate to premium when cash-strained even at high risk", () => {
    const world = worldWithHeya(42, "desperate");
    const decision = makeNPCWeeklyDecision(world, "h1");
    expect(dietInImpact(decision)).toBe("austerity");
  });

  it("leaves a healthy maintenance heya unchanged", () => {
    const world = worldWithHeya(5, "comfortable");
    const decision = makeNPCWeeklyDecision(world, "h1");
    expect(dietInImpact(decision)).toBeUndefined();
  });

  it("returns premium to maintenance once risk has cleared below the hysteresis floor", () => {
    const world = worldWithHeya(10, "comfortable", "premium");
    const decision = makeNPCWeeklyDecision(world, "h1");
    expect(dietInImpact(decision)).toBe("maintenance");
  });

  it("returns austerity to maintenance once the runway recovers", () => {
    const world = worldWithHeya(10, "secure", "austerity");
    const decision = makeNPCWeeklyDecision(world, "h1");
    expect(dietInImpact(decision)).toBe("maintenance");
  });

  it("W6: negligent oyakata does NOT premium-defend — the personality-deserved negligence texture", () => {
    // compassion 10 / risk 90 → welfareDiscipline clamps to 0. Pre-W6 the
    // proactive premium defense was personality-free: every stable in the
    // league escalated diet at risk ≥35 with comfortable cash regardless of
    // how negligent the oyakata was — a second uniformizer keeping risk out
    // of the consequence band. Negligent oyakata must be able to under-defend
    // or welfare texture never expresses personality.
    const world = worldWithHeya(40, "comfortable", "maintenance", { starBias: 0.5, riskTolerance: 0.9, identityRigidity: 0.5, patience: 0.5, welfareSensitivity: 0.1 });
    const decision = makeNPCWeeklyDecision(world, "h1");
    expect(dietInImpact(decision)).toBeUndefined();
  });

  it("W6: negligence never gates the austerity reaction — empty coffers are existential, not personality", () => {
    const world = worldWithHeya(10, "critical", "maintenance", { starBias: 0.5, riskTolerance: 0.9, identityRigidity: 0.5, patience: 0.5, welfareSensitivity: 0.1 });
    const decision = makeNPCWeeklyDecision(world, "h1");
    expect(dietInImpact(decision)).toBe("austerity");
  });
});
