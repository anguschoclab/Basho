/**
 * L4B red-test gate — transfer market state machine (C10 contract).
 *
 * Pins the exact lifecycle and arithmetic of the transfer market:
 * listing creation validation, exact asking-price formula, lifecycle
 * transitions, exact money movement on completion, withdrawal/expiry cost
 * deltas, consent rules, and seller acceptance arithmetic at exact
 * boundaries (per the 2026-12-27 signoff amendment: acceptanceRatio =
 * 0.9 − 0.2×sellerReluctance − 0.15 when distressed, clamped [0.6, 1.1];
 * effective threshold = max(0.7, acceptanceRatio)).
 */
import { describe, expect, it } from "vitest";
import {
  createHeyaFixture,
  createRikishiFixture,
  createWorldFixture,
} from "../../../helpers/utils/factoryCore";
import {
  computeAskingPriceYen,
  createTransferListing,
  evaluateSellerAcceptance,
  isTransferWindowOpen,
  transferCareerBasho,
  type TransferMarketState,
} from "@/engine/transfers/stateMachine";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";

function assembleWorld(rikishi: Rikishi, heyaOverrides: Parameters<typeof createHeyaFixture>[1] = {}): WorldState {
  const heya = createHeyaFixture(rikishi.heyaId, {
    funds: 50_000_000,
    rikishiIds: [rikishi.id],
    ...heyaOverrides,
  });
  const world = createWorldFixture({
    year: 2030,
    week: 10,
    cyclePhase: "interim",
    rikishi: new Map([[rikishi.id, rikishi]]),
    heyas: new Map([[heya.id, heya]]),
  });
  return world;
}

function emptyMarket(): TransferMarketState {
  return { listings: [], completedLog: [] };
}

describe("computeAskingPriceYen — exact formula (base ¥2M × rankMult × ageMult × potentialBandMult)", () => {
  const base = { heyaId: "heya_a", birthYear: 2005 };

  it("maegashira age 25 medium potential → 2M × 6 × 1.0 × 1.0 = ¥12,000,000", () => {
    const r = createRikishiFixture("r1", { ...base, rank: "maegashira", birthYear: 2005 });
    expect(computeAskingPriceYen(r, "medium", 2030)).toBe(12_000_000);
  });

  it("makushita age 22 high potential → 2M × 1.5 × 1.3 × 1.5 = ¥5,850,000", () => {
    const r = createRikishiFixture("r1", { ...base, division: "makushita", rank: "makushita", birthYear: 2008 });
    expect(computeAskingPriceYen(r, "high", 2030)).toBe(5_850_000);
  });

  it("juryo age 30 low potential → 2M × 4 × 0.7 × 0.6 = ¥3,360,000", () => {
    const r = createRikishiFixture("r1", { ...base, division: "juryo", rank: "juryo", birthYear: 2000 });
    expect(computeAskingPriceYen(r, "low", 2030)).toBe(3_360_000);
  });

  it("ozeki age 26 high → 2M × 25 × 1.0 × 1.5 = ¥75,000,000", () => {
    const r = createRikishiFixture("r1", { ...base, rank: "ozeki", birthYear: 2004 });
    expect(computeAskingPriceYen(r, "high", 2030)).toBe(75_000_000);
  });

  it("ozeki age 22 high → 2M × 25 × 1.3 × 1.5 = ¥97,500,000 (the top-end pin)", () => {
    const r = createRikishiFixture("r1", { ...base, rank: "ozeki", birthYear: 2008 });
    expect(computeAskingPriceYen(r, "high", 2030)).toBe(97_500_000);
  });

  it("sandanme-and-below uses rankMult 1.0 — age 33 low → 2M × 1.0 × 0.4 × 0.6 = ¥480,000", () => {
    const r = createRikishiFixture("r1", { ...base, division: "sandanme", rank: "sandanme", birthYear: 1997 });
    expect(computeAskingPriceYen(r, "low", 2030)).toBe(480_000);
  });

  it("komusubi age 28 medium → 2M × 10 × 0.7 × 1.0 = ¥14,000,000", () => {
    const r = createRikishiFixture("r1", { ...base, rank: "komusubi", birthYear: 2002 });
    expect(computeAskingPriceYen(r, "medium", 2030)).toBe(14_000_000);
  });
});

