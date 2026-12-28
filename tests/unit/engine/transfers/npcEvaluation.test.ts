/**
 * L4B red-test gate — NPC transfer evaluation (C10.3 buyer utility, C10.4
 * distressed-discount scoping).
 *
 * Buyer interest is utility-gated with exact hard bars: foreign slot,
 * injury, and the hard buyer cap price ≤ min(asking, 0.8 × discretionaryCapacity).
 * Anti-siphon is structural: a heya at roster-target hi+2 is NEVER
 * interested regardless of talent or price. The distressed-seller discount
 * applies only at critical/desperate runway — never at stable/warning.
 */
import { describe, expect, it } from "vitest";
import { createRikishiFixture } from "../../../helpers/utils/factoryCore";
import {
  evaluateSellerAcceptance,
  evaluateTransferInterest,
} from "@/engine/transfers/stateMachine";

const BASE_INPUT = {
  rosterSize: 12,
  rosterTargetLo: 14,
  rosterTargetHi: 20,
  discretionaryCapacityYen: 35_000_000,
  foreignSlotOpen: true,
  heyaStyleAffinity: 0.5,
  currentYear: 2030,
};

function fixtureRikishi(overrides: Parameters<typeof createRikishiFixture>[1] = {}) {
  return createRikishiFixture("r1", {
    heyaId: "heya_seller",
    rank: "maegashira",
    division: "makuuchi",
    birthYear: 2005, // age 25 in 2030
    careerBashoCount: 10,
    injured: false,
    injuryWeeksRemaining: 0,
    agency: { satisfaction: 30, restlessness: 50, loyaltyBand: "wavering", deniedCount: 0 },
    ...overrides,
  });
}

describe("buyer-cap plausibility — interest blocked only when even a floor offer is unaffordable", () => {
  // The C10.3 cap binds the OFFER (price ≤ min(asking, 0.8 × capacity)), not
  // interest itself. Interest is implausible only when the buyer's maximum
  // legal offer cannot reach the 70% negotiation floor:
  // blocked iff 0.8 × capacity < 0.7 × asking. Capacity 35M → max offer 28M
  // → plausibility boundary at asking = 40M exactly.
  it("asking exactly at the plausibility boundary (40M) is NOT hard-blocked — boundary inclusive", () => {
    const res = evaluateTransferInterest({
      ...BASE_INPUT,
      rikishi: fixtureRikishi(),
      askingPriceYen: 40_000_000,
    });
    expect(res.hardBlocked).toBe(false);
  });

  it("asking one yen above the plausibility boundary is hard-blocked regardless of utility", () => {
    const res = evaluateTransferInterest({
      ...BASE_INPUT,
      rikishi: fixtureRikishi(),
      askingPriceYen: 40_000_001,
    });
    expect(res.hardBlocked).toBe(true);
    expect(res.interested).toBe(false);
  });

  it("zero discretionary capacity hard-blocks everything", () => {
    const res = evaluateTransferInterest({
      ...BASE_INPUT,
      discretionaryCapacityYen: 0,
      rikishi: fixtureRikishi(),
      askingPriceYen: 1,
    });
    expect(res.hardBlocked).toBe(true);
  });

  it("asking above 0.8 × capacity but within floor reach is NOT blocked — the discount channel stays open", () => {
    // Asking 30M: max offer 28M < asking, but 28M ≥ 0.7×30M = 21M — a
    // discounted agreement is reachable, so interest is legitimate.
    const res = evaluateTransferInterest({
      ...BASE_INPUT,
      rikishi: fixtureRikishi(),
      askingPriceYen: 30_000_000,
    });
    expect(res.hardBlocked).toBe(false);
  });
});

describe("foreign slot hard requirement", () => {
  it("foreign rikishi + occupied slot → hard-blocked", () => {
    const res = evaluateTransferInterest({
      ...BASE_INPUT,
      foreignSlotOpen: false,
      rikishi: fixtureRikishi({ nationality: "Mongolia" }),
      askingPriceYen: 5_000_000,
    });
    expect(res.hardBlocked).toBe(true);
    expect(res.interested).toBe(false);
  });

  it("foreign rikishi + open slot → not blocked", () => {
    const res = evaluateTransferInterest({
      ...BASE_INPUT,
      foreignSlotOpen: true,
      rikishi: fixtureRikishi({ nationality: "Mongolia" }),
      askingPriceYen: 5_000_000,
    });
    expect(res.hardBlocked).toBe(false);
  });

  it("Japanese rikishi unaffected by slot state", () => {
    const res = evaluateTransferInterest({
      ...BASE_INPUT,
      foreignSlotOpen: false,
      rikishi: fixtureRikishi({ nationality: "Japan" }),
      askingPriceYen: 5_000_000,
    });
    expect(res.hardBlocked).toBe(false);
  });
});

describe("injury bar — health uncertainty", () => {
  it("injuryWeeksRemaining > 0 hard-blocks interest", () => {
    const res = evaluateTransferInterest({
      ...BASE_INPUT,
      rikishi: fixtureRikishi({ injured: true, injuryWeeksRemaining: 2 }),
      askingPriceYen: 5_000_000,
    });
    expect(res.hardBlocked).toBe(true);
  });
});

