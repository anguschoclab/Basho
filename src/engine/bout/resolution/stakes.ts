/**
 * resolution/stakes.ts
 * ====================
 * World-side stakes application: title-stakes flags, rivalry update,
 * global kimarite tallies (era drift), and kensho banner/envelope award.
 */

import type { BoutContext } from "@/engine/bout/boutPhysics";
import type { Rikishi } from "@/engine/types/rikishi";
import type { BashoState, BoutResult } from "@/engine/types/basho";
import type { WorldState } from "@/engine/types/world";
import { createImpactBuilder, type ImpactBuilder } from "@/engine/core/ImpactBuilder";
import { RivalryService } from "@/engine/narrative/RivalryService";
import { higherDivision } from "@/engine/banzuke/rankHierarchy";
import { RNGRegistry } from "@/engine/core/RNGRegistry";
import {
  calculateKenshoEnvelopes,
  assignKenshoBanners,
  determineBoutImportance,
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
 * 4/5. Title stakes, rivalry update, global kimarite stats, and kensho.
 * Mutates `result` (isYushoRace/isTitleStakes, banners, envelopes) and
 * merges the rivalry impact into `builder`.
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
  let rivalryImpact = createImpactBuilder("rivalry").build();
  if (world) {
    // Title-stakes flags must be set BEFORE onBoutResolved — the rivalry
    // service reads them to pick heat-gain constants and the title_stakes
    // trigger. Previously they were only assigned in the kensho block below.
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

    rivalryImpact = RivalryService.onBoutResolved(world, {
      result,
      day: bout.day,
    });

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
    // bouts and non-decision draws never award envelopes.
    if ((east.division === "makuuchi" || west.division === "makuuchi") && !result.isDraw) {
      applyKensho(world, result, winner, importance);
    }
  }

  // Merge rivalry impact into main builder
  builder.merge(rivalryImpact);
}