describe("listing creation validation (C10.1 / C10.7)", () => {
  it("yokozuna are never listable — institutional bar", () => {
    const r = createRikishiFixture("r1", { heyaId: "heya_a", rank: "yokozuna", careerBashoCount: 30 });
    const world = assembleWorld(r);
    const res = createTransferListing(world, r.id, emptyMarket(), { consentPreGranted: true });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toMatch(/yokozuna/i);
  });

  it("first-year rikishi (careerBashoCount < 6) are not listable", () => {
    const r = createRikishiFixture("r1", { heyaId: "heya_a", rank: "maegashira", careerBashoCount: 5 });
    const world = assembleWorld(r);
    const res = createTransferListing(world, r.id, emptyMarket(), { consentPreGranted: true });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toMatch(/first-year|debut/i);
  });

  it("exactly 6 career basho IS listable — boundary inclusive", () => {
    const r = createRikishiFixture("r1", {
      heyaId: "heya_a",
      rank: "maegashira",
      careerBashoCount: 6,
      agency: { satisfaction: 30, restlessness: 60, loyaltyBand: "discontent", deniedCount: 0 },
    });
    const world = assembleWorld(r);
    const res = createTransferListing(world, r.id, emptyMarket(), { consentPreGranted: true });
    expect(res.ok).toBe(true);
  });

  // Genesis-population regression pins — worldgen veterans debut mid-career
  // with empty careerHistory and an UNSEEDED publish counter (verified: at
  // worldgen 588/588 rostered rikishi carry zero career evidence). Without
  // the debut-year floor, the entire genesis population reads as first-year
  // and the market is dead for the first real-time year of play.
  it("transferCareerBasho — genesis veteran with zero counter but debut 3+ years ago reads as listable", () => {
    const r = createRikishiFixture("r1", {
      heyaId: "heya_a",
      rank: "maegashira",
      careerBashoCount: 0,
      careerHistory: [],
      debutYear: 2027, // world year is 2030 — 3 years since debut
    });
    expect(transferCareerBasho(r, 2030)).toBeGreaterThanOrEqual(6);
  });

  it("a genesis veteran IS listable end-to-end when debut >= 2 years ago despite zero counter evidence", () => {
    const r = createRikishiFixture("r1", {
      heyaId: "heya_a",
      rank: "maegashira",
      careerBashoCount: 0,
      careerHistory: [],
      debutYear: 2028, // 2 years before the 2030 world — the floor's exact boundary
      agency: { satisfaction: 30, restlessness: 60, loyaltyBand: "discontent", deniedCount: 0 },
    });
    const world = assembleWorld(r);
    const res = createTransferListing(world, r.id, emptyMarket(), { consentPreGranted: true });
    expect(res.ok).toBe(true);
  });

  it("the floor does NOT rescue a genuine rookie who debuted last year — protective direction preserved", () => {
    const r = createRikishiFixture("r1", {
      heyaId: "heya_a",
      rank: "maegashira",
      careerBashoCount: 2, // exact live-play counter: two real basho in
      careerHistory: [],
      debutYear: 2029, // 1 year before the 2030 world — inside the precision-danger window
    });
    expect(transferCareerBasho(r, 2030)).toBeLessThan(6);
    const world = assembleWorld(r);
    const res = createTransferListing(world, r.id, emptyMarket(), { consentPreGranted: true });
    expect(res.ok).toBe(false);
  });

  it("an exact live counter always dominates — a 6-basho rookie listable regardless of debut recency", () => {
    const r = createRikishiFixture("r1", {
      heyaId: "heya_a",
      rank: "maegashira",
      careerBashoCount: 6,
      careerHistory: [],
      debutYear: 2030, // debuted THIS year — possible only because the counter is exact
    });
    expect(transferCareerBasho(r, 2030)).toBeGreaterThanOrEqual(6);
  });

  it("league-wide active-listing cap 12 is enforced exactly — 13th rejected", () => {
    const r = createRikishiFixture("r_new", {
      heyaId: "heya_a",
      rank: "maegashira",
      careerBashoCount: 10,
      agency: { satisfaction: 30, restlessness: 60, loyaltyBand: "discontent", deniedCount: 0 },
    });
    const world = assembleWorld(r);
    const market = emptyMarket();
    for (let i = 0; i < 12; i++) {
      market.listings.push({
        listingId: `transfer:r_x${i}:1`,
        rikishiId: `r_x${i}`,
        sellingHeyaId: "heya_b",
        state: "attracting",
        listedWeek: 1,
        listedYear: 2030,
        askingPriceYen: 1_000_000,
        expiresWeek: 13,
        consentRequired: false,
        foreignSlotConsumer: false,
        interestedHeyaIds: [],
        offers: [],
      });
    }
    const res = createTransferListing(world, r.id, market, { consentPreGranted: true });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toMatch(/cap|12/i);
  });

  it("terminal-state listings (completed/withdrawn/expired) do not count against the cap", () => {
    const r = createRikishiFixture("r_new", {
      heyaId: "heya_a",
      rank: "maegashira",
      careerBashoCount: 10,
      agency: { satisfaction: 30, restlessness: 60, loyaltyBand: "discontent", deniedCount: 0 },
    });
    const world = assembleWorld(r);
    const market = emptyMarket();
    for (let i = 0; i < 12; i++) {
      market.listings.push({
        listingId: `transfer:r_x${i}:1`,
        rikishiId: `r_x${i}`,
        sellingHeyaId: "heya_b",
        state: i % 3 === 0 ? "completed" : i % 3 === 1 ? "withdrawn" : "expired",
        listedWeek: 1,
        listedYear: 2030,
        askingPriceYen: 1_000_000,
        expiresWeek: 13,
        consentRequired: false,
        foreignSlotConsumer: false,
        interestedHeyaIds: [],
        offers: [],
      });
    }
    const res = createTransferListing(world, r.id, market, { consentPreGranted: true });
    expect(res.ok).toBe(true);
  });
});

