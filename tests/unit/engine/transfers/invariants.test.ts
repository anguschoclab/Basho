/**
 * L4B red-test gate — transfer market invariants (C10 contract).
 *
 * Property-ish pins over scripted multi-heya scenarios: exactly-one-heya
 * ownership through completion, exact money movement, foreign-slot hard
 * gate validated BEFORE agreement, calendar-year caps enforced exactly,
 * injured rikishi unpurchasable, buyer funds never driven negative.
 */
import { describe, expect, it } from "vitest";
import {
  createHeyaFixture,
  createRikishiFixture,
  createWorldFixture,
} from "../../../helpers/utils/factoryCore";
import {
  advanceTransferMarket,
  makeTransferOffer,
  type TransferListing,
  type TransferMarketState,
} from "@/engine/transfers/stateMachine";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { Heya } from "@/engine/types/heya";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";

function listedFixture(overrides: Partial<TransferListing> = {}): TransferListing {
  return {
    listingId: "transfer:r1:10",
    rikishiId: "r1",
    sellingHeyaId: "heya_seller",
    state: "attracting",
    listedWeek: 10,
    listedYear: 2030,
    askingPriceYen: 10_000_000,
    expiresWeek: 22,
    consentRequired: false,
    foreignSlotConsumer: false,
    interestedHeyaIds: [],
    offers: [],
    ...overrides,
  };
}

function twoHeyaWorld(opts: {
  rikishi: Partial<Rikishi> & { id: string };
  sellerFunds?: number;
  buyerFunds?: number;
  buyerRoster?: string[];
  market?: TransferMarketState;
  cyclePhase?: WorldState["cyclePhase"];
  week?: number;
}): WorldState {
  const r = createRikishiFixture(opts.rikishi.id, {
    heyaId: "heya_seller",
    rank: "maegashira",
    careerBashoCount: 10,
    nationality: "Japan",
    agency: { satisfaction: 30, restlessness: 50, loyaltyBand: "discontent", deniedCount: 0 },
    ...opts.rikishi,
  });
  const seller = createHeyaFixture("heya_seller", {
    funds: opts.sellerFunds ?? 20_000_000,
    rikishiIds: [r.id],
  });
  const buyer = createHeyaFixture("heya_buyer", {
    funds: opts.buyerFunds ?? 60_000_000,
    rikishiIds: opts.buyerRoster ?? [],
  });
  return createWorldFixture({
    year: 2030,
    week: opts.week ?? 11,
    cyclePhase: opts.cyclePhase ?? "interim",
    rikishi: new Map([[r.id, r]]),
    heyas: new Map([
      [seller.id, seller],
      [buyer.id, buyer],
    ]),
    economy: { transferMarket: opts.market ?? { listings: [listedFixture()], completedLog: [] } } as WorldState["economy"],
  });
}

function mustRikishi(world: WorldState, id: string): Rikishi {
  const r = world.rikishi.get(id);
  if (!r) throw new Error(`rikishi ${id} missing`);
  return r;
}

function mustHeya(world: WorldState, id: string): Heya {
  const h = world.heyas.get(id);
  if (!h) throw new Error(`heya ${id} missing`);
  return h;
}

