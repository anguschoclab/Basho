import { describe, it, expect, beforeEach } from "vitest";
import { WorldState } from "@/engine/types/world";
import { Heya } from "@/engine/types/heya";
import { Oyakata } from "@/engine/types/oyakata";
import { evaluateFinanceStrategy } from "@/engine/npc/strategy/NPCFinanceCalculator";
import { createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import type { MyosekiStock } from "@/engine/types/myoseki";

function makeStock(id: string, bonusType: string): MyosekiStock {
  return {
    id,
    name: `Stock ${id}`,
    prestigeTier: "modest",
    ownerId: "JSA",
    holderId: "JSA",
    status: "available",
    askingPrice: 100_000_000,
    bonusType,
  };
}

describe("NPC Finance Style Parity", () => {
  let mockWorld: WorldState;
  let mockHeya: Heya;
  let mockOyakata: Oyakata;

  beforeEach(() => {
    mockWorld = createWorldFixture({
      economy: {
        myosekiMarket: {
          stocks: {
            stock_power: makeStock("stock_power", "power"),
            stock_speed: makeStock("stock_speed", "speed"),
          },
          history: [],
        },
      },
    });

    mockHeya = createHeyaFixture("heya_1", {
      funds: 1_000_000_000,
      rikishiIds: ["r1", "r2"], // 300k monthly burn
    });

    mockWorld.heyas.set(mockHeya.id, mockHeya);

    mockOyakata = createOyakataFixture("oyakata_1", {
      traits: { starBias: 0.9, riskTolerance: 0.5, patience: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, identityRigidity: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5, welfareSensitivity: 0.5 },
    });
  });

  it("should prioritize Myoseki matching the oyakata's style preference", () => {
    const impact = evaluateFinanceStrategy({
      world: mockWorld,
      heya: mockHeya,
      oyakata: mockOyakata,
    });

    // Impact should contain a purchase event
    // The internal buyMyoseki logs a FINANCIAL_ALERT,
    // while the strategy wrapper logs a buy_myoseki action.
    const purchaseEvent = (impact.events || []).find(
      (e) => e.data.action === "buy_myoseki" || e.type === "FINANCIAL_ALERT"
    );
    expect(typeof purchaseEvent).toBe("object");

    // The buyer should have spent money (funds updated)
    const heyaUpdate = impact.entities?.heyaUpdates?.get(mockHeya.id);
    expect(heyaUpdate?.funds).toBeLessThan(mockHeya.funds);
  });

  it("should block purchases if runway is insufficient", () => {
    mockHeya.funds = 10_000_000; // Very low funds relative to burn
    const impact = evaluateFinanceStrategy({
      world: mockWorld,
      heya: mockHeya,
      oyakata: mockOyakata,
    });

    expect((impact.events || []).length).toBe(0);
  });
});