describe("consent rules (C10.1)", () => {
  it("satisfaction 40 boundary — refuse chance is exactly 0, creation always succeeds even without pre-granted consent", () => {
    const r = createRikishiFixture("r1", {
      heyaId: "heya_a",
      rank: "maegashira",
      careerBashoCount: 10,
      agency: { satisfaction: 40, restlessness: 20, loyaltyBand: "wavering", deniedCount: 0 },
    });
    const world = assembleWorld(r);
    const res = createTransferListing(world, r.id, emptyMarket(), { consentPreGranted: false });
    expect(res.ok).toBe(true);
  });

  it("satisfaction 100 — refusal certain: no listing, restlessness +15 delta surfaced", () => {
    const r = createRikishiFixture("r1", {
      heyaId: "heya_a",
      rank: "maegashira",
      careerBashoCount: 10,
      agency: { satisfaction: 100, restlessness: 20, loyaltyBand: "loyal", deniedCount: 0 },
    });
    const world = assembleWorld(r);
    const res = createTransferListing(world, r.id, emptyMarket(), { consentPreGranted: false });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toMatch(/consent|refus/i);
      expect(res.consentRefusalRestlessnessDelta).toBe(15);
    }
  });

  it("the seeded refusal roll is deterministic — same world, same answer across repeated evaluation", () => {
    const r = createRikishiFixture("r1", {
      heyaId: "heya_a",
      rank: "maegashira",
      careerBashoCount: 10,
      agency: { satisfaction: 70, restlessness: 20, loyaltyBand: "wavering", deniedCount: 0 },
    });
    const worldA = assembleWorld(r);
    const worldB = assembleWorld(r);
    const resA = createTransferListing(worldA, r.id, emptyMarket(), { consentPreGranted: false });
    const resB = createTransferListing(worldB, r.id, emptyMarket(), { consentPreGranted: false });
    expect(resA.ok).toBe(resB.ok);
  });

  it("pre-granted consent (agency conversion) never rolls — even satisfaction-100 rikishi who ASKED to leave list cleanly", () => {
    const r = createRikishiFixture("r1", {
      heyaId: "heya_a",
      rank: "maegashira",
      careerBashoCount: 10,
      agency: { satisfaction: 100, restlessness: 20, loyaltyBand: "loyal", deniedCount: 0 },
    });
    const world = assembleWorld(r);
    const res = createTransferListing(world, r.id, emptyMarket(), { consentPreGranted: true });
    expect(res.ok).toBe(true);
  });

  it("satisfaction 39 does NOT require consent — boundary exact", () => {
    const r = createRikishiFixture("r1", {
      heyaId: "heya_a",
      rank: "maegashira",
      careerBashoCount: 10,
      agency: { satisfaction: 39, restlessness: 20, loyaltyBand: "wavering", deniedCount: 0 },
    });
    const world = assembleWorld(r);
    // consentGranted false irrelevant — consent not required at all.
    const res = createTransferListing(world, r.id, emptyMarket(), { consentPreGranted: false });
    expect(res.ok).toBe(true);
  });

  it("content rikishi who consent ARE listed — consentRequired denormalized true", () => {
    const r = createRikishiFixture("r1", {
      heyaId: "heya_a",
      rank: "maegashira",
      careerBashoCount: 10,
      agency: { satisfaction: 65, restlessness: 10, loyaltyBand: "loyal", deniedCount: 0 },
    });
    const world = assembleWorld(r);
    const res = createTransferListing(world, r.id, emptyMarket(), { consentPreGranted: true });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.listing.consentRequired).toBe(true);
      expect(res.listing.listingId).toBe(`transfer:r1:10`);
      expect(res.listing.expiresWeek).toBe(22); // listedWeek 10 + 12
      expect(res.listing.state).toBe("listed");
    }
  });
});

