import { describe, it, expect, beforeEach } from "vitest";
import { prepayLoan } from "@/engine/economy/loans";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

describe("loan prepayment", () => {
  let world: WorldState;

  beforeEach(() => {
    world = MockFactory.createWorld();
    world.heyas = new Map();
  });

  describe("prepayLoan", () => {
    it("should pay off loan early if funds are sufficient", () => {
      const heya = mockHeya("heya-1", {
        funds: 1000,
        activeLoans: [
          {
            id: "loan-1",
            type: "emergency",
            providerName: "Sumo Association",
            principal: 1000,
            interestRate: 0,
            remainingBalance: 500,
            monthlyPayment: 100,
            issuedAtYear: 2026,
            issuedAtMonth: 1,
            stringsAttached: [],
          },
        ],
      });
      world.heyas.set("heya-1", heya);

      const impact = prepayLoan(world, "heya-1", "loan-1");
      const heyaUpdates = impact.entities?.heyaUpdates?.get("heya-1");

      expect(heyaUpdates?.funds).toBe(500); // 1000 - 500
      expect(heyaUpdates?.activeLoans?.length).toBe(0);
    });

    it("should not pay off loan if funds are insufficient", () => {
      const heya = mockHeya("heya-1", {
        funds: 400,
        activeLoans: [
          {
            id: "loan-1",
            type: "emergency",
            providerName: "Sumo Association",
            principal: 1000,
            interestRate: 0,
            remainingBalance: 500,
            monthlyPayment: 100,
            issuedAtYear: 2026,
            issuedAtMonth: 1,
            stringsAttached: [],
          },
        ],
      });
      world.heyas.set("heya-1", heya);

      const impact = prepayLoan(world, "heya-1", "loan-1");
      const heyaUpdates = impact.entities?.heyaUpdates?.get("heya-1");

      expect(heyaUpdates).toBeUndefined(); // no change
    });
  });
});
