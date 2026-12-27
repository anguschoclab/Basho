import { describe, it, expect } from "vitest";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { executeAgentDecisions } from "@/engine/npc/execution";
import { applyImpact } from "@/engine/core/ImpactResolver";
import type { AgentDecisions } from "@/engine/npc/npcTypes";
import type { WorldState } from "@/engine/types/world";
import { FACILITY_UPGRADE_BASE_COST } from "@/constants/engine/facilities";
import { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";

/**
 * WS4 contract tests — agent decisions must produce real world-state deltas,
 * not just log lines. Each flag maps to a measurable effect.
 */

function makeDecisions(overrides: Partial<AgentDecisions> = {}): AgentDecisions {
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
    ...overrides,
  };
}

interface WorldOpts {
  heyaOverrides?: Parameters<typeof createHeyaFixture>[1];
  oyakataOverrides?: Parameters<typeof createOyakataFixture>[1];
  myosekiMarket?: import("@/engine/types/world").EconomyState["myosekiMarket"];
  rivalriesState?: WorldState["narrative"]["rivalriesState"];
}

function makeWorld(opts: WorldOpts = {}): { world: WorldState; oyakataId: string } {
  const oyakata = createOyakataFixture("oya-a", {
    heyaId: "heya-a",
    ...opts.oyakataOverrides,
  });
  const heya = createHeyaFixture("heya-a", {
    oyakataId: "oya-a",
    funds: 999_999_999,
    ...opts.heyaOverrides,
  });
  const world = createWorldFixture({
    heyas: new Map([["heya-a", heya]]),
    oyakata: new Map([["oya-a", oyakata]]),
    economy: { myosekiMarket: opts.myosekiMarket },
    rivalriesState: opts.rivalriesState,
  });
  return { world, oyakataId: "oya-a" };
}

function makeMarket(
  askingPrice: number
): import("@/engine/types/world").EconomyState["myosekiMarket"] {
  return {
    stocks: {
      "stock-1": {
        id: "stock-1",
        name: "Test-share",
        prestigeTier: "modest",
        ownerId: "JSA",
        holderId: "JSA",
        status: "available",
        askingPrice,
      },
    },
    history: [],
  };
}

