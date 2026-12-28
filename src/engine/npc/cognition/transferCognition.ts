/**
 * NPC transfer cognition (C10 — L4B).
 *
 * Three evaluation channels, all trait-derived and mechanistic:
 *
 * 1. **Buyer interest** — scan the active market, evaluate utility per the
 *    heya's trait-derived roster-target band (L4A policy profile), pick the
 *    best positive-utility listing, shape the sealed offer by ambition.
 *    Foreign blocking quirks bar foreign purchases exactly as in the auction.
 *
 * 2. **Proactive listing** — distressed stables liquidate expendable talent;
 *    deeply discontent rikishi on thin-margin rosters get shopped. Consent
 *    rules apply exactly (satisfaction ≥ 40 requires consent — NPCs only
 *    proactively list when consent is not required or already pointless).
 *
 * 3. **Cold-feet withdrawal** — a granted seek_transfer converts at the
 *    weekly review UNLESS the manager reconsiders. Reconsideration is
 *    trait-shaped: loyal/star-valuing managers block the departure of
 *    roster-critical rikishi; welfare-sensitive managers honor their grant.
 */
import type { Id } from "@/engine/types/common";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";
import {
  evaluateTransferInterest,
  isTransferWindowOpen,
  transferCareerBasho,
} from "@/engine/transfers/stateMachine";
import { foreignSlotOccupied } from "@/engine/npc/ForeignSlotPolicy";
import { FOREIGN_BID_BLOCKING_QUIRKS } from "@/constants/engine/recruitment";
import { TRANSFER_BUYER_CAPACITY_FRACTION, TRANSFER_MIN_CAREER_BASHO } from "@/constants/engine/transfers";
import { clamp } from "@/engine/utils/math";

export interface TransferCognitionInput {
  world: WorldState;
  heya: Heya;
  oyakata: Oyakata;
  discretionaryCapacityYen: number;
  rosterTargetLo: number;
  rosterTargetHi: number;
  /** Seller runway distress flag — shared finance-assessment derivation. */
  runwayDistressed: boolean;
}

export interface TransferBuyerEvaluation {
  listingId: string;
  rikishiId: Id;
  amountYen: number;
  utility: number;
  costYen: number;
}

const ACTIVE_MARKET_STATES: ReadonlySet<string> = new Set(["listed", "attracting", "negotiating"]);

/**
 * Evaluate buyer interest across the active market. Returns the single
 * best positive-utility target — attention scarcity means a stable pursues
 * at most one listing per weekly review.
 */
export function evaluateTransferBuyerInterest(
  input: TransferCognitionInput
): TransferBuyerEvaluation | null {
  const { world, heya, oyakata } = input;
  if (!isTransferWindowOpen(world)) return null;
  const market = world.economy?.transferMarket;
  if (!market) return null;

  const blocksForeign = FOREIGN_BID_BLOCKING_QUIRKS.some((q) => oyakata.quirks?.includes(q));
  const rosterSize = (heya.rikishiIds ?? []).length;

  let best: TransferBuyerEvaluation | null = null;
  for (const listing of market.listings) {
    if (!ACTIVE_MARKET_STATES.has(listing.state)) continue;
    if (listing.state !== "attracting" && listing.state !== "negotiating") continue;
    if (listing.sellingHeyaId === heya.id) continue;
    if (listing.interestedHeyaIds.includes(heya.id)) continue; // already pursuing
    const rikishi = world.rikishi.get(listing.rikishiId);
    if (!rikishi) continue;
    if (blocksForeign && rikishi.nationality !== "Japan") continue;

    const res = evaluateTransferInterest({
      rikishi,
      askingPriceYen: listing.askingPriceYen,
      rosterSize,
      rosterTargetLo: input.rosterTargetLo,
      rosterTargetHi: input.rosterTargetHi,
      discretionaryCapacityYen: input.discretionaryCapacityYen,
      // Own-slot occupancy is exact own-stable knowledge — no fog dimension.
      // The hard gate revalidates at offer registration regardless; evaluating
      // honestly keeps attention off inventory the stable cannot sign.
      foreignSlotOpen: rikishi.nationality === "Japan" || !foreignSlotOccupied(world, heya.id),
      currentYear: world.year,
    });
    if (!res.interested) continue;
    if (best !== null && res.utility <= best.utility) continue;

    // Sealed single-round offer — ambition shapes how close to asking the
    // stable bids; strong utility pushes toward asking to secure the signature.
    const riskTolerance = oyakata.traits?.riskTolerance ?? 0.5;
    const bidFraction = clamp(0.75 + 0.2 * riskTolerance + (res.utility > 1.5 ? 0.05 : 0), 0.7, 1.0);
    const amountYen = Math.min(
      Math.floor(listing.askingPriceYen * bidFraction),
      Math.floor(input.discretionaryCapacityYen * TRANSFER_BUYER_CAPACITY_FRACTION),
      listing.askingPriceYen
    );
    if (amountYen <= 0) continue;
    best = {
      listingId: listing.listingId,
      rikishiId: rikishi.id,
      amountYen,
      utility: res.utility,
      costYen: amountYen,
    };
  }
  return best;
}

