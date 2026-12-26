import { describe, it, expect, beforeEach } from "vitest";
import { evaluateFinanceStrategy } from "@/engine/npc/strategy/NPCFinanceCalculator";
import { tickMonthlyNPC } from "@/engine/npc/ticks";
import { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import type { Id } from "@/engine/types/common";
import type { MyosekiStock } from "@/engine/types/myoseki";

function makeMarketStock(id: string, askingPrice: number): MyosekiStock {
  return {
    id,
    name: `Stock ${id}`,
    prestigeTier: "modest",
    ownerId: "JSA",
    holderId: "JSA",
    status: "available",
    askingPrice,
    bonusType: "power",
  };
}

describe("NPC Weight Journey Funding Awareness", () => {
  const heyaId = "heya-wj" as Id;
  const oyakataId = "oyakata-wj" as Id;
  let world: ReturnType<typeof createWorldFixture>;
  let heya: ReturnType<typeof createHeyaFixture>;
  let oyakata: ReturnType<typeof createOyakataFixture>;

  beforeEach(() => {
    world = createWorldFixture({ week: 1, year: 1990 });
    heya = createHeyaFixture(heyaId, { oyakataId });
    oyakata = createOyakataFixture(oyakataId, {
      heyaId,
      archetype: "traditionalist",
      traits: { starBias: 0.9, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    });
    world.heyas.set(heyaId, heya);
    world.oyakata.set(oyakataId, oyakata);
    world.playerHeyaId = "player-heya";
  });

  it("skips myoseki purchase when heya has stalled weight journey and low funds", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId,
      rank: "maegashira",
      division: "makuuchi",
      weightJourney: {
        targetKg: 130,
        progressKg: 5,
        stalled: true,
        phases: ["bulking"],
      },
    });
    world.rikishi.set("r1", r1);
    heya.rikishiIds = ["r1"];
    heya.funds = 100; // Very low funds — below stall threshold

    // Set up myoseki market to tempt purchase
    world.economy.myosekiMarket = {
      stocks: { stock_power: makeMarketStock("stock_power", 100) },
      history: [],
    };

    const impact = evaluateFinanceStrategy({ world, heya, oyakata });
    // Should NOT buy myoseki — funds preserved for weight journey
    const events = impact.events ?? [];
    const buyEvent = events.find((e) => e.data?.action === "buy_myoseki");
    expect(buyEvent).toBeUndefined();
  });

  it("proceeds normally when weight journeys are not stalled", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId,
      rank: "maegashira",
      division: "makuuchi",
      weightJourney: {
        targetKg: 130,
        progressKg: 50,
        stalled: false,
        phases: ["bulking"],
      },
    });
    world.rikishi.set("r1", r1);
    heya.rikishiIds = ["r1"];
    heya.funds = 1_000_000_000;

    world.economy.myosekiMarket = {
      stocks: { stock_power: makeMarketStock("stock_power", 100_000_000) },
      history: [],
    };

    const impact = evaluateFinanceStrategy({ world, heya, oyakata });
    // Should proceed with myoseki purchase (ambitious oyakata, high funds, no stall)
    const events = impact.events ?? [];
    const buyEvent = events.find((e) => e.data?.action === "buy_myoseki");
    expect(typeof buyEvent).toBe("object");
  });

  it("proceeds normally when heya funds are above 2x stall threshold", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId,
      rank: "maegashira",
      division: "makuuchi",
      weightJourney: {
        targetKg: 130,
        progressKg: 5,
        stalled: true,
        phases: ["bulking"],
      },
    });
    world.rikishi.set("r1", r1);
    heya.rikishiIds = ["r1"];
    // Funds must clear 2x the stall threshold AND yield a comfortable runway
    // under the exact canonical burn (L1 unified financial truth — the legacy
    // roster approximation "12 * 150000 = 1.8M" no longer applies).
    const canonical = calculateHeyaWeeklyFinances(heya, world);
    heya.funds = Math.max(2_000_000, Math.ceil(canonical.totalBurn * 4 * 12) + 20_000);

    world.economy.myosekiMarket = {
      stocks: { stock_power: makeMarketStock("stock_power", 100) },
      history: [],
    };

    const impact = evaluateFinanceStrategy({ world, heya, oyakata });
    // Should proceed — funds are sufficient for both weight journey and myoseki
    const events = impact.events ?? [];
    const buyEvent = events.find((e) => e.data?.action === "buy_myoseki");
    expect(typeof buyEvent).toBe("object");
  });

  it("tickMonthlyNPC logs awareness event when stalled journey detected", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId,
      rank: "maegashira",
      division: "makuuchi",
      weightJourney: {
        targetKg: 130,
        progressKg: 5,
        stalled: true,
        phases: ["bulking"],
      },
    });
    world.rikishi.set("r1", r1);
    heya.rikishiIds = ["r1"];
    heya.funds = 100; // Very low funds

    const impact = tickMonthlyNPC(world);
    const events = impact.events ?? [];
    const awarenessEvent = events.find(
      (e) => e.data?.decision === "weight_journey_funding_awareness"
    );
    expect(typeof awarenessEvent).toBe("object");
  });
});