describe("executeAgentDecisions — finance", () => {
  it("shouldBuyMyoseki → heya funds decrease and stock ownership transfers", () => {
    const { world } = makeWorld({ myosekiMarket: makeMarket(1_000_000) });
    const before = world.heyas.get("heya-a")!.funds;
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      makeDecisions({
        finance: {
          shouldBuyMyoseki: true,
          shouldInvestInFacilities: false,
          shouldBuildReserves: false,
          riskLevel: "moderate",
        },
      }),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    expect(resolved.heyas.get("heya-a")!.funds).toBeLessThan(before);
    expect(resolved.economy.myosekiMarket?.stocks["stock-1"].status).toBe("held");
  });

  it("shouldBuyMyoseki with no affordable stock → no funds change", () => {
    const { world } = makeWorld({
      myosekiMarket: makeMarket(5),
      heyaOverrides: { funds: 1 },
    });
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      makeDecisions({
        finance: {
          shouldBuyMyoseki: true,
          shouldInvestInFacilities: false,
          shouldBuildReserves: false,
          riskLevel: "moderate",
        },
      }),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    expect(resolved.heyas.get("heya-a")!.funds).toBe(1);
  });

  it("honors the agent's prioritized myosekiId over the cheapest available stock", () => {
    const { world } = makeWorld({
      myosekiMarket: {
        stocks: {
          "stock-cheap": {
            id: "stock-cheap",
            name: "Cheap-share",
            prestigeTier: "modest",
            ownerId: "JSA",
            holderId: "JSA",
            status: "available",
            askingPrice: 1_000_000,
          },
          "stock-elite": {
            id: "stock-elite",
            name: "Elite-share",
            prestigeTier: "modest",
            ownerId: "JSA",
            holderId: "JSA",
            status: "available",
            askingPrice: 50_000_000,
        },
        },
        history: [],
      },
    });
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      makeDecisions({
        finance: {
          shouldBuyMyoseki: true,
          myosekiId: "stock-elite",
          shouldInvestInFacilities: false,
          shouldBuildReserves: false,
          riskLevel: "moderate",
        },
      }),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    expect(resolved.economy.myosekiMarket?.stocks["stock-elite"].status).toBe("held");
    expect(resolved.economy.myosekiMarket?.stocks["stock-cheap"].status).toBe("available");
    expect(resolved.heyas.get("heya-a")!.funds).toBe(999_999_999 - 50_000_000);
  });

  it("falls back to cheapest available stock when the prioritized pick is unavailable", () => {
    const { world } = makeWorld({
      myosekiMarket: {
        stocks: {
          "stock-cheap": {
            id: "stock-cheap",
            name: "Cheap-share",
            prestigeTier: "modest",
            ownerId: "JSA",
            holderId: "JSA",
            status: "available",
            askingPrice: 1_000_000,
          },
          "stock-sold": {
          id: "stock-sold",
          name: "Sold-share",
          prestigeTier: "modest",
          ownerId: "JSA",
          holderId: "JSA",
          status: "held",
          askingPrice: 50_000_000,
        },
        },
        history: [],
      },
    });
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      makeDecisions({
        finance: {
          shouldBuyMyoseki: true,
          myosekiId: "stock-sold",
          shouldInvestInFacilities: false,
          shouldBuildReserves: false,
          riskLevel: "moderate",
        },
      }),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    expect(resolved.economy.myosekiMarket?.stocks["stock-cheap"].status).toBe("held");
  });

  it("shouldInvestInFacilities → a facility level increases at a funds cost", () => {
    const { world } = makeWorld({
      heyaOverrides: { facilities: { training: 1, recovery: 1, nutrition: 1 } },
    });
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      makeDecisions({
        finance: {
          shouldBuyMyoseki: false,
          shouldInvestInFacilities: true,
          shouldBuildReserves: false,
          riskLevel: "moderate",
        },
      }),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    const f = resolved.heyas.get("heya-a")!.facilities;
    expect(f.training + f.recovery + f.nutrition).toBe(4);
    expect(resolved.heyas.get("heya-a")!.funds).toBeLessThan(999_999_999);
  });

  it("discretionary spending is blocked when the exact runway band is critical or desperate", () => {
    // L1 exact-truth migration: the spend gate reads the fresh FinanceAssessment
    // band, never the cached publication field — so criticality is engineered
    // through exact canonical burn arithmetic (same pattern as the reserve-floor
    // tests below): funds = monthlyBurn × runwayMonths for the target band.
    for (const [band, targetRunway] of [["critical", 2], ["desperate", 0.5]] as const) {
      const { world } = makeWorld({
        myosekiMarket: makeMarket(1_000_000),
        heyaOverrides: {
          funds: 0,
          facilities: { training: 1, recovery: 1, nutrition: 1 },
        },
      });
      const heyaForBurn = world.heyas.get("heya-a")!;
      const monthlyBurn = calculateHeyaWeeklyFinances(heyaForBurn, world).totalBurn * 4;
      heyaForBurn.funds = Math.floor(monthlyBurn * targetRunway);
      const impact = executeAgentDecisions(
        world,
        "heya-a",
        makeDecisions({
          finance: {
            shouldBuyMyoseki: true,
            shouldInvestInFacilities: true,
            shouldBuildReserves: false,
            riskLevel: "aggressive",
          },
        }),
        world.oyakata.get("oya-a")!
      );
      const engineeredFunds = world.heyas.get("heya-a")!.funds;
      const resolved = applyImpact(world, impact);
      const heya = resolved.heyas.get("heya-a")!;
      expect(heya.funds).toBe(engineeredFunds);
      const f = heya.facilities;
      expect(f.training + f.recovery + f.nutrition).toBe(3);
      expect(resolved.economy.myosekiMarket?.stocks["stock-1"].status).toBe("available");
    }
  });

  it("a spend that would breach the operating reserve is skipped even when affordable", () => {
    // L1 burn-derived floor (C2 rule 6): the reserve is monthlyBurn × 3 (the
    // documented L1 interim reserve target), never the legacy flat ¥5M. The
    // fixture's exact canonical burn is computed, then funds sit one yen below
    // reserve+cost — nominally affordable, but breaching the floor.
    const { world } = makeWorld({
      heyaOverrides: { funds: 0, facilities: { training: 1, recovery: 1, nutrition: 1 } },
    });
    const burn = calculateHeyaWeeklyFinances(world.heyas.get("heya-a")!, world).totalBurn;
    const portfolioReserve = burn * 4 * 3;
    world.heyas.get("heya-a")!.funds = portfolioReserve + FACILITY_UPGRADE_BASE_COST - 1;
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      makeDecisions({
        finance: {
          shouldBuyMyoseki: false,
          shouldInvestInFacilities: true,
          shouldBuildReserves: false,
          riskLevel: "moderate",
        },
      }),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    const heya = resolved.heyas.get("heya-a")!;
    expect(heya.funds).toBe(portfolioReserve + FACILITY_UPGRADE_BASE_COST - 1); // unchanged — spend would breach the reserve
    const f = heya.facilities;
    expect(f.training + f.recovery + f.nutrition).toBe(3);
  });

  it("a spend that preserves the operating reserve still executes", () => {
    const { world } = makeWorld({
      heyaOverrides: { funds: 0, facilities: { training: 1, recovery: 1, nutrition: 1 } },
    });
    const burn2 = calculateHeyaWeeklyFinances(world.heyas.get("heya-a")!, world).totalBurn;
    const ampleFunds = burn2 * 4 * 3 + FACILITY_UPGRADE_BASE_COST + 1000;
    world.heyas.get("heya-a")!.funds = ampleFunds;
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      makeDecisions({
        finance: {
          shouldBuyMyoseki: false,
          shouldInvestInFacilities: true,
          shouldBuildReserves: false,
          riskLevel: "moderate",
        },
      }),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    const heya = resolved.heyas.get("heya-a")!;
    const f = heya.facilities;
    expect(f.training + f.recovery + f.nutrition).toBe(4);
    // Canonical level-scaled cost for one point at level 1 — not the legacy flat 20M.
    expect(heya.funds).toBe(ampleFunds - FACILITY_UPGRADE_BASE_COST);
  });
});

