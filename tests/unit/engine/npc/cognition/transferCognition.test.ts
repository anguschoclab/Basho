/**
 * L4B contract coverage — NPC transfer cognition channels.
 *
 * The red gate pins the state machine; this file pins the cognition layer:
 * buyer-interest selection across the market, foreign blocking quirks,
 * attention-scarcity single-pursuit, proactive-listing distress/miserable
 * channels, and cold-feet trait arithmetic.
 */
import { describe, expect, it } from "vitest";
import {
  createHeyaFixture,
  createOyakataFixture,
  createRikishiFixture,
  createWorldFixture,
} from "@tests/helpers/utils/factoryCore";
import {
  evaluateColdFeetWithdrawal,
  evaluateProactiveListing,
  evaluateTransferBuyerInterest,
  type TransferCognitionInput,
} from "@/engine/npc/cognition/transferCognition";
import type { TransferListing, TransferMarketState } from "@/engine/transfers/stateMachine";
import type { ManagerTraits } from "@/engine/types/oyakata";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";

function listingFixture(overrides: Partial<TransferListing> = {}): TransferListing {
  return {
    listingId: "transfer:r1:10",
    rikishiId: "r1",
    sellingHeyaId: "heya_seller",
    state: "attracting",
    listedWeek: 10,
    listedYear: 2030,
    askingPriceYen: 6_000_000,
    expiresWeek: 22,
    consentRequired: false,
    foreignSlotConsumer: false,
    interestedHeyaIds: [],
    offers: [],
    ...overrides,
  };
}

function cognitionWorld(opts: {
  listings?: TransferListing[];
  buyerRosterSize?: number;
  listedRikishiNationality?: string;
} = {}): WorldState {
  const target = createRikishiFixture("r1", {
    heyaId: "heya_seller",
    rank: "maegashira",
    division: "makuuchi",
    birthYear: 2005,
    careerBashoCount: 10,
    nationality: opts.listedRikishiNationality ?? "Japan",
    agency: { satisfaction: 30, restlessness: 50, loyaltyBand: "wavering", deniedCount: 0 },
  });
  const seller = createHeyaFixture("heya_seller", { rikishiIds: ["r1"] });
  const buyerRosterIds = Array.from({ length: opts.buyerRosterSize ?? 12 }, (_, i) => `rb${i}`);
  const buyer = createHeyaFixture("heya_buyer", { funds: 60_000_000, rikishiIds: buyerRosterIds });
  const market: TransferMarketState = {
    listings: opts.listings ?? [listingFixture()],
    completedLog: [],
  };
  const world = createWorldFixture({
    year: 2030,
    week: 11,
    cyclePhase: "interim",
    rikishi: new Map([["r1", target]]),
    heyas: new Map([
      ["heya_seller", seller],
      ["heya_buyer", buyer],
    ]),
    economy: { transferMarket: market } as WorldState["economy"],
  });
  for (const id of buyerRosterIds) {
    world.rikishi.set(id, createRikishiFixture(id, { heyaId: "heya_buyer", division: "sandanme", rank: "sandanme" }));
  }
  return world;
}

function cognitionInput(world: WorldState, overrides: Partial<TransferCognitionInput> = {}): TransferCognitionInput {
  const heya = world.heyas.get("heya_buyer");
  if (!heya) throw new Error("buyer missing");
  return {
    world,
    heya,
    oyakata: createOyakataFixture("oy1", { heyaId: "heya_buyer" }),
    discretionaryCapacityYen: 35_000_000,
    rosterTargetLo: 14,
    rosterTargetHi: 20,
    runwayDistressed: false,
    ...overrides,
  };
}

