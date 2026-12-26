import { describe, it, expect } from "vitest";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import { buildLeaguePerception } from "@/engine/npc/LeaguePerception";
import type { PerceptionSnapshot } from "@/engine/npc/perception";
import { createPlan, shouldReplan } from "@/engine/npc/StrategicPlanner";
import type { AIContext } from "@/engine/npc/types";
import { assertDefined } from "@tests/helpers/assertions";

function buildCtx(
  overrides: Partial<AIContext> = {},
  perceptionOverrides: Partial<PerceptionSnapshot> = {}
): AIContext {
  const world = overrides.world || createWorldFixture();
  const heyaId = overrides.heyaId || "h1";
  const heya = createHeyaFixture(heyaId);
  world.heyas.set(heyaId, heya);

  const basePerception: PerceptionSnapshot = {
    heyaId,
    heyaName: heya.name,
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
    rivalryPressureBand: "dormant",
    rosterStrengthBand: "competitive",
    rosterSize: 10,
    moraleBand: "content",
    rikishiPerceptions: [],
    alignmentScore: 50,
    styleBias: "neutral",
    ...perceptionOverrides,
  };

  const league = overrides.leaguePerception || buildLeaguePerception(world);

  return {
    world,
    heyaId,
    perception: basePerception,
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

describe("createPlan", () => {
  it("selects yokozuna_push for a dominant roster with an ambition oyakata", () => {
    const ctx = buildCtx({}, { rosterStrengthBand: "dominant", runwayBand: "comfortable" });
    ctx.oyakata!.traits.starBias = 0.8;
    ctx.oyakata!.traits.riskTolerance = 0.7;

    const plan = createPlan(ctx);
    expect(assertDefined(plan).planId).toBe("yokozuna_push");
    expect(assertDefined(plan).goals.some((g) => g.target === "win_yusho")).toBe(true);
    expect(assertDefined(plan).constraints.some((c) => c.type === "min_reserve")).toBe(true);
  });

  it("selects financial_consolidation when runway is desperate", () => {
    const ctx = buildCtx({}, { runwayBand: "desperate" });
    const plan = createPlan(ctx);
    expect(assertDefined(plan).planId).toBe("financial_consolidation");
    expect(assertDefined(plan).constraints.some((c) => c.type === "min_reserve" && c.value === 12)).toBe(true);
  });

  it("selects rebuilding for a weak roster", () => {
    const ctx = buildCtx({}, { rosterStrengthBand: "weak", rosterSize: 8 });
    ctx.oyakata!.archetype = "nurturer";
    ctx.oyakata!.traits.patience = 80;

    const plan = createPlan(ctx);
    expect(plan!.planId).toBe("rebuilding");
    expect(
      plan!.constraints.some((c) => c.type === "max_intensity" && c.value === "balanced")
    ).toBe(true);
  });

  it("selects status_quo when no strong signal exists", () => {
    const ctx = buildCtx(
      {},
      {
        rosterStrengthBand: "competitive",
        runwayBand: "comfortable",
        rivalryPressureBand: "dormant",
        rosterSize: 14,
      }
    );
    const plan = createPlan(ctx);
    expect(plan!.planId).toBe("status_quo");
  });

  it("selects rivalry_suppression when the heya is in a rivalry cluster", () => {
    const world = createWorldFixture();
    const heyaId = "h1";
    const heya = createHeyaFixture(heyaId);
    const r1 = createRikishiFixture("r1", { heyaId });
    const r2 = createRikishiFixture("r2", { heyaId });
    world.heyas.set(heyaId, heya);
    world.rikishi.set("r1", r1);
    world.rikishi.set("r2", r2);
    heya.rikishiIds = ["r1", "r2"];

    world.narrative.rivalriesState = {
      version: "1.0.0",
      pairs: {
        "r1|x": {
          key: "r1|x",
          aId: "r1",
          bId: "x",
          heat: 65,
          meetings: 5,
          lastMetWeek: 3,
          aWins: 3,
          bWins: 2,
          closeness: 60,
          spite: 40,
          tone: "bad_blood",
          triggers: {},
          sameHeya: false,
        },
      },
    };

    const ctx = buildCtx({ world, heyaId }, { rivalryPressureBand: "fierce" });
    ctx.oyakata!.archetype = "tyrant";
    ctx.oyakata!.traits.starBias = 0.8;

    const plan = createPlan(ctx);
    expect(plan!.planId).toBe("rivalry_suppression");
  });

  it("produces a deterministic plan for the same inputs", () => {
    const ctx1 = buildCtx({}, { rosterStrengthBand: "dominant" });
    ctx1.oyakata!.traits.starBias = 0.8;
    const ctx2 = buildCtx({}, { rosterStrengthBand: "dominant" });
    ctx2.oyakata!.traits.starBias = 0.8;

    const plan1 = createPlan(ctx1);
    const plan2 = createPlan(ctx2);
    expect(plan1).toEqual(plan2);
  });
});

describe("shouldReplan", () => {
  it("returns true when no active plan exists", () => {
    const ctx = buildCtx();
    expect(shouldReplan(ctx, undefined)).toBe(true);
  });

  it("returns true when the plan is older than 8 weeks", () => {
    const world = createWorldFixture({ week: 10 });
    const ctx = buildCtx({ world });
    expect(shouldReplan(ctx, { planId: "status_quo", startedWeek: 1 })).toBe(true);
  });

  it("returns true when finances become desperate under a non-financial plan", () => {
    const ctx = buildCtx({}, { runwayBand: "desperate" });
    expect(shouldReplan(ctx, { planId: "yokozuna_push", startedWeek: 2 })).toBe(true);
  });

  it("returns false for a recent plan with stable signals", () => {
    const world = createWorldFixture({ week: 5 });
    const ctx = buildCtx({ world }, { runwayBand: "comfortable" });
    expect(shouldReplan(ctx, { planId: "yokozuna_push", startedWeek: 2 })).toBe(false);
  });
});
