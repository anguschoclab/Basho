/**
 * resolution/stakes.ts
 * ====================
 * World-side stakes application: title-stakes flags,
 * global kimarite tallies (era drift), and kensho banner/envelope award.
 */

import type { BoutContext } from "@/engine/bout/boutPhysics";
import type { Rikishi } from "@/engine/types/rikishi";
import type { BashoState, BoutResult } from "@/engine/types/basho";
import type { WorldState } from "@/engine/types/world";
import { type ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { higherDivision } from "@/engine/banzuke/rankHierarchy";
import { RNGRegistry } from "@/engine/core/RNGRegistry";
import {
  calculateKenshoEnvelopes,
  assignKenshoBanners,
  determineBoutImportance,
  isKenshoEligibleBout,
} from "@/engine/economy/KenshoService";
import { isYushoContention, isPlayoffScenario } from "@/engine/bout/boutContention";
import {
  KENSHO_BASE_COUNT_LOW,
  KENSHO_BASE_COUNT_MID,
  KENSHO_BASE_COUNT_HIGH,
  KENSHO_BASE_COUNT_PEAK,
  KENSHO_RNG_MIN,
  KENSHO_RNG_RANGE,
} from "@/constants/engine/physics";

/** 5. Kensho (Prize Banners) — banner draw + envelope payout to the winner. */
function applyKensho(
  world: WorldState,
  result: BoutResult,
  winner: Rikishi,
  importance: "low" | "mid" | "high" | "peak"
) {
  const kenshoRng = RNGRegistry.getSystemRNG(world, "kensho", `kensho-${result.boutId}`);

  if (!world.economy.sponsorPool) return;

  // Base banner count: random based on importance
  const baseCountMap = {
    low: KENSHO_BASE_COUNT_LOW,
    mid: KENSHO_BASE_COUNT_MID,
    high: KENSHO_BASE_COUNT_HIGH,
    peak: KENSHO_BASE_COUNT_PEAK,
  };
  const bannerCount = Math.floor(
    baseCountMap[importance] * (KENSHO_RNG_MIN + kenshoRng.next() * KENSHO_RNG_RANGE)
  );

  const banners = assignKenshoBanners(
    result.boutId,
    bannerCount,
    importance,
    world.economy.sponsorPool,
    kenshoRng
  );
  (result as BoutResult & { kenshoBanners?: unknown[] }).kenshoBanners = banners;

  const awardFact = result.awardFact ?? undefined;
  result.kenshoEnvelopes = calculateKenshoEnvelopes(world, winner, banners, awardFact, kenshoRng);
}

/**
 * 4/5. Title stakes, global kimarite stats, and kensho.
 * Mutates `result` (isYushoRace/isTitleStakes, banners, envelopes).
 *
 * The rivalry update is NOT computed here: in the canonical pipeline
 * (resolveAndApplyBout) boutResultApplier computes the bit-identical update
 * against the same base world, and its impact applies after this one,
 * wholesale-overwriting the narrative key — so a stakes-side copy of the
 * (large, ever-growing) rivalry pair dictionary was pure dead work, roughly
 * half of total sim CPU. (The duplicate heat-spike events were suppressed by
 * the event-dedupe machinery, and the surviving applier-side event is
 * payload-identical.) PlayoffResolver discards resolveBout's impact
 * entirely, so nothing consumed the stakes-side update in any path.
 */
export function applyStakesAndKensho(
  world: WorldState | undefined,
  east: Rikishi,
  west: Rikishi,
  winner: Rikishi,
  result: BoutResult,
  bout: BoutContext,
  basho: BashoState,
  builder: ImpactBuilder
) {
  if (world) {
    // Title-stakes flags must be set BEFORE the applier-side rivalry update
    // reads them (it picks heat-gain constants and the title_stakes trigger
    // off these flags). Previously they were only assigned in the kensho
    // block below.
    const yushoContention = isYushoContention(east, west, basho, world);
    const playoff = isPlayoffScenario(east, west, basho, world);
    const importance = determineBoutImportance(
      east.rank,
      west.rank,
      bout.day,
      yushoContention,
      playoff
    );
    result.isYushoRace = yushoContention;
    result.isTitleStakes = playoff || yushoContention;
    // W AA — kettei-sen flag flows from the bout descriptor (PlayoffResolver)
    // onto the result: the interview beat and post-basho press read it.
    result.isPlayoff = bout.isPlayoff === true;

    // E4: Track global kimarite stats for Era Drift (skip fusensho and non-decision draws)
    if (result.kimarite && result.kimarite !== "fusensho" && !result.isDraw) {
      const stats = { ...(world.history.globalKimariteStats || {}) };
      stats[result.kimarite] = (stats[result.kimarite] || 0) + 1;
      builder.updateHistory({ globalKimariteStats: stats });
      // All-time accumulator — same counts, but never reset by era drift.
      const allTime = { ...(world.history.allTimeKimariteStats || {}) };
      allTime[result.kimarite] = (allTime[result.kimarite] || 0) + 1;
      builder.updateHistory({ allTimeKimariteStats: allTime });
      // Per-division all-time capture — additive bookkeeping keyed by the
      // higher of the two participants' divisions (call-up bouts count
      // against the division the bout was fought in).
      const division = higherDivision(east.division, west.division);
      if (division) {
        const priorByDiv = world.history.allTimeKimariteByDivision ?? {};
        const byDiv: NonNullable<typeof world.history.allTimeKimariteByDivision> = {};
        for (const [div, counts] of Object.entries(priorByDiv)) {
          byDiv[div as keyof typeof priorByDiv] = { ...counts };
        }
        const bucket = byDiv[division] ?? {};
        bucket[result.kimarite] = (bucket[result.kimarite] ?? 0) + 1;
        byDiv[division] = bucket;
        builder.updateHistory({ allTimeKimariteByDivision: byDiv });
      }
    }

    // Kensho banners/envelopes are a makuuchi-only tradition — lower-division
    // bouts and non-decision draws never award envelopes. Eligibility is
    // shared with the settlement path via isKenshoEligibleBout.
    if (isKenshoEligibleBout(east, west, result.isDraw)) {
      applyKensho(world, result, winner, importance);
    }
  }
}
