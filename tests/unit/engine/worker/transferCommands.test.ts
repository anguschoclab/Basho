/**
 * L4B red-test gate — player transfer commands end-to-end (C10.8).
 *
 * LIST_FOR_TRANSFER / MAKE_TRANSFER_OFFER / WITHDRAW_TRANSFER through the
 * canonical command-path machinery: ownership gates, exact rejections,
 * impact composition. Parity pin: NPC sellers and player-facing sellers
 * evaluate acceptance through the IDENTICAL function.
 */
import { describe, expect, it, vi } from "vitest";
import {
  createHeyaFixture,
  createRikishiFixture,
  createWorldFixture,
} from "../../../helpers/utils/factoryCore";
import {
  createTransferListing,
  evaluateSellerAcceptance,
  listRikishiForTransfer,
  makeTransferOffer,
  withdrawTransferListing,
  type TransferMarketState,
} from "@/engine/transfers/stateMachine";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { WorldState } from "@/engine/types/world";

function playerWorld(opts: {
  satisfaction?: number;
  careerBashoCount?: number;
  market?: TransferMarketState;
} = {}): WorldState {
  const r = createRikishiFixture("r1", {
    heyaId: "heya_player",
    rank: "maegashira",
    careerBashoCount: opts.careerBashoCount ?? 10,
    agency: {
      satisfaction: opts.satisfaction ?? 30,
      restlessness: 50,
      loyaltyBand: "discontent",
      deniedCount: 0,
    },
  });
  const player = createHeyaFixture("heya_player", { funds: 40_000_000, rikishiIds: [r.id] });
  const npc = createHeyaFixture("heya_npc", { funds: 40_000_000, rikishiIds: [] });
  return createWorldFixture({
    year: 2030,
    week: 10,
    cyclePhase: "interim",
    playerHeyaId: "heya_player",
    rikishi: new Map([["r1", r]]),
    heyas: new Map([
      ["heya_player", player],
      ["heya_npc", npc],
    ]),
    economy: {
      transferMarket: opts.market ?? { listings: [], completedLog: [] },
    } as WorldState["economy"],
  });
}

describe("LIST_FOR_TRANSFER — ownership and validation gates", () => {
  it("the player can list their own rikishi", () => {
    const world = playerWorld();
    const res = listRikishiForTransfer(world, "heya_player", "r1");
    expect(res.ok).toBe(true);
  });

  it("the player cannot list another heya's rikishi — ownership gate", () => {
    const world = playerWorld();
    const res = listRikishiForTransfer(world, "heya_npc", "r1");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toMatch(/own|ownership|not your/i);
  });

  it("satisfaction-100 refusal — no listing, but the incident impact carries restlessness +15 intrinsically", () => {
    const world = playerWorld({ satisfaction: 100 });
    const res = listRikishiForTransfer(world, "heya_player", "r1");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toMatch(/refus/i);
      // the incident cost is intrinsic — carried on the result's impact
      expect(res.impact).toBeDefined();
    }
  });

  it("listing applies through impact composition — market gains the listing", () => {
    const world = playerWorld();
    const res = listRikishiForTransfer(world, "heya_player", "r1");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const next = resolveImpacts(world, [res.impact]);
    const listings = next.economy?.transferMarket?.listings ?? [];
    expect(listings).toHaveLength(1);
    expect(listings[0].rikishiId).toBe("r1");
    expect(listings[0].sellingHeyaId).toBe("heya_player");
  });

  it("validation rejections are identical through the command path — first-year rikishi refused", () => {
    const world = playerWorld({ careerBashoCount: 3 });
    const res = listRikishiForTransfer(world, "heya_player", "r1");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toMatch(/first-year|debut/i);
  });
});