describe("completion — exact money movement and single-owner invariant", () => {
  it("agreed listing completes in window: seller += price, buyer −= price, ledger entries on both", () => {
    const market: TransferMarketState = {
      listings: [
        listedFixture({
          state: "agreed",
          agreedWithHeyaId: "heya_buyer",
          agreedPriceYen: 9_000_000,
        }),
      ],
      completedLog: [],
    };
    const world = twoHeyaWorld({ rikishi: { id: "r1" }, market });
    const impact = advanceTransferMarket(world);
    const next = resolveImpacts(world, [impact]);

    expect(mustHeya(next, "heya_seller").funds).toBe(20_000_000 + 9_000_000);
    expect(mustHeya(next, "heya_buyer").funds).toBe(60_000_000 - 9_000_000);

    const sellerLedger = mustHeya(next, "heya_seller").ledger ?? [];
    const buyerLedger = mustHeya(next, "heya_buyer").ledger ?? [];
    expect(sellerLedger.some((e) => e.amount === 9_000_000 && /transfer/i.test(e.category + e.description))).toBe(true);
    expect(buyerLedger.some((e) => e.amount === -9_000_000 && /transfer/i.test(e.category + e.description))).toBe(true);
  });

  it("a rikishi injured AFTER agreement never completes — the agreement voids, no money moves, roster untouched", () => {
    // The health-uncertainty bar (C10.7) holds end-to-end: offer-time rejection
    // alone leaves a hole when injury strikes between agreement and completion.
    const market: TransferMarketState = {
      listings: [
        listedFixture({
          state: "agreed",
          agreedWithHeyaId: "heya_buyer",
          agreedPriceYen: 9_000_000,
        }),
      ],
      completedLog: [],
    };
    const world = twoHeyaWorld({
      rikishi: { id: "r1", injured: true, injuryWeeksRemaining: 2 },
      market,
    });
    const impact = advanceTransferMarket(world);
    const next = resolveImpacts(world, [impact]);

    expect(mustHeya(next, "heya_seller").funds).toBe(20_000_000);
    expect(mustHeya(next, "heya_buyer").funds).toBe(60_000_000);
    expect(mustHeya(next, "heya_seller").rikishiIds).toContain("r1");
    expect(mustHeya(next, "heya_buyer").rikishiIds ?? []).not.toContain("r1");
    expect(mustRikishi(next, "r1").heyaId).toBe("heya_seller");
    // No completed entry — the void agreement never reaches the log.
    const log = next.economy?.transferMarket?.completedLog ?? [];
    expect(log).toHaveLength(0);
  });

  it("the rikishi moves exactly once — no duplicated ids anywhere, no orphan", () => {
    const market: TransferMarketState = {
      listings: [
        listedFixture({ state: "agreed", agreedWithHeyaId: "heya_buyer", agreedPriceYen: 9_000_000 }),
      ],
      completedLog: [],
    };
    const world = twoHeyaWorld({ rikishi: { id: "r1" }, market });
    const next = resolveImpacts(world, [advanceTransferMarket(world)]);

    const r = mustRikishi(next, "r1");
    expect(r.heyaId).toBe("heya_buyer");
    expect(mustHeya(next, "heya_buyer").rikishiIds).toContain("r1");
    expect(mustHeya(next, "heya_seller").rikishiIds).not.toContain("r1");

    // Global scan: the id appears in exactly one heya roster.
    const rosterHits = [...next.heyas.values()].filter((h) => h.rikishiIds?.includes("r1"));
    expect(rosterHits).toHaveLength(1);
  });

  it("two completions touching the same seller in ONE weekly batch both apply — array writes compose, neither roster write is lost", () => {
    // The defect class: arrays wholesale-replace per write; two completions in
    // one batch that each rebuild from the effective view must chain rather
    // than collide. Seller starts with both rikishi; both must leave, both
    // ledger entries land, and funds accumulate exactly twice.
    const second = createRikishiFixture("r2", {
      heyaId: "heya_seller",
      rank: "juryo",
      division: "juryo",
      careerBashoCount: 12,
      nationality: "Japan",
      agency: { satisfaction: 30, restlessness: 50, loyaltyBand: "discontent", deniedCount: 0 },
    });
    const world = twoHeyaWorld({
      rikishi: { id: "r1" },
      market: {
        listings: [
          listedFixture({
            state: "agreed",
            agreedWithHeyaId: "heya_buyer",
            agreedPriceYen: 8_000_000,
          }),
          listedFixture({
            listingId: "transfer:r2:10",
            rikishiId: "r2",
            state: "agreed",
            agreedWithHeyaId: "heya_buyer2",
            agreedPriceYen: 5_000_000,
          }),
        ],
        completedLog: [],
      },
    });
    world.rikishi.set("r2", second);
    const seller = world.heyas.get("heya_seller");
    if (!seller) throw new Error("seller missing");
    seller.rikishiIds = ["r1", "r2"];
    const buyer2 = createHeyaFixture("heya_buyer2", { funds: 30_000_000, rikishiIds: [] });
    world.heyas.set("heya_buyer2", buyer2);

    const impact = advanceTransferMarket(world);
    const next = resolveImpacts(world, [impact]);

    const sellerAfter = next.heyas.get("heya_seller");
    const buyer1After = next.heyas.get("heya_buyer");
    const buyer2After = next.heyas.get("heya_buyer2");
    expect(sellerAfter?.rikishiIds ?? []).toEqual([]);
    expect(buyer1After?.rikishiIds ?? []).toEqual(["r1"]);
    expect(buyer2After?.rikishiIds ?? []).toEqual(["r2"]);
    expect(sellerAfter?.funds).toBe(20_000_000 + 8_000_000 + 5_000_000);
    expect(next.rikishi.get("r1")?.heyaId).toBe("heya_buyer");
    expect(next.rikishi.get("r2")?.heyaId).toBe("heya_buyer2");
    // no duplication anywhere — each rikishi in exactly one roster
    const allRosterEntries = [...next.heyas.values()].flatMap((h) => h.rikishiIds ?? []);
    expect(allRosterEntries.filter((id) => id === "r1")).toHaveLength(1);
    expect(allRosterEntries.filter((id) => id === "r2")).toHaveLength(1);
  });

  it("completion resets satisfaction to 50, loyaltyBand to wavering, restlessness −30", () => {
    const market: TransferMarketState = {
      listings: [
        listedFixture({ state: "agreed", agreedWithHeyaId: "heya_buyer", agreedPriceYen: 9_000_000 }),
      ],
      completedLog: [],
    };
    const world = twoHeyaWorld({ rikishi: { id: "r1" }, market });
    const next = resolveImpacts(world, [advanceTransferMarket(world)]);
    const agency = mustRikishi(next, "r1").agency;
    expect(agency?.satisfaction).toBe(50);
    expect(agency?.loyaltyBand).toBe("wavering");
    expect(agency?.restlessness).toBe(20); // 50 − 30
  });

  it("completion does NOT execute during active_basho even when agreed", () => {
    const market: TransferMarketState = {
      listings: [
        listedFixture({ state: "agreed", agreedWithHeyaId: "heya_buyer", agreedPriceYen: 9_000_000 }),
      ],
      completedLog: [],
    };
    const world = twoHeyaWorld({ rikishi: { id: "r1" }, market, cyclePhase: "active_basho" });
    const next = resolveImpacts(world, [advanceTransferMarket(world)]);
    expect(mustRikishi(next, "r1").heyaId).toBe("heya_seller");
    expect(mustHeya(next, "heya_seller").funds).toBe(20_000_000);
  });

  it("completed listings enter the completedLog with exact price/year for cap accounting", () => {
    const market: TransferMarketState = {
      listings: [
        listedFixture({ state: "agreed", agreedWithHeyaId: "heya_buyer", agreedPriceYen: 9_000_000 }),
      ],
      completedLog: [],
    };
    const world = twoHeyaWorld({ rikishi: { id: "r1" }, market });
    const next = resolveImpacts(world, [advanceTransferMarket(world)]);
    const log = next.economy?.transferMarket?.completedLog ?? [];
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({
      rikishiId: "r1",
      fromHeyaId: "heya_seller",
      toHeyaId: "heya_buyer",
      priceYen: 9_000_000,
      year: 2030,
    });
  });
});

