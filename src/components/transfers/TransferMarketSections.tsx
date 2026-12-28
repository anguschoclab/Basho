/**
 * TransferMarketSections.tsx
 *
 * Tab sections for the transfer market — marketplace rows with offer
 * affordances, own outgoing listings with withdrawal, and own roster
 * members eligible for listing. All rows consume the fog-shaped projection
 * only; banded asking labels render for outside viewers, exact terms only
 * for parties.
 */

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { RikishiLink } from "@/components/shared/RikishiEntityLink";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TransferListingProjection } from "@/presenters/projections/transferMarketProjections";
import type { useTransferMarket } from "@/hooks/useTransferMarket";
import { formatYen } from "@/lib/engineUtils";

type Market = ReturnType<typeof useTransferMarket>;

function stateBadge(state: TransferListingProjection["state"]): { label: string; variant: "default" | "secondary" | "outline" } {
  switch (state) {
    case "listed":
      return { label: "New", variant: "secondary" };
    case "attracting":
      return { label: "Open", variant: "default" };
    case "negotiating":
      return { label: "Negotiating", variant: "default" };
    case "agreed":
      return { label: "Agreed", variant: "outline" };
    default:
      return { label: state, variant: "secondary" };
  }
}

function ListingRow({
  listing,
  market,
  showOfferBox,
}: {
  listing: TransferListingProjection;
  market: Market;
  showOfferBox: boolean;
}) {
  const [offerText, setOfferText] = useState("");
  const badge = stateBadge(listing.state);
  const offerYen = Number(offerText.replace(/[^0-9]/g, ""));

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-border px-3 py-2">
      <div className="min-w-[140px]">
        <p className="text-sm font-bold">{listing.shikona}</p>
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
          {listing.division} · {listing.rank}
        </p>
      </div>
      <div className="min-w-[110px]">
        <p className="text-xs text-muted-foreground">{listing.sellingHeyaName}</p>
      </div>
      <Badge variant={badge.variant}>{badge.label}</Badge>
      <div className="text-xs">
        {listing.askingPriceYen != null ? (
          <span className="font-mono font-bold">{formatYen(listing.askingPriceYen)}</span>
        ) : (
          <span className="italic text-muted-foreground">asking: {listing.askingBand}</span>
        )}
      </div>
      <div className="text-[10px] text-muted-foreground">
        {listing.weeksRemaining}w left · {listing.interestedCount} interested
      </div>
      {showOfferBox && !listing.viewerInterested && market.windowOpen && (
        <div className="ml-auto flex items-center gap-2">
          <Input
            className="h-7 w-28 text-xs"
            placeholder="Offer ¥"
            value={offerText}
            onChange={(e) => setOfferText(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={offerYen <= 0}
            onClick={() => market.handleMakeOffer(listing, offerYen)}
          >
            Offer
          </Button>
        </div>
      )}
      {listing.viewerInterested && (
        <span className="ml-auto text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Offer registered
        </span>
      )}
      {!market.windowOpen && showOfferBox && (
        <span className="ml-auto text-[10px] italic text-muted-foreground">Market paused during basho</span>
      )}
    </div>
  );
}

export function MarketplaceTab({ market }: { market: Market }) {
  if (market.marketListings.length === 0) {
    return (
      <p className="py-8 text-center text-sm italic text-muted-foreground">
        No rikishi are currently listed by other stables.
      </p>
    );
  }
  return (
    <div className="space-y-2">
      {market.marketListings.map((l) => (
        <ListingRow key={l.listingId} listing={l} market={market} showOfferBox />
      ))}
    </div>
  );
}

export function OwnListingsTab({ market }: { market: Market }) {
  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
          Active Listings
        </h3>
        {market.ownListings.length === 0 ? (
          <p className="text-sm italic text-muted-foreground">Your stable has nothing on the market.</p>
        ) : (
          market.ownListings.map((l) => (
            <div
              key={l.listingId}
              className="flex flex-wrap items-center gap-3 rounded-md border border-border px-3 py-2"
            >
              <div className="min-w-[140px]">
                <RikishiLink id={l.rikishiId} name={l.shikona} className="text-sm font-bold" />
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  {l.division} · {l.rank}
                </p>
              </div>
              <Badge variant={stateBadge(l.state).variant}>{stateBadge(l.state).label}</Badge>
              {l.askingPriceYen != null && (
                <span className="font-mono text-xs font-bold">{formatYen(l.askingPriceYen)}</span>
              )}
              <span className="text-[10px] text-muted-foreground">
                {l.weeksRemaining}w left · {l.interestedCount} interested
              </span>
              <Button
                size="sm"
                variant="outline"
                className="ml-auto"
                onClick={() => market.handleWithdraw(l)}
              >
                Withdraw
              </Button>
            </div>
          ))
        )}
        <p className="text-[10px] italic text-muted-foreground">
          Withdrawal is noticed — the rikishi's restlessness rises when the door closes.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
          Eligible to List
        </h3>
        {market.listableRikishi.length === 0 ? (
          <p className="text-sm italic text-muted-foreground">
            No roster members are currently eligible — yokozuna and first-year rikishi cannot be listed. Injured rikishi can be listed but cannot be purchased until they heal.
          </p>
        ) : (
          market.listableRikishi.map((r) => (
            <div
              key={r.rikishiId}
              className="flex flex-wrap items-center gap-3 rounded-md border border-border px-3 py-2"
            >
              <div className="min-w-[140px]">
                <RikishiLink id={r.rikishiId} name={r.shikona} className="text-sm font-bold" />
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  {r.division} · {r.rank}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="ml-auto"
                onClick={() => market.handleListForTransfer(r.rikishiId, r.shikona)}
              >
                List for Transfer
              </Button>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