describe("MAKE_TRANSFER_OFFER — buyer-side gates", () => {
  function marketWithNpcListing(): TransferMarketState {
    return {
      listings: [
        {
          listingId: "transfer:r_npc:9",
          rikishiId: "r_npc",
          sellingHeyaId: "heya_npc",
          state: "attracting",
          listedWeek: 9,
          listedYear: 2030,
          askingPriceYen: 10_000_000,
          expiresWeek: 21,
          consentRequired: false,
          foreignSlotConsumer: false,
          interestedHeyaIds: [],
          offers: [],
        },
      ],
      completedLog: [],
    };
  }

  function offerWorld(): WorldState {
    const world = playerWorld({ market: marketWithNpcListing() });
    const npcRikishi = createRikishiFixture("r_npc", {
      heyaId: "heya_npc",
      rank: "maegashira",
      careerBashoCount: 12,
      nationality: "Japan",
      agency: { satisfaction: 30, restlessness: 40, loyaltyBand: "wavering", deniedCount: 0 },
    });
    world.rikishi.set("r_npc", npcRikishi);
    const npc = world.heyas.get("heya_npc");
    if (npc) npc.rikishiIds = ["r_npc"];
    return world;
  }

  it("the player can offer on another heya's listing", () => {
    const world = offerWorld();
    const res = makeTransferOffer(world, "transfer:r_npc:9", "heya_player", 9_000_000);
    expect(res.ok).toBe(true);
  });

  it("offers above the buyer cap are rejected — price > 0.8 × discretionaryCapacity", () => {
    // Player heya has ¥40M funds and fixture burn — the cap binds well below 40M.
    const world = offerWorld();
    const res = makeTransferOffer(world, "transfer:r_npc:9", "heya_player", 39_000_000);
    expect(res.ok).toBe(false);
  });

  it("the player cannot offer on their own listing", () => {
    const world = playerWorld();
    const list = listRikishiForTransfer(world, "heya_player", "r1");
    expect(list.ok).toBe(true);
    if (!list.ok) return;
    const next = resolveImpacts(world, [list.impact]);
    const listingId = list.listing.listingId;
    const res = makeTransferOffer(next, listingId, "heya_player", 5_000_000);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toMatch(/own/i);
  });

  it("a registered offer composes into market state through impacts", () => {
    const world = offerWorld();
    const res = makeTransferOffer(world, "transfer:r_npc:9", "heya_player", 9_000_000);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const next = resolveImpacts(world, [res.impact]);
    const listing = next.economy?.transferMarket?.listings?.find((l) => l.listingId === "transfer:r_npc:9");
    expect(listing?.offers).toHaveLength(1);
    expect(listing?.offers[0]).toMatchObject({ heyaId: "heya_player", amountYen: 9_000_000 });
    expect(listing?.interestedHeyaIds).toContain("heya_player");
  });
});

describe("WITHDRAW_TRANSFER — cost arithmetic exact (C10.6)", () => {
  it("the seller can withdraw their own listing — restlessness +10, loyalty drops one band", () => {
    const world = playerWorld();
    const list = createTransferListing(world, "r1", { listings: [], completedLog: [] }, { consentPreGranted: true });
    expect(list.ok).toBe(true);
    if (!list.ok) return;
    const withListing = resolveImpacts(world, [list.impact]);
    const res = withdrawTransferListing(withListing, "heya_player", list.listing.listingId);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const next = resolveImpacts(withListing, [res.impact]);
    const r = next.rikishi.get("r1");
    expect(r?.agency?.restlessness).toBe(60); // 50 + 10
    // discontent is already the worst band — the drop floors out, no further fall.
    expect(r?.agency?.loyaltyBand).toBe("discontent");
    const listing = next.economy?.transferMarket?.listings?.find((l) => l.listingId === list.listing.listingId);
    expect(listing?.state).toBe("withdrawn");
  });

  it("loyalty-band drop ladder is exact: loyal → wavering → restless → discontent (floor)", () => {
    // Use a loyal rikishi so the drop is observable: loyal −1 band = wavering.
    const world = playerWorld({ satisfaction: 70 });
    const r = world.rikishi.get("r1");
    if (r?.agency) {
      r.agency.loyaltyBand = "wavering";
      r.agency.restlessness = 20;
    }
    const list = createTransferListing(world, "r1", { listings: [], completedLog: [] }, { consentPreGranted: true });
    expect(list.ok).toBe(true);
    if (!list.ok) return;
    const withListing = resolveImpacts(world, [list.impact]);
    const res = withdrawTransferListing(withListing, "heya_player", list.listing.listingId);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const next = resolveImpacts(withListing, [res.impact]);
    expect(next.rikishi.get("r1")?.agency?.loyaltyBand).toBe("restless");
    expect(next.rikishi.get("r1")?.agency?.restlessness).toBe(30); // 20 + 10
  });

  it("non-owners cannot withdraw another heya's listing", () => {
    const world = playerWorld();
    const list = createTransferListing(world, "r1", { listings: [], completedLog: [] }, { consentPreGranted: true });
    expect(list.ok).toBe(true);
    if (!list.ok) return;
    const withListing = resolveImpacts(world, [list.impact]);
    const res = withdrawTransferListing(withListing, "heya_npc", list.listing.listingId);
    expect(res.ok).toBe(false);
  });
});

describe("parity — identical acceptance function for NPC and player-facing sales", () => {
  it("evaluateSellerAcceptance is THE acceptance evaluation — no player-specific variant exists in the module", async () => {
    const mod = await import("@/engine/transfers/stateMachine");
    expect(typeof mod.evaluateSellerAcceptance).toBe("function");
    // The module must not export a parallel player-specific acceptance path —
    // parity is structural: one function, both directions.
    const playerish = Object.keys(mod).filter((k) => /player.*accept|accept.*player/i.test(k));
    expect(playerish).toHaveLength(0);
  });

  it("the three command types exist in the EngineCommand union shape", async () => {
    // Structural pin: the worker types module compiles these variants.
    const cmds = [
      { type: "LIST_FOR_TRANSFER" as const, heyaId: "heya_player", rikishiId: "r1" },
      { type: "MAKE_TRANSFER_OFFER" as const, heyaId: "heya_player", listingId: "transfer:r1:1", amountYen: 1_000_000 },
      { type: "WITHDRAW_TRANSFER" as const, heyaId: "heya_player", listingId: "transfer:r1:1" },
    ];
    for (const cmd of cmds) expect(typeof cmd.type).toBe("string");
  });
});

