/**
 * WS5 — Ichimon faction postures and coordination.
 *
 * `world.factionPostures` gives each ichimon a league-visible posture elected
 * deterministically by its leader heya (highest political capital). Member
 * heyas' strategic planning gets a bounded alignment bonus — it can tilt a
 * borderline choice but never rescues a zero-scored plan.
 */

import { describe, it, expect } from "vitest";
import { electFactionPostures } from "@/engine/npc/factions";
import { createPlan } from "@/engine/npc/StrategicPlanner";
import { buildLeaguePerception } from "@/engine/npc/LeaguePerception";
import { createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { AIContext } from "@/engine/npc/types";
import type { PerceptionSnapshot } from "@/engine/npc/perception";
import { assertDefined } from "@tests/helpers/assertions";

function factionWorld(): WorldState {
  const world = createWorldFixture({ week: 10, year: 5 });
  // Dewanoumi: leader h-lead (huge capital), member h-member.
  const lead = createHeyaFixture("h-lead", { ichimon: "Dewanoumi" });
  lead.politicalCapital = 90;
  const member = createHeyaFixture("h-member", { ichimon: "Dewanoumi" });
  member.politicalCapital = 30;
  const rival = createHeyaFixture("h-rival", { ichimon: "Nishonoseki" });
  rival.politicalCapital = 60;
  world.heyas.set("h-lead", lead);
  world.heyas.set("h-member", member);
  world.heyas.set("h-rival", rival);
  return world;
}

describe("electFactionPostures", () => {
  it("elects a deterministic posture per ichimon with a leader", () => {
    const world = factionWorld();
    const league = buildLeaguePerception(world);
    const a = electFactionPostures(world, league);
    const b = electFactionPostures(world, league);
    expect(a).toEqual(b);
    expect(["expansionist", "consolidating", "coordinated_pressure"]).toContain(
      assertDefined(a["Dewanoumi"]).posture
    );
  });

  it("a dominant leader adopts coordinated_pressure aimed at a non-member", () => {
    const world = factionWorld();
    const league = buildLeaguePerception(world);
    const postures = electFactionPostures(world, league);
    const dewa = postures["Dewanoumi"]!;
    expect(dewa.posture).toBe("coordinated_pressure");
    expect(dewa.targetHeyaId).toBe("h-rival");
  });

  it("a fragile leader consolidates instead", () => {
    const world = factionWorld();
    world.heyas.get("h-lead")!.runwayBand = "desperate";
    const league = buildLeaguePerception(world);
    const postures = electFactionPostures(world, league);
    expect(postures["Dewanoumi"]!.posture).toBe("consolidating");
  });
});

function planCtx(world: WorldState, heyaId: string): AIContext {
  const perception: PerceptionSnapshot = {
    heyaId,
    heyaName: "Member",
    generatedAtWeek: world.week,
    generatedAtYear: world.year,
    statureBand: "established",
    prestigeBand: "respected",
    runwayBand: "comfortable",
    koenkaiBand: "moderate",
    welfareRiskBand: "safe",
    complianceState: "compliant",
    governancePressureBand: "none",
    stableMediaHeatBand: "cold",
    rivalryPressureBand: "simmering",
    rosterStrengthBand: "competitive",
    rosterSize: 10,
    moraleBand: "content",
    rikishiPerceptions: [],
    alignmentScore: 50,
    styleBias: "neutral",
  };
  return {
    world,
    heyaId,
    oyakata: {
      id: "o-member",
      archetype: "strategist",
      traits: { starBias: 0.55, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
      mood: "content",
    },
    perception,
    leaguePerception: buildLeaguePerception(world),
  };
}

describe("faction plan alignment", () => {
  it("coordinated_pressure members lean into faction/rivalry plans", () => {
    const world = factionWorld();
    world.economy.factionPostures = {
      Dewanoumi: {
        posture: "coordinated_pressure",
        targetHeyaId: "h-rival",
        setWeek: 10,
      },
    };
    const plan = createPlan(planCtx(world, "h-member"));
    expect(["faction_ascension", "rivalry_suppression"]).toContain(plan?.planId);
  });

  it("the bonus is bounded — it cannot override plan constraints or rescue junk", () => {
    const world = factionWorld();
    world.economy.factionPostures = {
      Dewanoumi: {
        posture: "coordinated_pressure",
        targetHeyaId: "h-rival",
        setWeek: 10,
      },
    };
    const ctx = planCtx(world, "h-member");
    ctx.perception!.runwayBand = "desperate";
    const plan = createPlan(ctx);
    // Desperate runway still demands financial_consolidation.
    expect(plan?.planId).toBe("financial_consolidation");
  });
});