describe("foreign slot hard gate — validated BEFORE agreement (C10.5)", () => {
  it("a buyer already fielding a foreigner cannot even register an offer on a foreign rikishi", () => {
    const foreigner = createRikishiFixture("r_foreign_home", {
      heyaId: "heya_buyer",
      nationality: "Mongolia",
    });
    const world = twoHeyaWorld({
      rikishi: { id: "r1", nationality: "Mongolia" },
      buyerRoster: ["r_foreign_home"],
    });
    world.rikishi.set("r_foreign_home", foreigner);

    const res = makeTransferOffer(world, "transfer:r1:10", "heya_buyer", 10_000_000);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toMatch(/foreign/i);
  });

  it("the foreign slot is recomputed at the DESTINATION — seller-side foreign status irrelevant", () => {
    // Buyer has no foreigner; the rikishi is foreign — offer is legal.
    const world = twoHeyaWorld({ rikishi: { id: "r1", nationality: "Mongolia" } });
    const res = makeTransferOffer(world, "transfer:r1:10", "heya_buyer", 10_000_000);
    expect(res.ok).toBe(true);
  });

  it("Japanese rikishi never trip the foreign gate", () => {
    const foreigner = createRikishiFixture("r_foreign_home", {
      heyaId: "heya_buyer",
      nationality: "Mongolia",
    });
    const world = twoHeyaWorld({
      rikishi: { id: "r1", nationality: "Japan" },
      buyerRoster: ["r_foreign_home"],
    });
    world.rikishi.set("r_foreign_home", foreigner);
    const res = makeTransferOffer(world, "transfer:r1:10", "heya_buyer", 10_000_000);
    expect(res.ok).toBe(true);
  });
});

