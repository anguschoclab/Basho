// economics.ts
// Institutional Economy & Finance Engine
// Bout rewards (Kensho), insolvency handling, and sponsor churn.
//
// NOTE: Weekly finance calculation (salary burn, koenkai income) is handled
// by the pipeline at src/engine/tick/phases/phase01_week_economy.ts,
// which uses FinanceCalculator.ts for the pure math.

import { RNGRegistry } from "@/engine/core/RNGRegistry";
import type { WorldState } from "@/engine/types/world";
import type { BoutResult, MatchSchedule } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";
import { calculateKenshoEnvelopes, isKenshoEligibleBout } from "@/engine/economy/KenshoService";
import {
  KENSHO_AMOUNT_PER_ENVELOPE,
  KENSHO_SPLIT,
  KINBOSHI_MARKETABILITY_BOOST,
  GINBOSHI_MARKETABILITY_BOOST,
  MARKETABILITY_POPULARITY_MULTIPLIER,
} from "@/constants/engine/economic";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import { getHeya } from "@/engine/core/queries";

// === BOUT REWARDS (KENSHO) ===

/**
 * Settles Kensho (prize money) rewards when a bout is resolved.
 * Implements the post-May-2025 JSA model: ¥70,000 per envelope split as:
 *   ¥10,000 JSA fee (not credited to anyone)
 *   ¥10,000 cash to winner
 *   ¥50,000 to winner's retirement fund (nōzei jūtōkin tax reserve)
 * Heya receives ¥0 from kensho (real-world JSA model).
 *
 * @param {WorldState} world - The current world state.
 * @param {Object} context - The context of the resolved bout.
 * @param {MatchSchedule} context.match - The match schedule entry.
 * @param {BoutResult} context.result - The result of the bout.
 * @param {Rikishi} context.east - The rikishi in the East position.
 * @param {Rikishi} context.west - The rikishi in the West position.
 * @returns {StateImpact} The state impact containing economic updates.
 */
export function onBoutResolvedEconomics(
  world: WorldState,
  context: { match: MatchSchedule; result: BoutResult; east: Rikishi; west: Rikishi }
): StateImpact {
  const { result, east, west } = context;
  const builder = createImpactBuilder("onBoutResolvedEconomics");

  // Only decisive bouts with a makuuchi participant award Kensho envelopes —
  // cross-division call-up bouts qualify regardless of which side the
  // makuuchi rikishi occupies. Shared with the metadata/stakes path.
  if (!isKenshoEligibleBout(east, west, result.isDraw)) return builder.build();

  const winner = result.winner === "east" ? east : west;
  const winnerHeya = getHeya(world, winner.heyaId);

  if (!winnerHeya) return builder.build();

  const existingEconomics = winner.economics || {
    cash: 0,
    retirementFund: 0,
    careerKenshoWon: 0,
    kinboshiCount: 0,
    totalEarnings: 0,
    currentBashoEarnings: 0,
    popularity: 50,
  };

  // Use envelope count from boutResolver if already set; otherwise calculate
  let kenshoCount = result.kenshoEnvelopes ?? 0;
  if (!result.kenshoEnvelopes && result.kenshoEnvelopes !== 0) {
    const kenshoRng = RNGRegistry.getSystemRNG(
      world,
      "kensho",
      `kensho-${winner.id}-${world.dayIndexGlobal}`
    );
    kenshoCount = calculateKenshoEnvelopes(
      world,
      winner,
      result.kenshoBanners || [],
      result.awardFact ?? undefined,
      kenshoRng
    );
    result.kenshoEnvelopes = kenshoCount;
  }

  // Marketability shift for kinboshi/ginboshi
  const marketabilityScale =
    result.awardFact === "kinboshi"
      ? KINBOSHI_MARKETABILITY_BOOST
      : result.awardFact === "ginboshi"
        ? GINBOSHI_MARKETABILITY_BOOST
        : 0;
  const existingMarketability = winner.marketability ?? 50;

  if (kenshoCount > 0) {
    const total = kenshoCount * KENSHO_AMOUNT_PER_ENVELOPE;

    // Post-May-2025 JSA model: ¥10K cash + ¥50K retirement account + ¥10K JSA fee
    const cashToWinner = kenshoCount * KENSHO_SPLIT.cash;
    const retirementAdd = kenshoCount * KENSHO_SPLIT.retirement;

    const updatedEconomics = {
      ...existingEconomics,
      cash: existingEconomics.cash + cashToWinner,
      retirementFund: existingEconomics.retirementFund + retirementAdd,
      currentBashoEarnings: existingEconomics.currentBashoEarnings + cashToWinner,
      careerKenshoWon: existingEconomics.careerKenshoWon + kenshoCount,
      totalEarnings: existingEconomics.totalEarnings + cashToWinner,
      popularity: Math.min(
        100,
        existingEconomics.popularity + marketabilityScale * MARKETABILITY_POPULARITY_MULTIPLIER
      ),
    };

    builder.updateRikishi(winner.id, {
      economics: updatedEconomics,
      marketability: Math.min(100, existingMarketability + marketabilityScale),
    });

    // Heya receives ¥0 from kensho (real-world JSA model)

    builder.logEvent(
      "AWARD_CONFERRED",
      "economy",
      {
        kensho: total,
        envelopes: kenshoCount,
        status: "kensho",
      },
      { rikishiId: winner.id, heyaId: winnerHeya.id }
    );
  } else if (marketabilityScale > 0) {
    // Update marketability even without kensho
    builder.updateRikishi(winner.id, {
      economics: {
        ...existingEconomics,
        popularity: Math.min(
          100,
          existingEconomics.popularity + marketabilityScale * MARKETABILITY_POPULARITY_MULTIPLIER
        ),
      },
      marketability: Math.min(100, existingMarketability + marketabilityScale),
    });
  }

  return builder.build();
}

// === POST-BASHO SPONSOR CHURN (Constitution Addendum D) ===

/**
 * Executes the post-basho sponsor churn checks according to Constitution Addendum D.
 * Delegates to the `SponsorshipService`.
 */