describe("transfer window (C10.2)", () => {
  it("window is closed during active_basho — completions never execute days 1–15", () => {
    const world = createWorldFixture({ cyclePhase: "active_basho" });
    expect(isTransferWindowOpen(world)).toBe(false);
  });

  it("window is open in interim / post_basho / pre_basho / banzuke_reveal", () => {
    for (const phase of ["interim", "post_basho", "pre_basho", "banzuke_reveal"] as const) {
      const world = createWorldFixture({ cyclePhase: phase });
      expect(isTransferWindowOpen(world)).toBe(true);
    }
  });
});

describe("evaluateSellerAcceptance — exact boundary arithmetic (signoff amendment 2026-12-27)", () => {
  const ASKING = 10_000_000;

  function acceptance(loyaltyBand: "loyal" | "wavering" | "restless" | "discontent", distressed: boolean, offerYen: number) {
    return evaluateSellerAcceptance({
      askingPriceYen: ASKING,
      offerYen,
      rikishiLoyaltyBand: loyaltyBand,
      sellerRunwayDistressed: distressed,
    });
  }

  it("loyal rikishi — ratio 0.9 − 0.2×1.0 = 0.70 — offer at exactly 70% accepts", () => {
    expect(acceptance("loyal", false, 7_000_000)).toBe(true);
    expect(acceptance("loyal", false, 6_999_999)).toBe(false);
  });

  it("wavering — ratio 0.80 — boundary exact", () => {
    expect(acceptance("wavering", false, 8_000_000)).toBe(true);
    expect(acceptance("wavering", false, 7_999_999)).toBe(false);
  });

  it("restless — ratio 0.85 — boundary exact", () => {
    expect(acceptance("restless", false, 8_500_000)).toBe(true);
    expect(acceptance("restless", false, 8_499_999)).toBe(false);
  });

  it("discontent — ratio 0.90 — boundary exact", () => {
    expect(acceptance("discontent", false, 9_000_000)).toBe(true);
    expect(acceptance("discontent", false, 8_999_999)).toBe(false);
  });

  it("distressed discontent — 0.9 − 0 − 0.15 = 0.75 — the discount never hits the 0.7 floor here", () => {
    expect(acceptance("discontent", true, 7_500_000)).toBe(true);
    expect(acceptance("discontent", true, 7_499_999)).toBe(false);
  });

  it("distressed loyal — raw 0.55 clamps to 0.6 but the 70% floor dominates → effective 0.70", () => {
    expect(acceptance("loyal", true, 7_000_000)).toBe(true);
    expect(acceptance("loyal", true, 6_999_999)).toBe(false);
  });

  it("distressed wavering — raw 0.65 → floor dominates → effective 0.70 exactly", () => {
    expect(acceptance("wavering", true, 7_000_000)).toBe(true);
    expect(acceptance("wavering", true, 6_999_999)).toBe(false);
  });

  it("offers below 70% of asking can NEVER agree regardless of ratio — the hard floor", () => {
    // Even a distressed seller of a discontent rikishi cannot accept 69.99%.
    expect(acceptance("discontent", true, 6_999_999)).toBe(false);
  });

  it("full asking price always accepts in every band", () => {
    for (const band of ["loyal", "wavering", "restless", "discontent"] as const) {
      expect(acceptance(band, false, 10_000_000)).toBe(true);
      expect(acceptance(band, true, 10_000_000)).toBe(true);
    }
  });
});
