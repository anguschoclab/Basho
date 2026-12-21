import { describe, it, expect } from "vitest";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";
import { makeNPCWeeklyDecision } from "@/engine/npc/weekly";
import type { Heya } from "@/engine/types/heya";
import { MockFactory } from "@tests/helpers/utils/MockFactory";

function worldWithHeya(
  welfareRisk: number,
  runwayBand: "secure" | "comfortable" | "tight" | "critical" | "desperate",
  activeDiet: "austerity" | "maintenance" | "heavy_bulk" | "premium" = "maintenance"
) {
  const world = makeMockWorld();
  const heya = makeMockHeya("h1", {
    oyakataId: "o1",
    runwayBand,
    rikishiIds: ["r1"],
  }) as Heya;
  heya.welfareState = {
    welfareRisk,
    activeDiet,
    complianceState: "compliant",
    weeksInState: 0,
  };
  world.heyas.set("h1", heya);
  world.rikishi.set(
    "r1",
    mockRikishi("r1", { heyaId: "h1", rank: "maegashira", division: "makuuchi" })
  );
  world.activeRikishiIds.add("r1");
  world.oyakata.set(
    "o1",
    MockFactory.createOyakata("o1", {
      name: "Oya",
      archetype: "strategist",
      traits: { ambition: 50, risk: 50, tradition: 50, patience: 50, compassion: 50 },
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
    const world = worldWithHeya(40, "comfortable");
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
});