describe("executeAgentDecisions — crisis rescue", () => {
  const rescueDecisions = (rescueMenu: "sponsor_drive" | "bailout_loan" | "faction_appeal") =>
    makeDecisions({
      finance: {
        shouldBuyMyoseki: false,
        shouldInvestInFacilities: false,
        shouldBuildReserves: false,
        shouldSeekRescue: true,
        rescueMenu,
        riskLevel: "conservative",
      },
    });

  it("faction_appeal injects real ichimon bailout funds with governance scrutiny", () => {
    const { world } = makeWorld({ heyaOverrides: { funds: 500_000, runwayBand: "desperate" } });
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      rescueDecisions("faction_appeal"),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    const heya = resolved.heyas.get("heya-a")!;
    expect(heya.funds).toBe(500_000 + 10_000_000);
    expect(heya.scandalScore).toBe(10);
  });

  it("bailout_loan issues a real obligation-modeled bridge loan with exact C12.1 terms", () => {
    // funds −2M → principal min(10M, max(2M, −funds+2M)) = 4M — a REAL loan
    // entity, 24 months, 8%, JSA creditor. The gratis bridge grant is extinct.
    const { world } = makeWorld({ heyaOverrides: { funds: -2_000_000, runwayBand: "desperate" } });
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      rescueDecisions("bailout_loan"),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    const heya = resolved.heyas.get("heya-a")!;
    expect(heya.funds).toBe(2_000_000); // −2M + 4M principal
    const loans = heya.activeLoans ?? [];
    expect(loans).toHaveLength(1);
    expect(loans[0].principal).toBe(4_000_000);
    expect(loans[0].providerName).toBe("Sumo Association");
    expect(loans[0].stringsAttached).toContain("jsa_creditor");
  });

  it("bailout_loan is mutually exclusive with existing canonical debt (C12.1)", () => {
    // A stable already carrying a canonical loan gets NO stacked bridge loan —
    // one rescue per crisis window; the crisis machinery escalates instead.
    const { world } = makeWorld({
      heyaOverrides: {
        funds: -6_000_000,
        runwayBand: "desperate",
        activeLoans: [
          {
            id: "LN-existing",
            type: "emergency",
            principal: 3_000_000,
            interestRate: 0,
            remainingBalance: 3_000_000,
            providerName: "Sumo Association",
            monthlyPayment: 250_000,
            issuedAtYear: 2000,
            issuedAtMonth: 1,
          },
        ],
      },
    });
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      rescueDecisions("bailout_loan"),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    const heya = resolved.heyas.get("heya-a")!;
    expect(heya.funds).toBe(-6_000_000); // no injection
    expect((heya.activeLoans ?? []).length).toBe(1); // unchanged
  });

  it("sponsor_drive injects koenkai-scaled stopgap funds", () => {
    const { world } = makeWorld({ heyaOverrides: { funds: 500_000, runwayBand: "desperate" } });
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      rescueDecisions("sponsor_drive"),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    expect(resolved.heyas.get("heya-a")!.funds).toBeGreaterThan(500_000);
  });
});