describe("anti-siphon construction (C10.9) — roster-target arbitration", () => {
  it("roster at targetHi+2 → NEVER interested, even for cheap premium talent", () => {
    const res = evaluateTransferInterest({
      ...BASE_INPUT,
      rosterSize: 22, // hi 20 + 2
      rikishi: fixtureRikishi({ rank: "ozeki", birthYear: 2006 }),
      askingPriceYen: 100_000, // absurdly cheap — still no interest
    });
    expect(res.interested).toBe(false);
    expect(res.utility).toBeLessThan(0);
  });

  it("roster at targetHi+1 → strong negative pressure but not structural exclusion", () => {
    const cheap = evaluateTransferInterest({
      ...BASE_INPUT,
      rosterSize: 21,
      rikishi: fixtureRikishi(),
      askingPriceYen: 2_000_000,
    });
    const expensive = evaluateTransferInterest({
      ...BASE_INPUT,
      rosterSize: 12,
      rikishi: fixtureRikishi(),
      askingPriceYen: 2_000_000,
    });
    // The hi+1 heya values the same rikishi strictly less than the needy heya.
    expect(cheap.utility).toBeLessThan(expensive.utility);
  });

  it("roster below targetLo → positive need pressure lifts utility vs exactly-at-lo", () => {
    const needy = evaluateTransferInterest({
      ...BASE_INPUT,
      rosterSize: 12, // below lo 14
      rikishi: fixtureRikishi(),
      askingPriceYen: 4_000_000,
    });
    const comfortable = evaluateTransferInterest({
      ...BASE_INPUT,
      rosterSize: 14,
      rikishi: fixtureRikishi(),
      askingPriceYen: 4_000_000,
    });
    expect(needy.utility).toBeGreaterThan(comfortable.utility);
  });
});

describe("price pressure monotonicity", () => {
  it("utility strictly decreases as asking rises, all else equal", () => {
    const utilities = [2_000_000, 6_000_000, 12_000_000, 20_000_000].map(
      (askingPriceYen) =>
        evaluateTransferInterest({
          ...BASE_INPUT,
          rikishi: fixtureRikishi(),
          askingPriceYen,
        }).utility
    );
    for (let i = 1; i < utilities.length; i++) {
      expect(utilities[i]).toBeLessThan(utilities[i - 1]);
    }
  });

  it("a cheap solid-interest target flips to no-interest at a sufficient price", () => {
    const cheap = evaluateTransferInterest({
      ...BASE_INPUT,
      rikishi: fixtureRikishi(),
      askingPriceYen: 2_000_000,
    });
    const steep = evaluateTransferInterest({
      ...BASE_INPUT,
      rikishi: fixtureRikishi(),
      askingPriceYen: 23_000_000,
    });
    expect(cheap.interested).toBe(true);
    expect(steep.interested).toBe(false);
  });
});

describe("age/division value shape", () => {
  it("younger beats older at identical rank and price", () => {
    const young = evaluateTransferInterest({
      ...BASE_INPUT,
      rikishi: fixtureRikishi({ birthYear: 2008 }), // 22
      askingPriceYen: 6_000_000,
    });
    const old = evaluateTransferInterest({
      ...BASE_INPUT,
      rikishi: fixtureRikishi({ birthYear: 1996 }), // 34
      askingPriceYen: 6_000_000,
    });
    expect(young.utility).toBeGreaterThan(old.utility);
  });

  it("makuuchi beats makushita at identical age and price", () => {
    const upper = evaluateTransferInterest({
      ...BASE_INPUT,
      rikishi: fixtureRikishi({ division: "makuuchi", rank: "maegashira" }),
      askingPriceYen: 6_000_000,
    });
    const lower = evaluateTransferInterest({
      ...BASE_INPUT,
      rikishi: fixtureRikishi({ division: "makushita", rank: "makushita" }),
      askingPriceYen: 6_000_000,
    });
    expect(upper.utility).toBeGreaterThan(lower.utility);
  });
});

describe("distressed-seller discount scoping — ONLY at critical/desperate runway", () => {
  const ASKING = 10_000_000;
  function acceptsAt(distressed: boolean, offerYen: number) {
    return evaluateSellerAcceptance({
      askingPriceYen: ASKING,
      offerYen,
      rikishiLoyaltyBand: "discontent",
      sellerRunwayDistressed: distressed,
    });
  }

  it("non-distressed discontent seller: ratio 0.90 — 0.80×asking REJECTS", () => {
    expect(acceptsAt(false, 8_000_000)).toBe(false);
  });

  it("distressed discontent seller: ratio 0.75 — 0.80×asking ACCEPTS", () => {
    expect(acceptsAt(true, 8_000_000)).toBe(true);
  });

  it("the discount never breaches the 70% floor even for the most desperate seller", () => {
    expect(acceptsAt(true, 6_999_999)).toBe(false);
  });
});
