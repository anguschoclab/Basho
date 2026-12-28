/**
 * succession/anticipation.ts — L5 succession anticipation + C1b.5 legacy writes.
 *
 * Two responsibilities:
 *
 * 1. **Anticipation evaluation** — a stable whose master approaches the
 *    mandatory retirement age prepares: secure elder stock (without a share
 *    the succession cannot happen at all) and develop an heir (a sekitori
 *    who can inherit the chair). The evaluation is pure perception — the
 *    intent production and execution live in the weekly NPC cognition path.
 *
 * 2. **The C1b.5 legacy modifier** — exact write arithmetic at succession:
 *    staffLoyaltyInertia = predecessor yearsInCharge / 15, culturalMomentum
 *    0.8 for champion reigns / 0.4 otherwise, bashoRemaining the canonical
 *    decay clock. Consumption through policyProfile.legacyInfluence already
 *    exists; this module is the single write-side derivation.
 */
import type { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";
import { getHeya } from "@/engine/core/queries";
import { isSekitoriDivision } from "@/constants/engine/rankDisplay";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import {
  LEGACY_MODIFIER_DURATION_BASHO,
  OYAKATA_MANDATORY_RETIREMENT_AGE,
} from "@/constants/engine/succession";

/**
 * Succession reads as imminent within this many years of the mandatory
 * retirement age — the preparation horizon. Elder-stock acquisition and
 * heir development are multi-basho projects; two years is the tight end of
 * a realistic runway.
 */
export const SUCCESSION_IMMINENCE_HORIZON_YEARS = 2;

/**
 * Liquidity floor for the elder-stock intent. Intent production means
 * "begin securing stock" — a savings/acquisition program, not an immediate
 * market purchase at full asking price (150M+). A stable below this floor
 * cannot credibly enter the market at all and suppresses the intent.
 */
export const ELDER_STOCK_INTENT_LIQUIDITY_FLOOR = 10_000_000;

export interface SuccessionAnticipation {
  /** The master is within the imminence horizon of mandatory retirement. */
  successionImminent: boolean;
  /** Intent: begin securing elder stock (no share currently held, affordable). */
  secureElderStock: boolean;
  /** Intent: invest in heir development (a qualifying sekitori exists in-roster). */
  developHeir: boolean;
  /** The development target — the roster's highest-ranked active sekitori. */
  heirRikishiId?: Id;
}

/**
 * Pure perception: is this stable approaching a succession, and what
 * preparation intents does that imply? Produces no intents for non-imminent
 * stables regardless of wealth or roster.
 */
export function evaluateSuccessionAnticipation(
  world: WorldState,
  heyaId: Id
): SuccessionAnticipation {
  const none: SuccessionAnticipation = {
    successionImminent: false,
    secureElderStock: false,
    developHeir: false,
  };
  const heya = getHeya(world, heyaId);
  if (!heya) return none;
  const oyakata = heya.oyakataId ? world.oyakata.get(heya.oyakataId) : undefined;
  if (!oyakata) return none;

  const imminent =
    oyakata.age >= OYAKATA_MANDATORY_RETIREMENT_AGE - SUCCESSION_IMMINENCE_HORIZON_YEARS;
  if (!imminent) return none;

  // Elder stock: the canonical ownership record is the myoseki market —
  // stock held or owned by the current oyakata. Intent only when no share
  // is held AND the stable has the liquidity to credibly enter the market.
  let holdsStock = false;
  for (const stock of Object.values(world.economy?.myosekiMarket?.stocks ?? {})) {
    if (stock.holderId === oyakata.id || stock.ownerId === oyakata.id) {
      holdsStock = true;
      break;
    }
  }
  const affordable = heya.funds >= ELDER_STOCK_INTENT_LIQUIDITY_FLOOR;
  const secureElderStock = !holdsStock && affordable;

  // Heir development: the highest-ranked active sekitori in the roster is
  // the natural development target. Heir development never depends on
  // liquidity — time and attention are free.
  let heirRikishiId: Id | undefined;
  let bestTier = Infinity;
  for (const rid of heya.rikishiIds ?? []) {
    const r = world.rikishi.get(rid);
    if (!r || r.isRetired) continue;
    if (!isSekitoriDivision(r.division)) continue;
    const tier = RANK_HIERARCHY[r.rank]?.tier ?? 99;
    if (tier < bestTier) {
      bestTier = tier;
      heirRikishiId = rid;
    }
  }

  return {
    successionImminent: true,
    secureElderStock,
    developHeir: heirRikishiId !== undefined,
    heirRikishiId,
  };
}

export interface SuccessionLegacyInput {
  predecessorYearsInCharge: number;
  /** Championships produced in the predecessor's tenure — canon §16.4 keys
   *  champion-reign momentum at exactly 3+. */
  tenureChampionships: number;
  /** The predecessor's active plan family at handover, if any. */
  predecessorPlanFamily: string | undefined;
}

export interface SuccessionLegacyModifier {
  planFamilyBias?: string;
  bashoRemaining: number;
  staffLoyaltyInertia: number;
  culturalMomentum: number;
}

/** C1b.5 exact constants — champion-reign momentum vs ordinary. */
export const LEGACY_CHAMPION_REIGN_THRESHOLD = 3;
export const LEGACY_CULTURAL_MOMENTUM_CHAMPION = 0.8;
export const LEGACY_CULTURAL_MOMENTUM_PLAIN = 0.4;
export const LEGACY_STAFF_INERTIA_DENOMINATOR = 15;

/**
 * C1b.5 — the exact write arithmetic of the succession legacy modifier.
 * Staff loyalty inertia scales with the predecessor's tenure length;
 * cultural momentum distinguishes champion reigns. The decay clock is the
 * canonical duration — consumers read momentum × bashoRemaining/3.
 */
export function buildSuccessionLegacyModifier(
  input: SuccessionLegacyInput
): SuccessionLegacyModifier {
  return {
    ...(input.predecessorPlanFamily ? { planFamilyBias: input.predecessorPlanFamily } : {}),
    bashoRemaining: LEGACY_MODIFIER_DURATION_BASHO,
    // Canon §16.4 exact: clamped at 1 — a 24-year reign reads 1.0, not 1.6.
    staffLoyaltyInertia: Math.min(
      1,
      input.predecessorYearsInCharge / LEGACY_STAFF_INERTIA_DENOMINATOR
    ),
    // Canon §16.4 exact: champion reigns are THREE or more championships.
    culturalMomentum:
      input.tenureChampionships >= LEGACY_CHAMPION_REIGN_THRESHOLD
        ? LEGACY_CULTURAL_MOMENTUM_CHAMPION
        : LEGACY_CULTURAL_MOMENTUM_PLAIN,
  };
}