describe("evaluateTransferBuyerInterest", () => {
  it("a needy heya pursues a sensibly-priced needed rikishi", () => {
    const world = cognitionWorld();
    const res = evaluateTransferBuyerInterest(cognitionInput(world));
    expect(res).not.toBeNull();
    expect(res?.listingId).toBe("transfer:r1:10");
    expect(res?.amountYen).toBeGreaterThan(0);
    expect(res?.amountYen).toBeLessThanOrEqual(6_000_000);
  });

  it("the sealed offer is shaped by riskTolerance — high risk bids closer to asking", () => {
    const world = cognitionWorld();
    const cautious = evaluateTransferBuyerInterest(
      cognitionInput(world, {
        oyakata: createOyakataFixture("oy1", { heyaId: "heya_buyer", traits: { riskTolerance: 0.1 } }),
      })
    );
    const bold = evaluateTransferBuyerInterest(
      cognitionInput(world, {
        oyakata: createOyakataFixture("oy1", { heyaId: "heya_buyer", traits: { riskTolerance: 0.95 } }),
      })
    );
    expect(cautious).not.toBeNull();
    expect(bold).not.toBeNull();
    if (cautious && bold) expect(bold.amountYen).toBeGreaterThan(cautious.amountYen);
  });

  it("foreign blocking quirks bar foreign purchases exactly as in the auction", () => {
    const world = cognitionWorld({ listedRikishiNationality: "Mongolia" });
    const res = evaluateTransferBuyerInterest(
      cognitionInput(world, {
        oyakata: createOyakataFixture("oy1", {
          heyaId: "heya_buyer",
          quirks: ["domestic_only_traditionalist"],
        }),
      })
    );
    expect(res).toBeNull();
  });

  it("no interest during active_basho — the window is closed", () => {
    const world = cognitionWorld();
    world.cyclePhase = "active_basho";
    expect(evaluateTransferBuyerInterest(cognitionInput(world))).toBeNull();
  });

  it("own listings are never pursued", () => {
    const world = cognitionWorld({
      listings: [listingFixture({ sellingHeyaId: "heya_buyer" })],
    });
    expect(evaluateTransferBuyerInterest(cognitionInput(world))).toBeNull();
  });

  it("already-pursuing heyas do not double-register", () => {
    const world = cognitionWorld({
      listings: [listingFixture({ interestedHeyaIds: ["heya_buyer"] })],
    });
    expect(evaluateTransferBuyerInterest(cognitionInput(world))).toBeNull();
  });

  it("attention scarcity — at most one pursuit even with multiple attractive listings", () => {
    const world = cognitionWorld({
      listings: [
        listingFixture(),
        listingFixture({ listingId: "transfer:r1b:10", rikishiId: "r1", askingPriceYen: 5_000_000 }),
      ],
    });
    const res = evaluateTransferBuyerInterest(cognitionInput(world));
    expect(res).not.toBeNull();
    // single result object — never a portfolio of simultaneous pursuits
    expect(typeof res?.listingId).toBe("string");
  });

  it("a bloated heya (roster at hi+2) shows no interest regardless of need elsewhere", () => {
    const world = cognitionWorld({ buyerRosterSize: 22 });
    expect(evaluateTransferBuyerInterest(cognitionInput(world))).toBeNull();
  });
});

describe("evaluateProactiveListing", () => {
  function sellerWorld(opts: { satisfaction?: number; restlessness?: number; division?: string } = {}): {
    world: WorldState;
    input: TransferCognitionInput;
  } {
    const r = createRikishiFixture("r1", {
      heyaId: "heya_seller",
      rank: "maegashira",
      division: (opts.division ?? "makuuchi") as Rikishi["division"],
      birthYear: 2004,
      careerBashoCount: 12,
      agency: {
        satisfaction: opts.satisfaction ?? 30,
        restlessness: opts.restlessness ?? 70,
        loyaltyBand: "discontent",
        deniedCount: 0,
      },
    });
    const seller = createHeyaFixture("heya_seller", { rikishiIds: ["r1"], funds: 2_000_000 });
    const world = createWorldFixture({
      year: 2030,
      week: 11,
      cyclePhase: "interim",
      rikishi: new Map([["r1", r]]),
      heyas: new Map([["heya_seller", seller]]),
    });
    const heya = world.heyas.get("heya_seller");
    if (!heya) throw new Error("seller missing");
    return {
      world,
      input: {
        world,
        heya,
        oyakata: createOyakataFixture("oy1", { heyaId: "heya_seller", traits: { welfareSensitivity: 0.2 } }),
        discretionaryCapacityYen: 0,
        rosterTargetLo: 14,
        rosterTargetHi: 20,
        runwayDistressed: false,
      },
    };
  }

  it("hard-hearted managers shop miserable rikishi (restlessness ≥ 60, satisfaction < 40)", () => {
    const { input } = sellerWorld({ restlessness: 70 });
    expect(evaluateProactiveListing(input)).toBe("r1");
  });

  it("welfare-sensitive managers endure malcontents rather than shopping them", () => {
    const { input } = sellerWorld({ restlessness: 70 });
    input.oyakata = createOyakataFixture("oy1", { heyaId: "heya_seller", traits: { welfareSensitivity: 0.8 } });
    expect(evaluateProactiveListing(input)).toBeNull();
  });

  it("content rikishi (satisfaction ≥ 40) are never proactively listed in v1 — consent wall", () => {
    const { input } = sellerWorld({ satisfaction: 55, restlessness: 70 });
    expect(evaluateProactiveListing(input)).toBeNull();
  });

  it("calm malcontents (restlessness < 60) are not shopped without distress", () => {
    const { input } = sellerWorld({ restlessness: 40 });
    expect(evaluateProactiveListing(input)).toBeNull();
  });

  it("distressed stables liquidate sekitori even at lower restlessness", () => {
    const { input } = sellerWorld({ restlessness: 40 });
    input.runwayDistressed = true;
    expect(evaluateProactiveListing(input)).toBe("r1");
  });

  it("distressed liquidation ignores lower-division rikishi — only sekitori are meaningful assets", () => {
    const { input } = sellerWorld({ restlessness: 40, division: "makushita" });
    input.runwayDistressed = true;
    expect(evaluateProactiveListing(input)).toBeNull();
  });
});

