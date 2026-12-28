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
import {
  projectListableRikishi,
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

  /** Own roster members eligible to list — computed in the projection layer
   *  (the engine boundary); mirrors the state machine's hard gates so the UI
   *  never offers an action that always fails. The worker revalidates
   *  regardless; this is honest-surfacing, not authorization. */
  const listableRikishi = useMemo(
    () => (world && playerHeya ? projectListableRikishi(world, playerHeya.id) : []),
    [world, playerHeya]
  );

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
