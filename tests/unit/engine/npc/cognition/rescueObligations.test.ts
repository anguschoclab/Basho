/**
 * rescueObligations.test.ts — L3 red-test gate for the C12 obligation-modeled
 * rescue contract (plan-d4440296c7a233a4 §3 C12, §4 L3 item 1).
 *
 * Pins the invariant that defines the lane: **no free cash**. Every rescue
 * injection creates its modeled obligation with exact terms —
 *   - association bridge loan  → real loan entity (principal min(¥10M,
 *     max(¥2M, −funds + ¥2M)), 24 months, 8% interest, JSA creditor);
 *   - faction solidarity       → capital debt −15 amortized −3/month ×5 plus
 *     a callable favor-owed record;
 *   - emergency supporter drive → koenkai member erosion −10% (rounded down,
 *     min −1) plus a 6-month donor-fatigue cooldown halving sponsor
 *     recruitment utility;
 *   - predatory emergency loan  → 30% interest, 12 months, private creditor.
 * Zero-injection paths create zero obligations. The legacy gratis
 * `association_bridge_grant` incident no longer exists.
 */
import { describe, it, expect } from "vitest";
import {
  modelAssociationBridgeLoan,
  modelFactionObligation,
  modelSponsorDriveErosion,
  modelPredatoryLoanTerms,
  FACTION_CAPITAL_DEBT_TOTAL,
  FACTION_CAPITAL_AMORTIZE_PER_MONTH,
  FACTION_CAPITAL_AMORTIZE_MONTHS,
  SPONSOR_DRIVE_FATIGUE_MONTHS,
} from "@/engine/npc/cognition/rescueObligations";
import { createWorldFixture, createHeyaFixture } from "@tests/helpers/utils/factoryCore";

describe("association bridge loan — real loan entity, exact terms (C12.1)", () => {
  it("principal is min(¥10M, max(¥2M, −funds + ¥2M)) at the exact boundaries", () => {
    // funds −5M → −funds+2M = 7M principal
    expect(modelAssociationBridgeLoan(-5_000_000).principal).toBe(7_000_000);
    // funds −20M → capped at 10M
    expect(modelAssociationBridgeLoan(-20_000_000).principal).toBe(10_000_000);
    // funds −100k → −funds+2M = 2.1M (floor does not bind — deficit real)
    expect(modelAssociationBridgeLoan(-100_000).principal).toBe(2_100_000);
    // funds exactly 0 → −funds+2M = 2M exactly at the floor
    expect(modelAssociationBridgeLoan(0).principal).toBe(2_000_000);
    // funds positive +500k → raw formula 1.5M, floor lifts to 2M
    expect(modelAssociationBridgeLoan(500_000).principal).toBe(2_000_000);
  });

  it("term is 24 months, interest 8%, creditor flagged as JSA", () => {
    const terms = modelAssociationBridgeLoan(-5_000_000);
    expect(terms.months).toBe(24);
    expect(terms.interestRate).toBeCloseTo(0.08, 6);
    expect(terms.creditorType).toBe("jsa");
  });

  it("never stacks onto an existing canonical loan — one rescue per crisis window", () => {
    const world = createWorldFixture({});
    const heya = createHeyaFixture("heya-loaned", {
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
    });
    world.heyas.set(heya.id, heya);
    // The mutual-exclusion predicate: a heya carrying any active canonical
    // loan is ineligible for the bridge loan.
    expect(modelAssociationBridgeLoan(-5_000_000, heya).eligible).toBe(false);
    const clean = createHeyaFixture("heya-clean");
    expect(modelAssociationBridgeLoan(-5_000_000, clean).eligible).toBe(true);
  });
});

describe("faction solidarity — capital debt schedule + favor owed (C12.2)", () => {
  it("creates a −15 capital debt amortized −3/month for exactly 5 months", () => {
    const obligation = modelFactionObligation(100);
    expect(obligation.capitalDebt).toBe(-FACTION_CAPITAL_DEBT_TOTAL);
    expect(FACTION_CAPITAL_DEBT_TOTAL).toBe(15);
    expect(FACTION_CAPITAL_AMORTIZE_PER_MONTH).toBe(3);
    expect(FACTION_CAPITAL_AMORTIZE_MONTHS).toBe(5);
    expect(obligation.amortizePerMonth).toBe(-3);
    expect(obligation.monthsRemaining).toBe(5);
  });

  it("carries a callable favor record with a 2-year expiry", () => {
    const obligation = modelFactionObligation(100);
    expect(obligation.favorOwed).toBe(true);
    expect(obligation.favorExpiresWeek).toBe(100 + 104);
  });
});

describe("emergency supporter drive — koenkai erosion + donor fatigue (C12.3)", () => {
  it("member erosion is −10% rounded down, minimum −1", () => {
    expect(modelSponsorDriveErosion(30).membersLost).toBe(3);
    expect(modelSponsorDriveErosion(25).membersLost).toBe(2);
    expect(modelSponsorDriveErosion(5).membersLost).toBe(1); // min −1 floor
    expect(modelSponsorDriveErosion(1).membersLost).toBe(1);
    expect(modelSponsorDriveErosion(0).membersLost).toBe(0);
  });

  it("imposes a 6-month donor-fatigue cooldown", () => {
    expect(SPONSOR_DRIVE_FATIGUE_MONTHS).toBe(6);
    expect(modelSponsorDriveErosion(30).fatigueMonths).toBe(6);
  });
});

describe("predatory emergency loan — punitive terms (C12.4)", () => {
  it("interest 30%, term 12 months, private creditor", () => {
    const terms = modelPredatoryLoanTerms(4_000_000);
    expect(terms.interestRate).toBeCloseTo(0.3, 6);
    expect(terms.months).toBe(12);
    expect(terms.creditorType).toBe("private");
    expect(terms.principal).toBe(4_000_000);
  });
});
