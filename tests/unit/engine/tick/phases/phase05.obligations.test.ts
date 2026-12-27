/**
 * phase05.obligations.test.ts — L3 lifecycle coverage for the C12 obligation
 * machinery wired into the monthly boundary (plan-d4440296c7a233a4 §3 C12.2-3).
 *
 * The red-test gate pinned the pure modeling; this file pins the LIFECYCLE:
 * amortization timing, fatigue decay, and the favor-call resolution.
 */
import { describe, it, expect } from "vitest";
import { phase05_monthly_boundary } from "@/engine/tick/phases/phase05_monthly_boundary";
import { createWorldFixture, createHeyaFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { applyImpact } from "@/engine/core/ImpactResolver";
import { modelFactionObligation } from "@/engine/npc/cognition/rescueObligations";

function worldWithObligatedHeya(overrides: {
  monthsRemaining?: number;
  favorOwed?: boolean;
  capitalDebt?: number;
  fatigue?: number;
  governanceDeference?: number;
  capital?: number;
}) {
  const obligation = modelFactionObligation(100);
  const oya = createOyakataFixture("oya-x", {
    traits: {
      starBias: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, patience: 0.5,
      welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5,
      facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5,
      loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5,
      governanceDeference: overrides.governanceDeference ?? 0.8,
    },
  });
  const heya = createHeyaFixture("heya-x", {
    oyakataId: "oya-x",
    funds: 20_000_000,
    politicalCapital: overrides.capital ?? 30,
    factionObligation: {
      ...obligation,
      monthsRemaining: overrides.monthsRemaining ?? obligation.monthsRemaining,
      favorOwed: overrides.favorOwed ?? true,
      capitalDebt: overrides.capitalDebt ?? obligation.capitalDebt,
    },
    sponsorDriveFatigueMonthsRemaining: overrides.fatigue ?? 0,
  });
  const world = createWorldFixture({ week: 120 });
  world.heyas.set(heya.id, heya);
  world.oyakata.set(oya.id, oya);
  return {
    ...world,
    transientContext: {
      ...world.transientContext,
      boundaries: { monthBoundary: true, yearBoundary: false },
      pendingMonthBoundary: true,
    },
  };
}

describe("C12 obligation lifecycle in the monthly boundary", () => {
  it("faction capital debt amortizes −3/month and monthsRemaining decrements", () => {
    const world = worldWithObligatedHeya({ monthsRemaining: 5, capital: 30 });
    const resolved = applyImpact(world, phase05_monthly_boundary(world));
    const heya = resolved.heyas.get("heya-x")!;
    expect(heya.politicalCapital).toBe(27); // 30 − 3
    expect(heya.factionObligation?.monthsRemaining).toBe(4);
  });

  it("donor fatigue decays one month per boundary", () => {
    const world = worldWithObligatedHeya({ fatigue: 6, monthsRemaining: 0, capitalDebt: 0, favorOwed: false });
    const resolved = applyImpact(world, phase05_monthly_boundary(world));
    const heya = resolved.heyas.get("heya-x")!;
    expect(heya.sponsorDriveFatigueMonthsRemaining).toBe(5);
  });

  it("the ichimon calls its favor once amortization completes — compliant oyakata pays capital", () => {
    const world = worldWithObligatedHeya({ monthsRemaining: 0, capitalDebt: 0, favorOwed: true, capital: 20, governanceDeference: 0.8 });
    const impact = phase05_monthly_boundary(world);
    const resolved = applyImpact(world, impact);
    const heya = resolved.heyas.get("heya-x")!;
    expect(heya.factionObligation?.favorOwed).toBe(false);
    expect(heya.politicalCapital).toBe(17); // 20 − 3 favor cost
    const events = (impact.events ?? []).filter((e) => e.data?.incident === "faction_favor_called");
    expect(events.length).toBe(1);
  });

  it("a defiant oyakata refuses — scandal and reputation costs instead", () => {
    const world = worldWithObligatedHeya({ monthsRemaining: 0, capitalDebt: 0, favorOwed: true, governanceDeference: 0.2 });
    const impact = phase05_monthly_boundary(world);
    const resolved = applyImpact(world, impact);
    const heya = resolved.heyas.get("heya-x")!;
    expect(heya.factionObligation?.favorOwed).toBe(false);
    expect(heya.scandalScore).toBe(10);
    expect(heya.reputation).toBeLessThan(50);
    const events = (impact.events ?? []).filter((e) => e.data?.incident === "faction_favor_refused");
    expect(events.length).toBe(1);
  });
});