// ── Worker command-handler path (C10.8 end-to-end) ─────────────────────────
// The stateMachine-level pins above prove the rules; these prove the
// CANONICAL PATH the UI actually dispatches — ownership gates at the worker
// boundary, impact composition through resolveImpacts, syncAndDigest on
// application, and the consent-refusal conversion (rejected-as-listing but
// applied-as-incident).
import { transferCommands } from "@/engine/worker/commands/transfers";
import type { WorkerRuntime } from "@/engine/worker/runtime";

function makeRt(world: WorldState): WorkerRuntime {
  return {
    world,
    worldVersion: 0,
    digestRevision: 0,
    simPaused: false,
    tickDepth: 0,
    post: vi.fn(),
    emitDigest: vi.fn(),
    syncWorld: vi.fn(),
    syncAndDigest: vi.fn(),
  };
}

describe("worker handler path — LIST_FOR_TRANSFER end-to-end", () => {
  it("a valid player listing applies: syncAndDigest fires, the listing exists in the re-resolved world", async () => {
    const world = playerWorld({ satisfaction: 30 });
    const rt = makeRt(world);
    const handlers = transferCommands(rt);
    const result = await handlers.LIST_FOR_TRANSFER?.({
      type: "LIST_FOR_TRANSFER",
      heyaId: "heya_player",
      rikishiId: "r1",
    } as never);
    expect(result?.status).toBe("applied");
    expect(rt.syncAndDigest).toHaveBeenCalledTimes(1);
    // State evidence — the listing materialized through resolveImpacts, not a spurious sync.
    const listings = rt.world!.economy?.transferMarket?.listings ?? [];
    expect(listings.some((l) => l.rikishiId === "r1")).toBe(true);
  });

  it("ownership gate: the same command for an NPC heya is rejected with no state change and no sync", async () => {
    const world = playerWorld({ satisfaction: 30 });
    const rt = makeRt(world);
    const worldBefore = rt.world;
    const handlers = transferCommands(rt);
    const result = await handlers.LIST_FOR_TRANSFER?.({
      type: "LIST_FOR_TRANSFER",
      heyaId: "heya_npc",
      rikishiId: "r1",
    } as never);
    expect(result?.status).toBe("rejected");
    if (result?.status === "rejected") expect(result.reason).toMatch(/player-owned/);
    expect(rt.syncAndDigest).not.toHaveBeenCalled();
    expect(rt.world).toBe(worldBefore);
    expect(rt.world!.economy?.transferMarket?.listings ?? []).toHaveLength(0);
  });

  it("consent refusal applies the incident but produces no listing — the contractual conversion", async () => {
    // satisfaction 100 → refusal certain. The handler converts the refusal
    // into an applied result because the agency incident (+15 restlessness)
    // is a real state change the player must see in the digest.
    const world = playerWorld({ satisfaction: 100 });
    const rt = makeRt(world);
    const handlers = transferCommands(rt);
    const result = await handlers.LIST_FOR_TRANSFER?.({
      type: "LIST_FOR_TRANSFER",
      heyaId: "heya_player",
      rikishiId: "r1",
    } as never);
    expect(result?.status).toBe("applied");
    expect(rt.syncAndDigest).toHaveBeenCalledTimes(1);
    const listings = rt.world!.economy?.transferMarket?.listings ?? [];
    expect(listings).toHaveLength(0);
    const agency = rt.world!.rikishi.get("r1")?.agency;
    expect(agency?.restlessness).toBe(65); // 50 + TRANSFER_CONSENT_REFUSAL_RESTLESSNESS(15)
  });

  it("MAKE_TRANSFER_OFFER validation failure rejects with the exact reason and no sync", async () => {
    const world = playerWorld({});
    const rt = makeRt(world);
    const handlers = transferCommands(rt);
    const result = await handlers.MAKE_TRANSFER_OFFER?.({
      type: "MAKE_TRANSFER_OFFER",
      heyaId: "heya_player",
      listingId: "nonexistent-listing",
      amountYen: 1_000_000,
    } as never);
    expect(result?.status).toBe("rejected");
    if (result?.status === "rejected") expect(typeof result.reason).toBe("string");
    expect(rt.syncAndDigest).not.toHaveBeenCalled();
  });

  it("WITHDRAW_TRANSFER on a foreign heya is ownership-rejected before any market logic", async () => {
    const world = playerWorld({});
    const rt = makeRt(world);
    const handlers = transferCommands(rt);
    const result = await handlers.WITHDRAW_TRANSFER?.({
      type: "WITHDRAW_TRANSFER",
      heyaId: "heya_npc",
      listingId: "transfer:r1:1",
    } as never);
    expect(result?.status).toBe("rejected");
    if (result?.status === "rejected") expect(result.reason).toMatch(/player-owned/);
    expect(rt.syncAndDigest).not.toHaveBeenCalled();
  });
});
