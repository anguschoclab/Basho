import { describe, it, expect } from "vitest";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, mockBashoResult } from "@tests/helpers/utils/factoryCore";
import { buildLeaguePerception } from "@/engine/npc/LeaguePerception";
import type { PerceptionSnapshot } from "@/engine/npc/perception";
import { createPlan } from "@/engine/npc/StrategicPlanner";
import { applyPlanConstraints } from "@/engine/npc/TacticalCoordinator";
import type { AIContext } from "@/engine/npc/types";
import type { AgentDecisions } from "@/engine/npc/npcTypes";
import type { CoordinationInput } from "@/engine/npc/TacticalCoordinator";
import { assertDefined } from "@tests/helpers/assertions";

/**
 * WS5 contract tests — new strategic plans (kadoban_survival, yusho_defense,
 * faction_ascension, talent_pipeline) must score in the right contexts and
 * their constraints must reach applyPlanConstraints.
 */

function basePerception(
  heyaId: string,
  over: Partial<PerceptionSnapshot> = {}
): PerceptionSnapshot {
  return {
    heyaId,
    heyaName: "Test Beya",
    generatedAtWeek: 1,
    generatedAtYear: 2026,
    statureBand: "established",
    prestigeBand: "respected",
    runwayBand: "comfortable",
    koenkaiBand: "moderate",
    welfareRiskBand: "safe",
    complianceState: "compliant",
    governancePressureBand: "none",
    stableMediaHeatBand: "cold",
    rivalryPressureBand: "dormant",
    rosterStrengthBand: "competitive",
    rosterSize: 10,
    moraleBand: "content",
    rikishiPerceptions: [],
    alignmentScore: 50,
    styleBias: "neutral",
    ...over,
  };
}

