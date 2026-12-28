/**
 * useTransferMarket.ts
 *
 * TransferMarketPage derived data — the fog-appropriate projection, the
 * player's listable rikishi, and the three command dispatches. All
 * visibility shaping happens in the projection; the hook reads nothing
 * the projection does not expose.
 */

import { useMemo } from "react";
import { useGame } from "@/state/game/useGame";
import { useGameStore } from "@/state/stores/gameStore";
import { toast } from "sonner";
import { getPlayerHeya } from "@/presenters/reads";
import { transferCareerBasho } from "@/engine/transfers/stateMachine";
import { TRANSFER_MIN_CAREER_BASHO } from "@/constants/engine/transfers";
import {
  projectTransferMarket,
  type TransferListingProjection,
} from "@/presenters/projections/transferMarketProjections";

export function useTransferMarket() {
  const { state } = useGame();
  const world = state.world;
  const sendCommand = useGameStore((s) => s.sendCommand);

  const playerHeya = world ? (getPlayerHeya(world) ?? null) : null;
  const playerHeyaId = playerHeya?.id ?? "";
  const playerFunds = playerHeya?.funds ?? 0;

  const projection = useMemo(
    () => (world && playerHeyaId ? projectTransferMarket(world, playerHeyaId) : { listings: [] }),
    [world, playerHeyaId]
  );

  const marketListings = useMemo(
    () => projection.listings.filter((l) => !l.isOwnListing),
    [projection.listings]
  );
  const ownListings = useMemo(
    () => projection.listings.filter((l) => l.isOwnListing),
    [projection.listings]
  );

  /** Own roster members eligible to list — mirrors the state machine's hard
   *  gates so the UI never offers an action that always fails. The worker
   *  revalidates regardless; this is honest-surfacing, not authorization. */
  const listableRikishi = useMemo(() => {
    if (!world || !playerHeya) return [];
    const rows: Array<{ rikishiId: string; shikona: string; division: string; rank: string }> = [];
    for (const id of playerHeya.rikishiIds ?? []) {
      const r = world.rikishi.get(id);
      if (!r) continue;
      if (r.rank === "yokozuna") continue;
      if (transferCareerBasho(r, world.year) < TRANSFER_MIN_CAREER_BASHO) continue;
      // Exact own-stable lookup — no fog on own roster. The projection's
      // shikona is display-shaped, so identity matching goes through the
      // canonical market state by rikishi id.
      const activeListing = (world.economy?.transferMarket?.listings ?? []).some(
        (l) =>
          l.rikishiId === r.id &&
          l.state !== "completed" &&
          l.state !== "withdrawn" &&
          l.state !== "expired"
      );
      if (activeListing || r.transferListed) continue;
      rows.push({
        rikishiId: r.id,
        shikona: r.shikona ?? r.name ?? "Unknown",
        division: r.division,
        rank: r.rank,
      });
    }
    return rows;
  }, [world, playerHeya]);

  const windowOpen = world ? world.cyclePhase !== "active_basho" : false;

  function handleMakeOffer(listing: TransferListingProjection, amountYen: number) {
    if (!playerHeyaId) return;
    if (!Number.isFinite(amountYen) || amountYen <= 0) {
      toast.error("Enter a valid offer amount.");
      return;
    }
    sendCommand({ type: "MAKE_TRANSFER_OFFER", heyaId: playerHeyaId, listingId: listing.listingId, amountYen });
    toast.success(`Offer submitted for ${listing.shikona}.`);
  }

  function handleListForTransfer(rikishiId: string, shikona: string) {
    if (!playerHeyaId) return;
    sendCommand({ type: "LIST_FOR_TRANSFER", heyaId: playerHeyaId, rikishiId });
    toast.success(`${shikona} listed for transfer.`);
  }

  function handleWithdraw(listing: TransferListingProjection) {
    if (!playerHeyaId) return;
    sendCommand({ type: "WITHDRAW_TRANSFER", heyaId: playerHeyaId, listingId: listing.listingId });
    toast.success(`${listing.shikona} withdrawn from the market.`);
  }

  return {
    world,
    playerHeyaId,
    playerFunds,
    marketListings,
    ownListings,
    listableRikishi,
    windowOpen,
    handleMakeOffer,
    handleListForTransfer,
    handleWithdraw,
  };
}
