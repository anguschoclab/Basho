/**
 * Transfer market projections — fog-appropriate surfacing (C10.8).
 *
 * Rumor-tier visibility: state + asking BAND, never exact internals. Exact
 * asking price is visible only to the seller and to heyas with registered
 * interest (negotiation terms are open to parties). Seller internals —
 * runway, distress, funds, acceptance thresholds — never project at all.
 */
import type { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";
import type { TransferListingState } from "@/engine/transfers/stateMachine";

export interface TransferListingProjection {
  listingId: string;
  shikona: string;
  division: string;
  rank: string;
  sellingHeyaId: Id;
  sellingHeyaName: string;
  state: TransferListingState;
  /** Banded asking-price label — always present, safe at every visibility tier. */
  askingBand: string;
  /** Exact asking price — present only for the seller and registered-interested heyas. */
  askingPriceYen?: number;
  weeksRemaining: number;
  interestedCount: number;
  isOwnListing: boolean;
  viewerInterested: boolean;
}

export interface TransferMarketProjection {
  listings: TransferListingProjection[];
}

/** Banded asking-price labels — monotone in price, deliberately coarse. */
export function transferAskingBand(priceYen: number): string {
  if (priceYen < 3_000_000) return "modest";
  if (priceYen < 8_000_000) return "substantial";
  if (priceYen < 20_000_000) return "heavy";
  if (priceYen < 50_000_000) return "exceptional";
  return "record-level";
}

/**
 * Project the transfer market for a viewing heya. The projection is the
 * ONLY surface the UI and rumor events may read — engine internals never
 * cross this boundary unshaped.
 */
export function projectTransferMarket(world: WorldState, viewerHeyaId: Id): TransferMarketProjection {
  const market = world.economy?.transferMarket;
  if (!market) return { listings: [] };

  const rows: TransferListingProjection[] = [];
  for (const listing of market.listings) {
    if (listing.state === "completed" || listing.state === "withdrawn" || listing.state === "expired")
      continue;
    const rikishi = world.rikishi.get(listing.rikishiId);
    const seller = world.heyas.get(listing.sellingHeyaId);
    if (!rikishi || !seller) continue;

    const isOwnListing = listing.sellingHeyaId === viewerHeyaId;
    const viewerInterested = listing.interestedHeyaIds.includes(viewerHeyaId);
    const exactVisible = isOwnListing || viewerInterested;

    rows.push({
      listingId: listing.listingId,
      shikona: rikishi.shikona ?? rikishi.name ?? "Unknown",
      division: rikishi.division,
      rank: rikishi.rank,
      sellingHeyaId: listing.sellingHeyaId,
      sellingHeyaName: seller.name,
      state: listing.state,
      askingBand: transferAskingBand(listing.askingPriceYen),
      ...(exactVisible ? { askingPriceYen: listing.askingPriceYen } : {}),
      weeksRemaining: Math.max(0, listing.expiresWeek - world.week),
      interestedCount: listing.interestedHeyaIds.length,
      isOwnListing,
      viewerInterested,
    });
  }
  return { listings: rows };
}