function buildCtx(overrides: Partial<AIContext> = {}, perceptionOverrides = {}): AIContext {
  const world = overrides.world || createWorldFixture();
  const heyaId = overrides.heyaId || "h1";
  if (!world.heyas.get(heyaId)) world.heyas.set(heyaId, createHeyaFixture(heyaId));
  const league = overrides.leaguePerception || buildLeaguePerception(world);
  return {
    world,
    heyaId,
    perception: basePerception(heyaId, perceptionOverrides),
    leaguePerception: league,
    oyakata: {
      id: "oy1",
      archetype: "traditionalist",
      traits: { starBias: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, patience: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
      mood: "content",
    },
    ...overrides,
  };
}

function emptyDecisions(): AgentDecisions {
  return {
    finance: {
      shouldBuyMyoseki: false,
      shouldInvestInFacilities: false,
      shouldBuildReserves: false,
      riskLevel: "moderate",
    },
    governance: {
      shouldReduceScandal: false,
      shouldUsePoliticalFavor: false,
      shouldSabotageRival: false,
    },
    recruitment: { maxBid: 0, shouldBid: false, bidStrategy: "conservative" },
    rivalry: { escalateRivalry: false, deescalateRivalry: false, targetRivalForMatchmaking: [] },
    narrative: { shouldTriggerEvent: false, narrativeTone: "neutral" },
    infrastructure: {
      shouldHireStaff: false,
      shouldBuildAcademy: false,
      shouldUpgradeAcademy: false,
    },
  };
}

function coordInput(agentDecisions: AgentDecisions): CoordinationInput {
  return {
    trainingProposal: {
      trainingIntensity: "balanced",
      trainingFocus: "neutral",
      recovery: "normal",
      reasoning: [],
    },
    scoutingProposal: { priority: "passive", reason: "" },
    personnelProposal: {
      protectIds: [],
      individualProtects: [],
      individualDevelops: [],
      individualPushes: [],
      withdrawalIds: [],
      reasoning: [],
    },
    financeResult: {
      shouldBuyMyoseki: false,
      shouldInvestInFacilities: false,
      shouldBuildReserves: false,
      reserveTarget: 0,
      shouldSeekRescue: false,
      riskLevel: "moderate",
      reasoning: [],
    },
    governanceResult: {
      shouldReduceScandal: false,
      shouldUsePoliticalFavor: false,
      shouldSabotageRival: false,
      reasoning: [],
    },
    recruitmentResult: {
      maxBid: 0,
      shouldBid: false,
      bidStrategy: "conservative",
      reasoning: [],
      confidence: 0,
    },
    rivalryResult: {
      escalateRivalry: false,
      escalateStrategy: "calculated",
      deescalateRivalry: false,
      targetRivalForMatchmaking: [],
      reasoning: [],
    },
    agentDecisions,
  };
}

describe("kadoban_survival plan", () => {
  it("is selected when a heya ozeki is kadoban", () => {
    const world = createWorldFixture();
    const ozeki = createRikishiFixture("oz-1", { heyaId: "h1", rank: "ozeki" });
    world.rikishi.set("oz-1", ozeki);
    const heya = createHeyaFixture("h1", { rikishiIds: ["oz-1"] });
    world.heyas.set("h1", heya);
    world.competition.ozekiKadoban = { "oz-1": { isKadoban: true, consecutiveMakeKoshi: 1 } };

    const ctx = buildCtx({ world, heyaId: "h1" });
    const plan = createPlan(ctx);
    expect(assertDefined(plan).planId).toBe("kadoban_survival");
  });

  it("protect_rikishi constraint carries the kadoban rikishi into proposals", () => {
    const world = createWorldFixture();
    const ozeki = createRikishiFixture("oz-1", { heyaId: "h1", rank: "ozeki" });
    world.rikishi.set("oz-1", ozeki);
    world.heyas.set("h1", createHeyaFixture("h1", { rikishiIds: ["oz-1"] }));
    world.competition.ozekiKadoban = { "oz-1": { isKadoban: true, consecutiveMakeKoshi: 1 } };

    const ctx = buildCtx({ world, heyaId: "h1" });
    const plan = createPlan(ctx)!;
    expect(plan.planId).toBe("kadoban_survival");

    const decisions = emptyDecisions();
    const input = coordInput(decisions);
    const reasoning: string[] = [];
    applyPlanConstraints(plan, input, 20, reasoning);
    expect(input.personnelProposal.individualProtects).toContain("oz-1");
  });
});

describe("yusho_defense plan", () => {
  it("is selected when the heya holds the reigning yusho", () => {
    const world = createWorldFixture();
    const champ = createRikishiFixture("champ-1", { heyaId: "h1", rank: "yokozuna" });
    world.rikishi.set("champ-1", champ);
    world.heyas.set("h1", createHeyaFixture("h1", { rikishiIds: ["champ-1"] }));
    world.history.ledger = [mockBashoResult({ yusho: "champ-1" })];

    const ctx = buildCtx({ world, heyaId: "h1" }, { rosterStrengthBand: "dominant" });
    ctx.oyakata!.traits.starBias = 0.6;
    const plan = createPlan(ctx);
    expect(plan!.planId).toBe("yusho_defense");
  });
});

describe("faction_ascension plan", () => {
  it("scores when the heya trails its ichimon leader with capital and ambition", () => {
    const world = createWorldFixture();
    const leader = createHeyaFixture("h-leader", { ichimon: "Dewanoumi", politicalCapital: 90 });
    const self = createHeyaFixture("h1", { ichimon: "Dewanoumi", politicalCapital: 55 });
    world.heyas.set("h-leader", leader);
    world.heyas.set("h1", self);

    const league = buildLeaguePerception(world);
    expect(league.ichimonLeaders?.["Dewanoumi"]?.heyaId).toBe("h-leader");

    const ctx = buildCtx({ world, heyaId: "h1", leaguePerception: league });
    ctx.oyakata!.traits.starBias = 0.85;
    const plan = createPlan(ctx);
    expect(plan!.planId).toBe("faction_ascension");
  });

  it("does not outscore when the heya already leads its ichimon", () => {
    const world = createWorldFixture();
    world.heyas.set("h1", createHeyaFixture("h1", { ichimon: "Dewanoumi", politicalCapital: 90 }));
    const league = buildLeaguePerception(world);
    const ctx = buildCtx({ world, heyaId: "h1", leaguePerception: league });
    ctx.oyakata!.traits.starBias = 0.85;
    const plan = createPlan(ctx);
    expect(plan!.planId).not.toBe("faction_ascension");
  });

  it("use_favors directive drives governance.shouldUsePoliticalFavor", () => {
    const world = createWorldFixture();
    world.heyas.set(
      "h-leader",
      createHeyaFixture("h-leader", { ichimon: "Dewanoumi", politicalCapital: 90 })
    );
    world.heyas.set("h1", createHeyaFixture("h1", { ichimon: "Dewanoumi", politicalCapital: 55 }));
    const league = buildLeaguePerception(world);
    const ctx = buildCtx({ world, heyaId: "h1", leaguePerception: league });
    ctx.oyakata!.traits.starBias = 0.85;
    const plan = createPlan(ctx)!;
    expect(plan.planId).toBe("faction_ascension");

    const decisions = emptyDecisions();
    const input = coordInput(decisions);
    const reasoning: string[] = [];
    applyPlanConstraints(plan, input, 20, reasoning);
    expect(input.agentDecisions.governance.shouldUsePoliticalFavor).toBe(true);
  });
});

describe("talent_pipeline plan", () => {
  it("is selected for a weak roster with a top recruit visible", () => {
    const world = createWorldFixture();
    const league = {
      ...buildLeaguePerception(world),
      topRecruitAvailable: true,
    };
    const ctx = buildCtx(
      { world, heyaId: "h1", leaguePerception: league },
      { rosterStrengthBand: "weak", rosterSize: 6 }
    );
    ctx.oyakata!.archetype = "nurturer";
    ctx.oyakata!.traits.patience = 80;
    const plan = createPlan(ctx);
    expect(plan!.planId).toBe("talent_pipeline");
  });

  it("invest_academy constraint reaches agentDecisions.infrastructure", () => {
    const world = createWorldFixture();
    const league = { ...buildLeaguePerception(world), topRecruitAvailable: true };
    const ctx = buildCtx(
      { world, heyaId: "h1", leaguePerception: league },
      { rosterStrengthBand: "weak", rosterSize: 6 }
    );
    ctx.oyakata!.archetype = "nurturer";
    ctx.oyakata!.traits.patience = 80;
    const plan = createPlan(ctx)!;
    expect(plan.planId).toBe("talent_pipeline");

    const decisions = emptyDecisions();
    const input = coordInput(decisions);
    const reasoning: string[] = [];
    applyPlanConstraints(plan, input, 20, reasoning);
    const infra = input.agentDecisions.infrastructure;
    expect(infra?.shouldBuildAcademy || infra?.shouldUpgradeAcademy).toBe(true);
  });
});
