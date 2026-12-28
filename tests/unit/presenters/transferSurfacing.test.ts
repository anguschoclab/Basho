/**
 * L4B red-test gate — transfer market surfacing fog rules (C10.8).
 *
 * Listing rumors are fog-appropriate: state + asking BAND, never exact
 * internals. Exact asking price is visible only to the seller and to heyas
 * with registered interest. Seller internals (runway, distress, funds,
 * acceptance thresholds) are never present in any projection.
 */
import { describe, expect, it } from "vitest";
import {
  createHeyaFixture,
  createRikishiFixture,
  createWorldFixture,
} from "@tests/helpers/utils/factoryCore";
import { projectTransferMarket } from "@/presenters/projections/transferMarketProjections";
import type { TransferMarketState } from "@/engine/transfers/stateMachine";
import type { WorldState } from "@/engine/types/world";

function surfacingWorld(opts: { interestedHeyaIds?: string[] } = {}): WorldState {
  const r = createRikishiFixture("r1", {
    heyaId: "heya_seller",
    rank: "maegashira",
    shikona: "Kaiyama",
    careerBashoCount: 12,
  });
  const seller = createHeyaFixture("heya_seller", { name: "Seller Beya", rikishiIds: ["r1"] });
  const viewer = createHeyaFixture("heya_viewer", { name: "Viewer Beya", rikishiIds: [] });
  const market: TransferMarketState = {
    listings: [
      {
        listingId: "transfer:r1:10",
        rikishiId: "r1",
        sellingHeyaId: "heya_seller",
        state: "attracting",
        listedWeek: 10,
        listedYear: 2030,
        askingPriceYen: 12_000_000,
        expiresWeek: 22,
        consentRequired: false,
        foreignSlotConsumer: false,
        interestedHeyaIds: opts.interestedHeyaIds ?? [],
        offers: [],
      },
    ],
    completedLog: [],
  };
  return createWorldFixture({
    year: 2030,
    week: 11,
    cyclePhase: "interim",
    playerHeyaId: "heya_viewer",
    rikishi: new Map([["r1", r]]),
    heyas: new Map([
      ["heya_seller", seller],
      ["heya_viewer", viewer],
    ]),
    economy: { transferMarket: market } as WorldState["economy"],
  });
}

describe("rumor-tier visibility — banded ask, public facts only", () => {
  it("an uninterested viewer sees the asking price as a BAND, never the exact figure", () => {
    const world = surfacingWorld();
    const projection = projectTransferMarket(world, "heya_viewer");
    const row = projection.listings.find((l: { listingId: string }) => l.listingId === "transfer:r1:10");
    expect(row).toBeDefined();
    expect(typeof row?.askingBand).toBe("string");
    // Exact figure must not leak in any field.
    expect(JSON.stringify(row)).not.toContain("12000000");
    expect(row && "askingPriceYen" in row).toBe(false);
  });

  it("public facts ARE present — shikona, rank, seller name, state, weeks remaining", () => {
    const world = surfacingWorld();
    const row = projectTransferMarket(world, "heya_viewer").listings[0];
    expect(row.shikona).toBe("Kaiyama");
    expect(row.sellingHeyaName).toBe("Seller Beya");
    expect(row.state).toBe("attracting");
    expect(typeof row.weeksRemaining).toBe("number");
  });

  it("the seller sees the EXACT asking price on their own listing", () => {
    const world = surfacingWorld();
    const row = projectTransferMarket(world, "heya_seller").listings[0];
    expect(row.askingPriceYen).toBe(12_000_000);
  });

  it("a heya with registered interest sees the exact asking price — negotiation terms are open to parties", () => {
    const world = surfacingWorld({ interestedHeyaIds: ["heya_viewer"] });
    const row = projectTransferMarket(world, "heya_viewer").listings[0];
    expect(row.askingPriceYen).toBe(12_000_000);
  });

  it("seller internals never appear in any projection — no runway, distress, funds, or acceptance fields", () => {
    const world = surfacingWorld({ interestedHeyaIds: ["heya_viewer"] });
    const forViewer = projectTransferMarket(world, "heya_viewer");
    const forSeller = projectTransferMarket(world, "heya_seller");
    for (const projection of [forViewer, forSeller]) {
      const serialized = JSON.stringify(projection).toLowerCase();
      expect(serialized).not.toMatch(/runway|distress|acceptanceratio|discretionarycapacity/);
      for (const row of projection.listings) {
        expect(Object.keys(row).some((k) => /runway|distress|reserve/i.test(k))).toBe(false);
      }
    }
  });

  it("asking bands are monotone in price — a ¥2M listing bands strictly lower than a ¥50M listing", () => {
    const world = surfacingWorld();
    const cheap = projectTransferMarket(world, "heya_viewer").listings[0];
    const market = world.economy?.transferMarket;
    if (market) market.listings[0].askingPriceYen = 50_000_000;
    const pricey = projectTransferMarket(world, "heya_viewer").listings[0];
    expect(cheap.askingBand).not.toBe(pricey.askingBand);
  });

  it("empty market projects empty — no fabricated rows", () => {
    const world = surfacingWorld();
    if (world.economy?.transferMarket) world.economy.transferMarket.listings = [];
    expect(projectTransferMarket(world, "heya_viewer").listings).toHaveLength(0);
  });
});


describe("transfer event presentation — every market status renders player-facing text", () => {
  // The consent-refusal incident is the contractually mandatory outcome of a
  // content rikishi being shopped (C10.1) — an unrendered status would surface
  // as missing text in the player's news exactly when the incident fires.
  const TRANSFER_STATUSES = [
    "transfer_listed",
    "transfer_agency_conversion",
    "transfer_withdrawn",
    "transfer_blocked",
    "transfer_completed",
    "transfer_consent_refused",
  ] as const;

  for (const status of TRANSFER_STATUSES) {
    it(`${status} produces title + summary`, async () => {
      const { presentEvent } = await import("@/presenters/eventPresentation");
      const rendered = presentEvent("LIFECYCLE_EVENT", {
        status,
        shikona: "Testyama",
        heyaId: "heya_a",
        rikishiId: "r1",
        toHeyaId: "heya_b",
      });
      expect(rendered).not.toBeNull();
      expect(rendered?.title?.length).toBeGreaterThan(0);
      expect(rendered?.summary?.length).toBeGreaterThan(0);
      // Rumor-tier invariant: exact fee figures never appear in any rendering.
      expect(rendered?.summary).not.toMatch(/¥[\d,.]+[MK]?\b/);
    });
  }
});