/**
 * Evaluate proactive listing — v1 conservative scope:
 * (a) distressed asset liquidation: runway critical/desperate AND an
 *     expendable rikishi of meaningful market value exists;
 * (b) miserable-rikishi shopping: deeply discontent (satisfaction < 40 —
 *     consent not required) AND the manager is not compassionate enough to
 *     simply endure them.
 * Returns the rikishi to list, or null.
 */
export function evaluateProactiveListing(input: TransferCognitionInput): Id | null {
  const { world, heya, oyakata } = input;
  const market = world.economy?.transferMarket;
  const activeCount = (market?.listings ?? []).filter((l) =>
    ["listed", "attracting", "negotiating", "agreed"].includes(l.state)
  ).length;
  if (activeCount >= 12) return null;

  const roster = (heya.rikishiIds ?? [])
    .map((id) => world.rikishi.get(id))
    .filter((r): r is Rikishi => !!r && !r.isRetired);

  // Already-listed rikishi never double-list.
  const listedIds = new Set(
    (market?.listings ?? [])
      .filter((l) => ["listed", "attracting", "negotiating", "agreed"].includes(l.state))
      .map((l) => l.rikishiId)
  );

  const listable = roster.filter(
    (r) =>
      !listedIds.has(r.id) &&
      r.rank !== "yokozuna" &&
      transferCareerBasho(r, world.year) >= TRANSFER_MIN_CAREER_BASHO &&
      (r.agency?.satisfaction ?? 50) < 40 // consent never required — proactive listings of content rikishi are out of v1 scope
  );
  if (listable.length === 0) return null;

  const welfareSensitivity = oyakata.traits?.welfareSensitivity ?? 0.5;

  if (input.runwayDistressed) {
    // Asset liquidation — shop the most valuable expendable rikishi. Sekitori
    // are the only meaningful assets; veterans go first (lowest future value
    // to the stable, still marketable).
    const sekitori = listable
      .filter((r) => r.division === "makuuchi" || r.division === "juryo")
      .sort((a, b) => b.birthYear - a.birthYear); // older first
    if (sekitori.length > 0) return sekitori[0].id;
  }

  // Miserable-rikishi shopping — the hard-hearted manager moves malcontents
  // along rather than enduring the restlessness drag. Welfare-sensitive
  // managers (≥ 0.6) endure them instead.
  if (welfareSensitivity < 0.6) {
    const miserable = listable
      .filter((r) => (r.agency?.restlessness ?? 0) >= 60)
      .sort((a, b) => (b.agency?.restlessness ?? 0) - (a.agency?.restlessness ?? 0));
    if (miserable.length > 0) return miserable[0].id;
  }
  return null;
}

/**
 * Evaluate cold-feet withdrawal — the granted seek_transfer is about to
 * convert into a listing at this weekly review. The manager reconsiders
 * when the departing rikishi is roster-critical AND the manager's makeup
 * is the reconsidering kind. Compassionate managers honor their grants;
 * the ambitious and implacable block departures of rikishi they still need.
 *
 * Returns the rikishiId to withdraw (clearing the pending conversion at
 * the contract's cost), or null — conversion proceeds.
 */
export function evaluateColdFeetWithdrawal(input: TransferCognitionInput): Id | null {
  const { world, heya, oyakata } = input;
  const welfareSensitivity = oyakata.traits?.welfareSensitivity ?? 0.5;
  const loyalty = oyakata.traits?.loyalty ?? 0.5;
  const starBias = oyakata.traits?.starBias ?? 0.5;

  const pending = (heya.rikishiIds ?? [])
    .map((id) => world.rikishi.get(id))
    .filter((r): r is Rikishi => !!r && !!r.transferListed);
  if (pending.length === 0) return null;

  const rosterSize = (heya.rikishiIds ?? []).length;
  for (const r of pending) {
    const sekitori = r.division === "makuuchi" || r.division === "juryo";
    const rosterCritical = sekitori || rosterSize <= input.rosterTargetLo;
    if (!rosterCritical) continue;
    // Reconsideration pressure — loyalty and star-valuation pull toward
    // blocking the departure; welfare sensitivity pulls toward honoring the
    // grant the manager already made. Exact: block when the composite
    // pressure clears 0.45.
    const pressure =
      loyalty * 0.5 +
      (sekitori ? starBias * 0.3 : 0) -
      welfareSensitivity * 0.4 +
      (rosterSize <= input.rosterTargetLo ? 0.15 : 0);
    if (pressure >= 0.45) return r.id;
  }
  return null;
}
