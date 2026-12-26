/**
 * WS5 — Proactive crisis rescue (canon §14.8).
 *
 * Desperate NPCs no longer wait passively for the basho-end governance
 * review. The FinanceAgent elects a deterministic rescue menu from persona,
 * and execution applies it through canonical paths (loans / faction appeal /
 * sponsor drive).
 */

import { describe, it, expect } from "vitest";
import { spawnFinanceAgent } from "@/engine/npc/agents/FinanceAgent";
import { applyCrisisRescue } from "@/engine/npc/execution";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import type { Oyakata } from "@/engine/types/oyakata";
import type { WorldState } from "@/engine/types/world";

const TRAITS = { riskTolerance: 0.5, patience: 0.5, starBias: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 };

function oya(traits: Partial<typeof TRAITS>): Oyakata {
  return createOyakataFixture("o1", {
    heyaId: "h1",
    archetype: "traditionalist",
    traits: { ...TRAITS, ...traits },
    age: 55,
    yearsInCharge: 8,
    shikona: "Oya",
    name: "Oya",
  });
}

function ctx(traits: Partial<typeof TRAITS>, runwayBand = "desperate") {
  const world = createWorldFixture();
  return {
    oyakata: oya(traits),
    world,
    runwayBand,
    funds: -8_000_000,
    monthlyBurn: 1_000_000,
  };
}

describe("FinanceAgent rescue seeking", () => {
  it("desperate runway triggers shouldSeekRescue with a persona-chosen menu", () => {
    const res = spawnFinanceAgent(ctx({ starBias: 0.8 }));
    expect(res.shouldSeekRescue).toBe(true);
    expect(res.rescueMenu).toBe("sponsor_drive");
  });

  it("traditionalist favors the faction appeal path", () => {
    const res = spawnFinanceAgent(ctx({ identityRigidity: 0.85, starBias: 0.2 }));
    expect(res.rescueMenu).toBe("faction_appeal");
  });

  it("default rescue is the bailout loan", () => {
    const res = spawnFinanceAgent(ctx({ starBias: 0.2, identityRigidity: 0.2, riskTolerance: 0.2 }));
    expect(res.rescueMenu).toBe("bailout_loan");
  });

  it("comfortable runway never seeks rescue", () => {
    const res = spawnFinanceAgent(ctx({}, "comfortable"));
    expect(res.shouldSeekRescue).toBe(false);
  });
});

describe("applyCrisisRescue", () => {
  function rescueWorld(): WorldState {
    const world = createWorldFixture({ week: 10, year: 5 });
    const h = createHeyaFixture("h1", { oyakataId: "o1" });
    h.funds = -8_000_000;
    world.heyas.set("h1", h);
    world.oyakata.set("o1", oya({}));
    return world;
  }

  it("bailout_loan applies a real loan via issueBailoutLoanIfNeeded", () => {
    const world = rescueWorld();
    const builder = createImpactBuilder("t");
    applyCrisisRescue(world, builder, world.heyas.get("h1")!, "bailout_loan");
    const next = resolveImpacts(world, [builder.build()]);
    expect((next.heyas.get("h1")!.activeLoans ?? []).length).toBe(1);
    expect(next.heyas.get("h1")!.funds).toBeGreaterThan(-8_000_000);
  });

  it("faction_appeal logs a canonical event without a loan", () => {
    const world = rescueWorld();
    const builder = createImpactBuilder("t");
    applyCrisisRescue(world, builder, world.heyas.get("h1")!, "faction_appeal");
    const impact = builder.build();
    const next = resolveImpacts(world, [impact]);
    expect((next.heyas.get("h1")!.activeLoans ?? []).length).toBe(0);
    expect(impact.events?.length ?? 0).toBeGreaterThan(0);
  });
});