describe("executeAgentDecisions — governance", () => {
  it("shouldReduceScandal → scandalScore decreases at a capital or funds cost", () => {
    const { world } = makeWorld({
      heyaOverrides: { scandalScore: 40, politicalCapital: 0 },
    });
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      makeDecisions({
        governance: {
          shouldReduceScandal: true,
          shouldUsePoliticalFavor: false,
          shouldSabotageRival: false,
        },
      }),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    const heya = resolved.heyas.get("heya-a")!;
    expect(heya.scandalScore).toBeLessThan(40);
    expect(heya.funds).toBeLessThan(999_999_999);
  });

  it("shouldUsePoliticalFavor → political capital is spent for a real effect", () => {
    const { world } = makeWorld({
      heyaOverrides: { politicalCapital: 50, scandalScore: 20 },
    });
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      makeDecisions({
        governance: {
          shouldReduceScandal: false,
          shouldUsePoliticalFavor: true,
          shouldSabotageRival: false,
        },
      }),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    const heya = resolved.heyas.get("heya-a")!;
    expect(heya.politicalCapital).toBeLessThan(50);
    // The chosen favor must produce SOME effect beyond the capital spend.
    const effective =
      heya.scandalScore < 20 ||
      heya.funds !== 999_999_999 ||
      resolved.competition.matchmakingOverride?.requesterId === "heya-a";
    expect(effective).toBe(true);
  });
});

describe("executeAgentDecisions — rivalry", () => {
  const rivalries = (heat: number): WorldState["narrative"]["rivalriesState"] =>
    ({
      version: "1.0.0",
      pairs: {
        "r-east|r-west": {
          key: "r-east|r-west",
          aId: "r-east",
          bId: "r-west",
          heat,
          meetings: 4,
          lastMetWeek: 2,
          aWins: 2,
          bWins: 2,
          closeness: 60,
          spite: 30,
          tone: "grudge",
          triggers: {},
          sameHeya: false,
        },
      },
      heyaRivalryPairs: {
        "heya-a|heya-b": {
          id: "heya-a|heya-b",
          heyaAId: "heya-a",
          heyaBId: "heya-b",
          heat,
          aWins: 2,
          bWins: 2,
        },
      },
    });

  function worldWithRikishi(heat: number): WorldState {
    const rEast = createRikishiFixture("r-east", { heyaId: "heya-a" });
    const rWest = createRikishiFixture("r-west", { heyaId: "heya-b" });
    const { world } = makeWorld({ rivalriesState: rivalries(heat) });
    return createWorldFixture({
      ...world,
      rikishi: new Map([
        ["r-east", rEast],
        ["r-west", rWest],
      ]),
      heyas: new Map([
        ["heya-a", world.heyas.get("heya-a")!],
        ["heya-b", createHeyaFixture("heya-b", { rikishiIds: ["r-west"] })],
      ]),
      oyakata: world.oyakata,
      rivalriesState: rivalries(heat),
    });
  }

  it("escalateRivalry → heat increases on the heya's rivalry", () => {
    const world = worldWithRikishi(50);
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      makeDecisions({
        rivalry: {
          escalateRivalry: true,
          deescalateRivalry: false,
          targetRivalForMatchmaking: [],
        },
      }),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    const pair = resolved.narrative.rivalriesState?.heyaRivalryPairs?.["heya-a|heya-b"];
    expect(pair!.heat).toBeGreaterThan(50);
  });

  it("deescalateRivalry → heat decreases on the heya's rivalry", () => {
    const world = worldWithRikishi(50);
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      makeDecisions({
        rivalry: {
          escalateRivalry: false,
          deescalateRivalry: true,
          targetRivalForMatchmaking: [],
        },
      }),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    const pair = resolved.narrative.rivalriesState?.heyaRivalryPairs?.["heya-a|heya-b"];
    expect(pair!.heat).toBeLessThan(50);
  });
});

