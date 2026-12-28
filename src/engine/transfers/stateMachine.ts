/**
 * Transfer market state machine (C10 contract — L4B).
 *
 * The full lifecycle: listing creation with exact validation, interest
 * registration and sealed offers, exact seller-acceptance arithmetic
 * (signoff amendment 2026-12-27), completion with exact money movement
 * through canonical ledger entries, withdrawal/expiry cost application,
 * and the weekly market advancement entry point.
 *
 * Buyer interest utility is implementation-designed within the contract's
 * component list (roster need, price pressure, foreign slot, loyalty/pipeline
 * fit) — exact arithmetic lives in src/constants/engine/transfers.ts.
 */
import type { Id } from "@/engine/types/common";
import type { Heya } from "@/engine/types/heya";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";
import type { RikishiLoyaltyBand } from "@/engine/npc/agency/types";
import { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import {
  TRANSFER_ACCEPT_BASE,
  TRANSFER_ACCEPT_CLAMP_HI,
  TRANSFER_ACCEPT_CLAMP_LO,
  TRANSFER_ACCEPT_DISTRESS_DISCOUNT,
  TRANSFER_ACCEPT_RELUCTANCE_WEIGHT,
  TRANSFER_ACTIVE_LISTING_CAP,
  TRANSFER_AGE_MULT_ELDER,
  TRANSFER_AGE_MULT_PRIME,
  TRANSFER_AGE_MULT_VETERAN,
  TRANSFER_AGE_MULT_YOUNG,
  TRANSFER_ASK_BASE_YEN,
  TRANSFER_BUYER_CAPACITY_FRACTION,
  TRANSFER_COMPLETION_RESTLESSNESS_RELIEF,
  TRANSFER_COMPLETION_SATISFACTION,
  TRANSFER_CONSENT_REFUSAL_RESTLESSNESS,
  TRANSFER_CONSENT_SATISFACTION_THRESHOLD,
  TRANSFER_DIVISION_VALUE,
  TRANSFER_EXPIRY_RESTLESSNESS,
  TRANSFER_INTEREST_CAP,
  TRANSFER_LISTING_LIFETIME_WEEKS,
  TRANSFER_LOYALTY_FIT,
  TRANSFER_MIN_CAREER_BASHO,
  TRANSFER_NEED_AT_HI_PLUS_ONE,
  TRANSFER_NEED_BELOW_LO,
  TRANSFER_NEED_WITHIN_BAND,
  TRANSFER_OFFER_FLOOR_FRACTION,
  TRANSFER_POTENTIAL_MULT,
  TRANSFER_PRICE_PRESSURE_WEIGHT,
  TRANSFER_RANK_MULT,
  TRANSFER_RANK_MULT_LOWER,
  TRANSFER_RELUCTANCE_BY_LOYALTY,
  TRANSFER_SIPHON_EXCLUSION_MARGIN,
  TRANSFER_WITHDRAW_RESTLESSNESS,
  TRANSFER_YEAR_CAP_INCOMING,
  TRANSFER_YEAR_CAP_OUTGOING,
} from "@/constants/engine/transfers";
import { countsAsForeignFromRikishi } from "@/engine/generation/talentPoolReads";
import { foreignSlotOccupied } from "@/engine/npc/ForeignSlotPolicy";
import { clamp } from "@/engine/utils/math";
import { rngForWorld } from "@/engine/core/rng";

// ── Types (C10 contract shape) ────────────────────────────────────────────

export type TransferListingState =
  | "listed"
  | "attracting"
  | "negotiating"
  | "agreed"
  | "completed"
  | "withdrawn"
  | "expired";

export interface TransferOffer {
  heyaId: Id;
  amountYen: number;
  week: number;
}

export interface TransferListing {
  listingId: string;
  rikishiId: Id;
  sellingHeyaId: Id;
  state: TransferListingState;
  listedWeek: number;
  listedYear: number;
  askingPriceYen: number;
  expiresWeek: number;
  consentRequired: boolean;
  foreignSlotConsumer: boolean;
  interestedHeyaIds: Id[];
  offers: TransferOffer[];
  agreedWithHeyaId?: Id;
  agreedPriceYen?: number;
}

export interface CompletedTransfer {
  rikishiId: Id;
  fromHeyaId: Id;
  toHeyaId: Id;
  priceYen: number;
  year: number;
  week: number;
}

export interface TransferMarketState {
  listings: TransferListing[];
  completedLog: CompletedTransfer[];
}

export type TransferPotentialBand = keyof typeof TRANSFER_POTENTIAL_MULT;

type ListingResult =
  | { ok: true; listing: TransferListing; impact: StateImpact }
  | { ok: false; reason: string; impact?: StateImpact; consentRefusalRestlessnessDelta?: number };

type OfferResult =
  | { ok: true; impact: StateImpact }
  | { ok: false; reason: string };

const ACTIVE_STATES: ReadonlySet<TransferListingState> = new Set([
  "listed",
  "attracting",
  "negotiating",
  "agreed",
]);

// ── Pure arithmetic ───────────────────────────────────────────────────────

function ageMultiplier(age: number): number {
  if (age < 23) return TRANSFER_AGE_MULT_YOUNG;
  if (age <= 27) return TRANSFER_AGE_MULT_PRIME;
  if (age <= 31) return TRANSFER_AGE_MULT_VETERAN;
  return TRANSFER_AGE_MULT_ELDER;
}

/**
 * Exact asking-price formula (C10.1):
 * base ¥2M × rankMult × ageMult × potentialBandMult.
 */
export function computeAskingPriceYen(
  rikishi: Pick<Rikishi, "rank" | "birthYear">,
  potentialBand: TransferPotentialBand,
  currentYear: number
): number {
  const rankMult = TRANSFER_RANK_MULT[rikishi.rank] ?? TRANSFER_RANK_MULT_LOWER;
  const age = currentYear - rikishi.birthYear;
  return Math.round(
    TRANSFER_ASK_BASE_YEN * rankMult * ageMultiplier(age) * TRANSFER_POTENTIAL_MULT[potentialBand]
  );
}

/** Transfer window: closed only during active_basho (C10.2 parenthetical — exact). */
export function isTransferWindowOpen(world: WorldState): boolean {
  return world.cyclePhase !== "active_basho";
}

/**
 * Exact seller-acceptance arithmetic (signoff amendment 2026-12-27):
 * acceptanceRatio = 0.9 − 0.2×sellerReluctance − 0.15 (when distressed),
 * clamped [0.6, 1.1]; effective acceptance requires
 * offer ≥ asking × max(0.7, acceptanceRatio).
 */
export function evaluateSellerAcceptance(input: {
  askingPriceYen: number;
  offerYen: number;
  rikishiLoyaltyBand: RikishiLoyaltyBand;
  sellerRunwayDistressed: boolean;
}): boolean {
  const reluctance = TRANSFER_RELUCTANCE_BY_LOYALTY[input.rikishiLoyaltyBand];
  const raw =
    TRANSFER_ACCEPT_BASE -
    TRANSFER_ACCEPT_RELUCTANCE_WEIGHT * reluctance -
    (input.sellerRunwayDistressed ? TRANSFER_ACCEPT_DISTRESS_DISCOUNT : 0);
  const ratio = clamp(raw, TRANSFER_ACCEPT_CLAMP_LO, TRANSFER_ACCEPT_CLAMP_HI);
  const effectiveThreshold = Math.max(TRANSFER_OFFER_FLOOR_FRACTION, ratio) * input.askingPriceYen;
  return input.offerYen >= effectiveThreshold;
}

// ── Buyer interest evaluation (C10.3) ─────────────────────────────────────

export interface TransferInterestInput {
  rikishi: Rikishi;
  askingPriceYen: number;
  rosterSize: number;
  rosterTargetLo: number;
  rosterTargetHi: number;
  discretionaryCapacityYen: number;
  foreignSlotOpen: boolean;
  currentYear: number;
  /** Reserved for style-affinity texture — v1 placeholder, not yet weighted. */
  heyaStyleAffinity?: number;
}

export interface TransferInterestResult {
  interested: boolean;
  utility: number;
  hardBlocked: boolean;
  maxOfferYen: number;
}

function needComponent(rosterSize: number, lo: number, hi: number): number {
  if (rosterSize >= hi + TRANSFER_SIPHON_EXCLUSION_MARGIN) return -10;
  if (rosterSize === hi + 1) return TRANSFER_NEED_AT_HI_PLUS_ONE;
  if (rosterSize < lo) return TRANSFER_NEED_BELOW_LO;
  return TRANSFER_NEED_WITHIN_BAND;
}

/**
 * Buyer interest — utility-gated with exact hard bars.
 *
 * The C10.3 buyer cap binds the OFFER price, not interest itself; interest
 * is implausible (hard-blocked) only when the buyer's maximum legal offer
 * cannot reach the negotiation floor: 0.8×capacity < 0.7×asking.
 */
export function evaluateTransferInterest(input: TransferInterestInput): TransferInterestResult {
  const maxOfferYen = Math.floor(input.discretionaryCapacityYen * TRANSFER_BUYER_CAPACITY_FRACTION);

  const foreignBlocked =
    !input.foreignSlotOpen && input.rikishi.nationality !== "Japan";
  const injuryBlocked = (input.rikishi.injuryWeeksRemaining ?? 0) > 0;
  const plausibilityBlocked =
    maxOfferYen < TRANSFER_OFFER_FLOOR_FRACTION * input.askingPriceYen;
  const hardBlocked = foreignBlocked || injuryBlocked || plausibilityBlocked;

  const age = input.currentYear - input.rikishi.birthYear;
  const divisionValue = TRANSFER_DIVISION_VALUE[input.rikishi.division] ?? 0.5;
  const value = divisionValue * ageMultiplier(age);
  const need = needComponent(input.rosterSize, input.rosterTargetLo, input.rosterTargetHi);
  const loyaltyFit = TRANSFER_LOYALTY_FIT[input.rikishi.agency?.loyaltyBand ?? "wavering"];
  const capacity = Math.max(1, input.discretionaryCapacityYen);
  const pricePressure = TRANSFER_PRICE_PRESSURE_WEIGHT * (input.askingPriceYen / capacity);

  const utility = need + value + loyaltyFit - pricePressure;
  return {
    interested: !hardBlocked && utility > 0,
    utility,
    hardBlocked,
    maxOfferYen,
  };
}

// ── Listing creation (C10.1) ──────────────────────────────────────────────

/**
 * Best available evidence of completed career basho. The publish counter is
 * forward-only ("absent on generated veterans — treated as zero"), so the
 * measure falls back across three evidence channels:
 *   1. the publish counter (exact for live-play careers),
 *   2. careerHistory length (exact where populated),
 *   3. the debut-year floor: (currentYear − debutYear) ≥ 2 guarantees at
 *      least 7 real basho in the worst case (debut in the November basho of
 *      year Y: 1 in Y + 6 in Y+1 by the time Y+2 begins) — used only at
 *      ≥ 2 years distance, where year-precision error cannot miscount a
 *      genuine first-year rookie as a veteran.
 * Without (3), genesis veterans — mid-career by construction, with empty
 * careerHistory and an unseeded counter — would read as first-year rikishi
 * for the entire first year of play, barring the market's whole population.
 */
export function transferCareerBasho(rikishi: Rikishi, currentYear: number): number {
  const counted = Math.max(rikishi.careerBashoCount ?? 0, rikishi.careerHistory?.length ?? 0);
  if (counted >= TRANSFER_MIN_CAREER_BASHO) return counted;
  const yearsSinceDebut = rikishi.debutYear !== undefined ? currentYear - rikishi.debutYear : 0;
  if (yearsSinceDebut >= 2) return yearsSinceDebut * 6;
  return counted;
}

function activeListings(market: TransferMarketState): TransferListing[] {
  return market.listings.filter((l) => ACTIVE_STATES.has(l.state));
}

/**
 * The seller's perceived potential band — fog-symmetric per contract. A
 * stable knows its own rikishi's development intimately: band derives from
 * the age-adjusted rank trajectory (public) with the seller's insider read
 * approximated at high confidence. Young-for-rank reads high; old-for-rank
 * reads low.
 */
export function sellerPerceivedPotentialBand(rikishi: Rikishi, currentYear: number): TransferPotentialBand {
  const age = currentYear - rikishi.birthYear;
  const sekitori = rikishi.division === "makuuchi" || rikishi.division === "juryo";
  if (sekitori && age < 24) return "high";
  if (rikishi.division === "makuuchi" && age < 27) return "high";
  if (age >= 31) return "low";
  if (!sekitori && age >= 26) return "low";
  return "medium";
}

function validateListability(
  rikishi: Rikishi,
  market: TransferMarketState,
  currentYear: number
): string | undefined {
  if (rikishi.rank === "yokozuna") return "yokozuna are never listable (institutional bar)";
  if (transferCareerBasho(rikishi, currentYear) < TRANSFER_MIN_CAREER_BASHO)
    return "first-year rikishi (debut < 6 basho) are not listable";
  if (activeListings(market).length >= TRANSFER_ACTIVE_LISTING_CAP)
    return "league-wide active-listing cap (12) reached";
  if (
    market.listings.some((l) => l.rikishiId === rikishi.id && ACTIVE_STATES.has(l.state))
  )
    return "rikishi already has an active listing";
  return undefined;
}

/**
 * Create a listing — validation exact per C10.1/C10.7. Consent is required
 * when satisfaction ≥ 40: a content rikishi can refuse being shopped. The
 * refusal is a seeded roll inside creation — exact probability linear in
 * satisfaction: (satisfaction − 40) / 60, so satisfaction 40 never refuses
 * and 100 always does. `consentPreGranted` is true ONLY when the rikishi
 * asked to leave (agency conversion) — consent is inherent there and no
 * roll is consumed. Refusal produces no listing; the restlessness incident
 * (+15) is intrinsic to the refusal outcome — carried on the returned impact
 * alongside the incident event, no caller obligation.
 */
export function createTransferListing(
  world: WorldState,
  rikishiId: Id,
  market: TransferMarketState,
  opts: { consentPreGranted: boolean }
): ListingResult {
  const rikishi = world.rikishi.get(rikishiId);
  if (!rikishi) return { ok: false, reason: "rikishi not found" };

  const invalid = validateListability(rikishi, market, world.year);
  if (invalid) return { ok: false, reason: invalid };

  const satisfaction = rikishi.agency?.satisfaction ?? 50;
  const consentRequired = satisfaction >= TRANSFER_CONSENT_SATISFACTION_THRESHOLD;
  if (consentRequired && !opts.consentPreGranted) {
    const rng = rngForWorld(world, "transfers", `consent_${rikishiId}`);
    const refuseChance = clamp(
      (satisfaction - TRANSFER_CONSENT_SATISFACTION_THRESHOLD) /
        (100 - TRANSFER_CONSENT_SATISFACTION_THRESHOLD),
      0,
      1
    );
    if (rng.next() < refuseChance) {
      // The refusal IS an agency incident (C10.1) — the cost is intrinsic to
      // the outcome, not a caller obligation: restlessness +15 plus the
      // incident event, carried on the result impact.
      const refusalBuilder = new ImpactBuilder("transfers");
      if (rikishi.agency) {
        refusalBuilder.updateRikishi(rikishi.id, {
          agency: {
            ...rikishi.agency,
            restlessness: clamp(
              rikishi.agency.restlessness + TRANSFER_CONSENT_REFUSAL_RESTLESSNESS,
              0,
              100
            ),
          },
        });
      }
      refusalBuilder.logEvent(
        "LIFECYCLE_EVENT",
        "economy",
        {
          status: "transfer_consent_refused",
          rikishiId,
          heyaId: rikishi.heyaId,
          shikona: rikishi.shikona || rikishi.name,
        },
        { heyaId: rikishi.heyaId, rikishiId, importance: "notable" }
      );
      return {
        ok: false,
        reason: "rikishi refused consent — agency incident",
        impact: refusalBuilder.build(),
        consentRefusalRestlessnessDelta: TRANSFER_CONSENT_REFUSAL_RESTLESSNESS,
      };
    }
  }

  const band = sellerPerceivedPotentialBand(rikishi, world.year);
  const askingPriceYen = computeAskingPriceYen(rikishi, band, world.year);
  const listing: TransferListing = {
    listingId: `transfer:${rikishiId}:${world.week}`,
    rikishiId,
    sellingHeyaId: rikishi.heyaId,
    state: "listed",
    listedWeek: world.week,
    listedYear: world.year,
    askingPriceYen,
    expiresWeek: world.week + TRANSFER_LISTING_LIFETIME_WEEKS,
    consentRequired,
    foreignSlotConsumer: countsAsForeignFromRikishi(rikishi, world.year),
    interestedHeyaIds: [],
    offers: [],
  };

  const builder = new ImpactBuilder("transfers");
  builder.updateEconomy({
    transferMarket: {
      listings: [...market.listings, listing],
      completedLog: market.completedLog,
    },
  });
  builder.logEvent(
    "LIFECYCLE_EVENT",
    "economy",
    {
      status: "transfer_listed",
      rikishiId,
      heyaId: rikishi.heyaId,
      shikona: rikishi.shikona || rikishi.name,
      askingPriceYen,
    },
    { heyaId: rikishi.heyaId, rikishiId, importance: "notable" }
  );
  return { ok: true, listing, impact: builder.build() };
}

/** Player/command-path listing — ownership gate then canonical creation. */
export function listRikishiForTransfer(
  world: WorldState,
  heyaId: Id,
  rikishiId: Id
): ListingResult {
  const rikishi = world.rikishi.get(rikishiId);
  if (!rikishi) return { ok: false, reason: "rikishi not found" };
  if (rikishi.heyaId !== heyaId) return { ok: false, reason: "cannot list a rikishi you do not own" };
  const market = world.economy?.transferMarket ?? { listings: [], completedLog: [] };
  return createTransferListing(world, rikishiId, market, { consentPreGranted: false });
}

// ── Offers (C10.3) ────────────────────────────────────────────────────────

/**
 * Register interest + submit a sealed offer atomically (the player command
 * path shape; NPC cognition uses the same function). Hard gates: foreign
 * slot at destination, injury bar, buyer capacity cap, window open.
 */
export function makeTransferOffer(
  world: WorldState,
  listingId: string,
  heyaId: Id,
  amountYen: number
): OfferResult {
  const market = world.economy?.transferMarket;
  if (!market) return { ok: false, reason: "no transfer market" };
  const listing = market.listings.find((l) => l.listingId === listingId);
  if (!listing) return { ok: false, reason: "listing not found" };
  if (!ACTIVE_STATES.has(listing.state) || listing.state === "agreed")
    return { ok: false, reason: "listing is not open for offers" };
  if (listing.sellingHeyaId === heyaId) return { ok: false, reason: "cannot offer on your own listing" };
  if (!isTransferWindowOpen(world)) return { ok: false, reason: "transfer window closed during basho" };

  const rikishi = world.rikishi.get(listing.rikishiId);
  if (!rikishi) return { ok: false, reason: "rikishi not found" };
  if ((rikishi.injuryWeeksRemaining ?? 0) > 0)
    return { ok: false, reason: "injured rikishi are not purchasable (health uncertainty bar)" };
  if (rikishi.nationality !== "Japan" && foreignSlotOccupied(world, heyaId))
    return { ok: false, reason: "foreign slot already occupied at destination" };

  const capacity = estimateDiscretionaryCapacity(world, heyaId);
  const maxOffer = Math.floor(capacity * TRANSFER_BUYER_CAPACITY_FRACTION);
  if (amountYen > Math.min(listing.askingPriceYen, maxOffer))
    return { ok: false, reason: "offer exceeds buyer cap (0.8 × discretionary capacity)" };
  if (amountYen <= 0) return { ok: false, reason: "offer must be positive" };

  const alreadyInterested = listing.interestedHeyaIds.includes(heyaId);
  if (!alreadyInterested && listing.interestedHeyaIds.length >= TRANSFER_INTEREST_CAP)
    return { ok: false, reason: "interest cap (4) reached on this listing" };

  const updatedListing: TransferListing = {
    ...listing,
    interestedHeyaIds: alreadyInterested
      ? listing.interestedHeyaIds
      : [...listing.interestedHeyaIds, heyaId],
    offers: [
      ...listing.offers.filter((o) => o.heyaId !== heyaId),
      { heyaId, amountYen, week: world.week },
    ],
    state: "negotiating",
  };
  const builder = new ImpactBuilder("transfers");
  builder.updateEconomy({
    transferMarket: {
      listings: market.listings.map((l) => (l.listingId === listingId ? updatedListing : l)),
      completedLog: market.completedLog,
    },
  });
  return { ok: true, impact: builder.build() };
}

// ── Withdrawal (C10.6) ────────────────────────────────────────────────────

const LOYALTY_LADDER: readonly RikishiLoyaltyBand[] = ["loyal", "wavering", "restless", "discontent"];

function dropOneLoyaltyBand(band: RikishiLoyaltyBand): RikishiLoyaltyBand {
  const idx = LOYALTY_LADDER.indexOf(band);
  return LOYALTY_LADDER[Math.min(LOYALTY_LADDER.length - 1, idx + 1)];
}

/** Seller withdrawal — exact cost: restlessness +10, loyalty drops one band. */
export function withdrawTransferListing(
  world: WorldState,
  heyaId: Id,
  listingId: string
): OfferResult {
  const market = world.economy?.transferMarket;
  if (!market) return { ok: false, reason: "no transfer market" };
  const listing = market.listings.find((l) => l.listingId === listingId);
  if (!listing) return { ok: false, reason: "listing not found" };
  if (listing.sellingHeyaId !== heyaId) return { ok: false, reason: "only the seller can withdraw" };
  if (!ACTIVE_STATES.has(listing.state)) return { ok: false, reason: "listing already terminal" };

  const rikishi = world.rikishi.get(listing.rikishiId);
  const builder = new ImpactBuilder("transfers");
  builder.updateEconomy({
    transferMarket: {
      listings: market.listings.map((l) =>
        l.listingId === listingId ? { ...l, state: "withdrawn" as const } : l
      ),
      completedLog: market.completedLog,
    },
  });
  if (rikishi?.agency) {
    builder.updateRikishi(rikishi.id, {
      agency: {
        ...rikishi.agency,
        restlessness: clamp(rikishi.agency.restlessness + TRANSFER_WITHDRAW_RESTLESSNESS, 0, 100),
        loyaltyBand: dropOneLoyaltyBand(rikishi.agency.loyaltyBand),
      },
    });
  }
  builder.logEvent(
    "LIFECYCLE_EVENT",
    "economy",
    { status: "transfer_withdrawn", rikishiId: listing.rikishiId, heyaId },
    { heyaId, rikishiId: listing.rikishiId, importance: "minor" }
  );
  return { ok: true, impact: builder.build() };
}

// ── Finance helper ────────────────────────────────────────────────────────

/**
 * Coarse discretionary-capacity estimate for command-path validation.
 * NPC cognition supplies exact assessments; the market machinery uses this
 * conservative stand-in: funds minus a 6-month burn reserve approximation.
 */
export function estimateDiscretionaryCapacity(world: WorldState, heyaId: Id): number {
  const heya = world.heyas.get(heyaId);
  if (!heya) return 0;
  const monthlyBurn = estimateMonthlyBurn(world, heya);
  return Math.max(0, heya.funds - monthlyBurn * 6);
}

function estimateMonthlyBurn(world: WorldState, heya: Heya): number {
  let wageBill = 0;
  for (const rId of heya.rikishiIds ?? []) {
    const r = world.rikishi.get(rId);
    if (r) wageBill += salaryMonthlyFor(r);
  }
  const staffWages = (world.staff ? [...world.staff.values()] : [])
    .filter((s) => s.heyaId === heya.id)
    .reduce((sum, s) => sum + (s.wageYen ?? 0), 0);
  return wageBill + staffWages + 200_000; // baseline overhead approximation
}

function salaryMonthlyFor(rikishi: Rikishi): number {
  switch (rikishi.division) {
    case "makuuchi":
      return 1_500_000;
    case "juryo":
      return 1_100_000;
    default:
      return 80_000;
  }
}

// ── Weekly market advancement ─────────────────────────────────────────────

function countCompleted(market: TransferMarketState, heyaId: Id, year: number, direction: "in" | "out"): number {
  return market.completedLog.filter(
    (c) =>
      c.year === year &&
      (direction === "in" ? c.toHeyaId === heyaId : c.fromHeyaId === heyaId)
  ).length;
}

/**
 * The weekly market processor — phase entry point. Advances the state
 * machine for every active listing: listed → attracting, seller-acceptance
 * evaluation on registered offers, completion execution in window with
 * exact money movement, expiry with cost. Also converts granted
 * `transferListed` rikishi into listings (C10.1 agency wire — the cold-feet
 * evaluation for NPC heyas happens in cognition BEFORE this scan; the
 * player's conversion is unconditional — they withdraw manually at cost).
 */
export function advanceTransferMarket(world: WorldState): StateImpact {
  const market = world.economy?.transferMarket ?? { listings: [], completedLog: [] };
  const builder = new ImpactBuilder("transfers");
  const windowOpen = isTransferWindowOpen(world);

  let listings = [...market.listings];
  let completedLog = [...market.completedLog];
  let dirty = false;

  // 1. Agency-wire conversion: transferListed rikishi with no active listing
  //    enter the market (player unconditional; NPC cold-feet was evaluated
  //    upstream in cognition — withdrawal clears transferListed there).
  for (const rikishi of world.rikishi.values()) {
    if (!rikishi.transferListed) continue;
    const alreadyListed = listings.some(
      (l) => l.rikishiId === rikishi.id && ACTIVE_STATES.has(l.state)
    );
    if (alreadyListed) {
      builder.updateRikishi(rikishi.id, { transferListed: false });
      continue;
    }
    // Agency conversion — the rikishi asked to leave; consent is inherent.
    const res = createTransferListing(world, rikishi.id, { listings, completedLog }, {
      consentPreGranted: true,
    });
    if (res.ok) {
      listings = [...listings, res.listing];
      builder.updateRikishi(rikishi.id, { transferListed: false });
      builder.logEvent(
        "LIFECYCLE_EVENT",
        "economy",
        {
          status: "transfer_agency_conversion",
          rikishiId: rikishi.id,
          heyaId: rikishi.heyaId,
          shikona: rikishi.shikona || rikishi.name,
        },
        { heyaId: rikishi.heyaId, rikishiId: rikishi.id, importance: "notable" }
      );
      dirty = true;
    }
  }

  // 2. State advancement per listing.
  const advanced: TransferListing[] = [];
  for (const listing of listings) {
    if (!ACTIVE_STATES.has(listing.state)) {
      advanced.push(listing);
      continue;
    }

    // Expiry — the clock always ticks, basho or not.
    if (world.week >= listing.expiresWeek && listing.state !== "completed") {
      const rikishi = world.rikishi.get(listing.rikishiId);
      if (rikishi?.agency) {
        builder.updateRikishi(rikishi.id, {
          agency: {
            ...rikishi.agency,
            restlessness: clamp(rikishi.agency.restlessness + TRANSFER_EXPIRY_RESTLESSNESS, 0, 100),
          },
        });
      }
      advanced.push({ ...listing, state: "expired" });
      dirty = true;
      continue;
    }

    if (listing.state === "listed") {
      advanced.push({ ...listing, state: "attracting" });
      dirty = true;
      continue;
    }

    if ((listing.state === "attracting" || listing.state === "negotiating") && windowOpen && listing.offers.length > 0) {
      // Seller acceptance evaluates the single highest registered offer.
      const highest = listing.offers.reduce((a, b) => (b.amountYen > a.amountYen ? b : a));
      const rikishi = world.rikishi.get(listing.rikishiId);
      const seller = world.heyas.get(listing.sellingHeyaId);
      const loyaltyBand = rikishi?.agency?.loyaltyBand ?? "wavering";
      const distressed = seller ? isSellerDistressed(world, seller) : false;
      if (
        evaluateSellerAcceptance({
          askingPriceYen: listing.askingPriceYen,
          offerYen: highest.amountYen,
          rikishiLoyaltyBand: loyaltyBand,
          sellerRunwayDistressed: distressed,
        })
      ) {
        advanced.push({
          ...listing,
          state: "agreed",
          agreedWithHeyaId: highest.heyaId,
          agreedPriceYen: highest.amountYen,
        });
        dirty = true;
        continue;
      }
    }

    if (listing.state === "agreed" && windowOpen && listing.agreedWithHeyaId && listing.agreedPriceYen != null) {
      const outcome = attemptCompletion(world, listing, completedLog, builder);
      if (outcome.completed) {
        completedLog = [...completedLog, outcome.logEntry];
        advanced.push({ ...listing, state: "completed" });
        dirty = true;
        continue;
      }
      if (outcome.voidAgreement) {
        advanced.push({
          ...listing,
          state: listing.offers.length > 0 ? "negotiating" : "attracting",
          agreedWithHeyaId: undefined,
          agreedPriceYen: undefined,
        });
        dirty = true;
        continue;
      }
    }

    advanced.push(listing);
  }

  if (dirty) {
    builder.updateEconomy({ transferMarket: { listings: advanced, completedLog } });
  }
  return builder.build();
}

function isSellerDistressed(world: WorldState, seller: Heya): boolean {
  const burn = estimateMonthlyBurn(world, seller);
  if (burn <= 0) return false;
  const runway = seller.funds / burn;
  // critical/desperate exactly per canonical RUNWAY_THRESHOLDS — the discount
  // never applies at tight-or-better (C10.4 scoping).
  return runway < 3;
}

function attemptCompletion(
  world: WorldState,
  listing: TransferListing,
  completedLog: CompletedTransfer[],
  builder: ImpactBuilder
): { completed: true; logEntry: CompletedTransfer } | { completed: false; voidAgreement: boolean } {
  const buyerId = listing.agreedWithHeyaId as Id;
  const price = listing.agreedPriceYen as number;
  // Effective-view reads — queued writes from an earlier completion in this
  // same batch must be visible, or money movement is lost (frozen-base defect).
  const buyer = builder.effectiveHeya(world, buyerId);
  const seller = builder.effectiveHeya(world, listing.sellingHeyaId);
  const rikishi = builder.effectiveRikishi(world, listing.rikishiId);
  if (!buyer || !seller || !rikishi) return { completed: false, voidAgreement: true };

  // Hard re-validation at completion time — caps, funds, foreign slot.
  const market: TransferMarketState = { listings: [], completedLog };
  if (countCompleted(market, listing.sellingHeyaId, world.year, "out") >= TRANSFER_YEAR_CAP_OUTGOING)
    return { completed: false, voidAgreement: true };
  if (countCompleted(market, buyerId, world.year, "in") >= TRANSFER_YEAR_CAP_INCOMING)
    return { completed: false, voidAgreement: true };
  if (buyer.funds - price < 0) return { completed: false, voidAgreement: true };
  // Foreign-slot revalidation against the EFFECTIVE buyer roster — a frozen
  // world read would miss a same-batch completion handing the buyer a first
  // foreigner, double-booking the slot. Occupancy derives from the roster
  // the batch actually produces.
  if (rikishi.nationality !== "Japan") {
    const buyerForeignCount = (buyer.rikishiIds ?? [])
      .map((id) => world.rikishi.get(id))
      .filter((r) => r && countsAsForeignFromRikishi(r, world.year)).length;
    if (buyerForeignCount >= 1) return { completed: false, voidAgreement: true };
  }
  if ((rikishi.injuryWeeksRemaining ?? 0) > 0) return { completed: false, voidAgreement: true };

  // Exact money movement through canonical ledger entries.
  builder.updateHeya(seller.id, {
    funds: seller.funds + price,
    ledger: [
      ...(seller.ledger ?? []),
      {
        amount: price,
        description: `Transfer sale of ${rikishi.shikona || rikishi.name} to ${buyer.name}`,
        category: "transfer",
        date: { year: world.year, month: world.calendar?.month ?? 1, week: world.week },
      },
    ],
  });
  builder.updateHeya(buyer.id, {
    funds: buyer.funds - price,
    ledger: [
      ...(buyer.ledger ?? []),
      {
        amount: -price,
        description: `Transfer purchase of ${rikishi.shikona || rikishi.name} from ${seller.name}`,
        category: "transfer",
        date: { year: world.year, month: world.calendar?.month ?? 1, week: world.week },
      },
    ],
  });

  // Roster move — both views written explicitly (merger pattern).
  builder.updateRikishi(rikishi.id, {
    heyaId: buyerId,
    mentorId: undefined,
    agency: rikishi.agency
      ? {
          ...rikishi.agency,
          satisfaction: TRANSFER_COMPLETION_SATISFACTION,
          loyaltyBand: "wavering",
          restlessness: clamp(
            rikishi.agency.restlessness - TRANSFER_COMPLETION_RESTLESSNESS_RELIEF,
            0,
            100
          ),
        }
      : rikishi.agency,
  });
  builder.updateHeya(seller.id, {
    rikishiIds: (seller.rikishiIds ?? []).filter((id) => id !== rikishi.id),
  });
  builder.updateHeya(buyer.id, {
    rikishiIds: [...(buyer.rikishiIds ?? []), rikishi.id],
  });

  builder.logEvent(
    "LIFECYCLE_EVENT",
    "economy",
    {
      status: "transfer_completed",
      rikishiId: rikishi.id,
      shikona: rikishi.shikona || rikishi.name,
      fromHeyaId: seller.id,
      toHeyaId: buyerId,
      priceYen: price,
    },
    { heyaId: buyerId, rikishiId: rikishi.id, importance: "headline" }
  );

  return {
    completed: true,
    logEntry: {
      rikishiId: rikishi.id,
      fromHeyaId: seller.id,
      toHeyaId: buyerId,
      priceYen: price,
      year: world.year,
      week: world.week,
    },
  };
}