describe("evaluateColdFeetWithdrawal", () => {
  function pendingWorld(traits: Partial<ManagerTraits>, opts: { division?: string; rosterSize?: number } = {}): TransferCognitionInput {
    const rosterIds = Array.from({ length: opts.rosterSize ?? 12 }, (_, i) => (i === 0 ? "r1" : `rx${i}`));
    const r1 = createRikishiFixture("r1", {
      heyaId: "heya_seller",
      rank: "maegashira",
      division: (opts.division ?? "makuuchi") as Rikishi["division"],
      transferListed: true,
      careerBashoCount: 10,
      agency: { satisfaction: 30, restlessness: 60, loyaltyBand: "discontent", deniedCount: 0 },
    });
    const world = createWorldFixture({
      year: 2030,
      week: 11,
      cyclePhase: "interim",
      rikishi: new Map([["r1", r1]]),
      heyas: new Map([["heya_seller", createHeyaFixture("heya_seller", { rikishiIds: rosterIds })]]),
    });
    for (const id of rosterIds.slice(1)) {
      world.rikishi.set(id, createRikishiFixture(id, { heyaId: "heya_seller", division: "sandanme", rank: "sandanme" }));
    }
    const heya = world.heyas.get("heya_seller");
    if (!heya) throw new Error("missing");
    return {
      world,
      heya,
      oyakata: createOyakataFixture("oy1", { heyaId: "heya_seller", traits }),
      discretionaryCapacityYen: 10_000_000,
      rosterTargetLo: 14,
      rosterTargetHi: 20,
      runwayDistressed: false,
    };
  }

  it("loyal/star-valuing managers block the departure of roster-critical sekitori", () => {
    // loyalty 0.9×0.5 + starBias 0.9×0.3(sekitori) − welfare 0.1×0.4 = 0.45+0.27−0.04 = 0.68 ≥ 0.45
    const input = pendingWorld({ loyalty: 0.9, starBias: 0.9, welfareSensitivity: 0.1 });
    expect(evaluateColdFeetWithdrawal(input)).toBe("r1");
  });

  it("welfare-sensitive low-loyalty managers honor their grants", () => {
    // loyalty 0.2×0.5 + starBias 0.2×0.3 − welfare 0.9×0.4 = 0.1+0.06−0.36 = −0.2 < 0.45
    const input = pendingWorld({ loyalty: 0.2, starBias: 0.2, welfareSensitivity: 0.9 });
    expect(evaluateColdFeetWithdrawal(input)).toBeNull();
  });

  it("non-critical departures (lower-division, deep roster) are never blocked", () => {
    const input = pendingWorld({ loyalty: 0.9, starBias: 0.9, welfareSensitivity: 0.1 }, { division: "sandanme", rosterSize: 16 });
    expect(evaluateColdFeetWithdrawal(input)).toBeNull();
  });

  it("nothing pending → no evaluation", () => {
    const input = pendingWorld({ loyalty: 0.9, starBias: 0.9, welfareSensitivity: 0.1 });
    const r = input.world.rikishi.get("r1");
    if (r) r.transferListed = false;
    expect(evaluateColdFeetWithdrawal(input)).toBeNull();
  });
});