describe("executeAgentDecisions — recruitment policy handoff", () => {
  it("shouldBid/maxBid/bidStrategy persist to world.npcBidPolicies", () => {
    const { world } = makeWorld();
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      makeDecisions({
        recruitment: { maxBid: 3_000_000, shouldBid: true, bidStrategy: "aggressive" },
      }),
      world.oyakata.get("oya-a")!
    );
    const resolved = applyImpact(world, impact);
    expect(resolved.recruitment.npcBidPolicies?.["heya-a"]).toEqual({
      shouldBid: true,
      maxBid: 3_000_000,
      bidStrategy: "aggressive",
    });
  });
});

describe("executeAgentDecisions — narrative", () => {
  it("shouldTriggerEvent produces a BardEngine-rendered event for the heya", () => {
    const { world } = makeWorld();
    const subject = createRikishiFixture("rikishi-1", { heyaId: "heya-a" });
    world.rikishi.set(subject.id, subject);
    const impact = executeAgentDecisions(
      world,
      "heya-a",
      makeDecisions({
        narrative: {
          shouldTriggerEvent: true,
          eventType: "media_spotlight",
          rikishiId: subject.id,
          narrativeTone: "neutral",
        },
      }),
      world.oyakata.get("oya-a")!
    );
    const narrativeEvents = (impact.events ?? []).filter(
      (e) => e.category === "narrative" || e.type === "NARRATIVE_STRATEGY_SHIFT"
    );
    expect(narrativeEvents.length).toBeGreaterThan(0);
    expect(narrativeEvents[0].heyaId ?? narrativeEvents[0].data?.heyaId).toBe("heya-a");
  });
});

describe("executeAgentDecisions — cooldowns", () => {
  it("records lastExecutedAt on oyakata memory", () => {
    const { world } = makeWorld({ myosekiMarket: makeMarket(1_000_000) });
    const decisions = makeDecisions({
      finance: {
        shouldBuyMyoseki: true,
        shouldInvestInFacilities: false,
        shouldBuildReserves: false,
        riskLevel: "moderate",
      },
    });
    const impact = executeAgentDecisions(world, "heya-a", decisions, world.oyakata.get("oya-a")!);
    const resolved = applyImpact(world, impact);
    const mem = resolved.oyakata.get("oya-a")!.memory;
    expect(typeof mem?.lastExecutedAt?.myoseki).toBe("number");
  });

  it("a decision on cooldown does not re-execute", () => {
    const { world } = makeWorld({ myosekiMarket: makeMarket(1_000_000) });
    const oyakata = world.oyakata.get("oya-a")!;
    oyakata.memory = {
      ...oyakata.memory!,
      lastExecutedAt: { myoseki: world.week ?? world.calendar?.currentWeek ?? 0 },
    };
    const decisions = makeDecisions({
      finance: {
        shouldBuyMyoseki: true,
        shouldInvestInFacilities: false,
        shouldBuildReserves: false,
        riskLevel: "moderate",
      },
    });
    const impact = executeAgentDecisions(world, "heya-a", decisions, oyakata);
    const resolved = applyImpact(world, impact);
    // Cooldown active — funds untouched, stock still available.
    expect(resolved.heyas.get("heya-a")!.funds).toBe(999_999_999);
    expect(resolved.economy.myosekiMarket?.stocks["stock-1"].status).toBe("available");
  });
});