describe("calendar-year caps — exact (C10.7)", () => {
  function marketWithOutgoing(completedCount: number): TransferMarketState {
    const completedLog = [];
    for (let i = 0; i < completedCount; i++) {
      completedLog.push({
        rikishiId: `r_done${i}`,
        fromHeyaId: "heya_seller",
        toHeyaId: "heya_x",
        priceYen: 1_000_000,
        year: 2030,
        week: 5,
      });
    }
    return {
      listings: [
        listedFixture({ state: "agreed", agreedWithHeyaId: "heya_buyer", agreedPriceYen: 9_000_000 }),
      ],
      completedLog,
    };
  }

  it("2 completed outgoing in the calendar year → the 3rd outgoing completion is blocked", () => {
    const world = twoHeyaWorld({ rikishi: { id: "r1" }, market: marketWithOutgoing(2) });
    const next = resolveImpacts(world, [advanceTransferMarket(world)]);
    expect(mustRikishi(next, "r1").heyaId).toBe("heya_seller");
    expect(mustHeya(next, "heya_buyer").funds).toBe(60_000_000);
  });

  it("1 completed outgoing → the 2nd completes fine — boundary inclusive", () => {
    const world = twoHeyaWorld({ rikishi: { id: "r1" }, market: marketWithOutgoing(1) });
    const next = resolveImpacts(world, [advanceTransferMarket(world)]);
    expect(mustRikishi(next, "r1").heyaId).toBe("heya_buyer");
  });

  it("completions from a PRIOR calendar year do not count against caps", () => {
    const market = marketWithOutgoing(2);
    for (const entry of market.completedLog) entry.year = 2029;
    const world = twoHeyaWorld({ rikishi: { id: "r1" }, market });
    const next = resolveImpacts(world, [advanceTransferMarket(world)]);
    expect(mustRikishi(next, "r1").heyaId).toBe("heya_buyer");
  });

  it("buyer-side cap: 2 completed incoming in the year → 3rd incoming blocked", () => {
    const market: TransferMarketState = {
      listings: [
        listedFixture({ state: "agreed", agreedWithHeyaId: "heya_buyer", agreedPriceYen: 9_000_000 }),
      ],
      completedLog: [0, 1].map((i) => ({
        rikishiId: `r_in${i}`,
        fromHeyaId: "heya_z",
        toHeyaId: "heya_buyer",
        priceYen: 1_000_000,
        year: 2030,
        week: 4,
      })),
    };
    const world = twoHeyaWorld({ rikishi: { id: "r1" }, market });
    const next = resolveImpacts(world, [advanceTransferMarket(world)]);
    expect(mustRikishi(next, "r1").heyaId).toBe("heya_seller");
  });
});

describe("health and finance bars", () => {
  it("rikishi with injuryWeeksRemaining > 0 cannot be offered on — health uncertainty bar", () => {
    const world = twoHeyaWorld({ rikishi: { id: "r1", injured: true, injuryWeeksRemaining: 3 } });
    const res = makeTransferOffer(world, "transfer:r1:10", "heya_buyer", 10_000_000);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toMatch(/injur/i);
  });

  it("buyer funds are never driven negative by a completion", () => {
    // Buyer cap arithmetic should make this unreachable — the invariant pin
    // guards the composition anyway: even if an agreement somehow exists at
    // a price exceeding buyer funds, completion must not execute.
    const market: TransferMarketState = {
      listings: [
        listedFixture({ state: "agreed", agreedWithHeyaId: "heya_buyer", agreedPriceYen: 9_000_000 }),
      ],
      completedLog: [],
    };
    const world = twoHeyaWorld({ rikishi: { id: "r1" }, market, buyerFunds: 5_000_000 });
    const next = resolveImpacts(world, [advanceTransferMarket(world)]);
    expect(mustHeya(next, "heya_buyer").funds).toBeGreaterThanOrEqual(0);
  });
});
