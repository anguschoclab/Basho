/**
 * buildRetiredRikishiSummary.ts
 * =============================
 * Pure function that converts a full Rikishi into a compact RetiredRikishiSummary.
 * Called at year-end by runRetiredRikishiSummarization.
 */

import type { Rikishi } from "@/engine/types/rikishi";
import type { RetiredRikishiSummary, CareerYearAggregate } from "@/engine/types/history";
import type { Rank, Division } from "@/engine/types/banzuke";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import { currentAbility, potentialAbility } from "@/engine/development/caPa";

/**
 * Build a compact RetiredRikishiSummary from a full Rikishi.
 * Computes career totals, peak rank, and per-year aggregates from careerHistory.
 */
export function buildRetiredRikishiSummary(rikishi: Rikishi): RetiredRikishiSummary {
  const careerHistory = rikishi.careerHistory ?? [];

  // Career totals from careerHistory
  let yushoCount = 0;
  let junYushoCount = 0;
  let sanshoCount = 0;

  // Track peak rank using RANK_HIERARCHY tier (lower = higher rank).
  // The live rikishi's careerPeak* is authoritative — careerHistory only
  // holds the final 6 basho, so a peak set years ago would be invisible here.
  let peakRank: Rank = rikishi.careerPeakRank ?? rikishi.rank;
  let peakRankYear: number = rikishi.careerPeakYear ?? rikishi.retirementYear ?? 0;
  let peakDivision: Division = rikishi.careerPeakDivision ?? rikishi.division;
  let peakTier = RANK_HIERARCHY[peakRank]?.tier ?? 99;
  let sanyakuBasho = 0;
  let makuuchiBasho = 0;
  let sekitoriBasho = 0;

  // Per-year aggregates
  const yearMap = new Map<number, CareerYearAggregate>();

  for (const snap of careerHistory) {
    // Yusho / jun-yusho
    if (snap.isYusho) yushoCount++;
    if (snap.isJunYusho) junYushoCount++;
    if (snap.division === "makuuchi") makuuchiBasho++;
    if (snap.division === "makuuchi" || snap.division === "juryo") sekitoriBasho++;
    if (
      snap.rank === "yokozuna" ||
      snap.rank === "ozeki" ||
      snap.rank === "sekiwake" ||
      snap.rank === "komusubi"
    )
      sanyakuBasho++;

    // Sansho (special prizes)
    if (snap.specialPrizes) {
      if (snap.specialPrizes.shukunsho) sanshoCount++;
      if (snap.specialPrizes.kantosho) sanshoCount++;
      if (snap.specialPrizes.ginosho) sanshoCount++;
    }

    // Peak rank tracking (lower tier = higher rank)
    const tier = RANK_HIERARCHY[snap.rank]?.tier ?? 99;
    if (tier < peakTier) {
      peakTier = tier;
      peakRank = snap.rank;
      peakRankYear = snap.year;
      peakDivision = snap.division;
    }

    // Per-year aggregate
    const existing = yearMap.get(snap.year);
    if (existing) {
      existing.wins += snap.wins;
      existing.losses += snap.losses;
      if (snap.isYusho) existing.yusho++;
      if (snap.isJunYusho) existing.junYusho++;
      if (snap.specialPrizes) {
        if (snap.specialPrizes.shukunsho) existing.sansho++;
        if (snap.specialPrizes.kantosho) existing.sansho++;
        if (snap.specialPrizes.ginosho) existing.sansho++;
      }
      // Update to the highest rank achieved that year
      const existingTier = RANK_HIERARCHY[existing.rank]?.tier ?? 99;
      if (tier < existingTier) {
        existing.rank = snap.rank;
        existing.division = snap.division;
      }
    } else {
      yearMap.set(snap.year, {
        year: snap.year,
        division: snap.division,
        rank: snap.rank,
        wins: snap.wins,
        losses: snap.losses,
        yusho: snap.isYusho ? 1 : 0,
        junYusho: snap.isJunYusho ? 1 : 0,
        sansho:
          (snap.specialPrizes?.shukunsho ? 1 : 0) +
          (snap.specialPrizes?.kantosho ? 1 : 0) +
          (snap.specialPrizes?.ginosho ? 1 : 0),
      });
    }
  }

  // Sort yearly aggregates by year ascending
  const yearlyAggregates = Array.from(yearMap.values()).sort((a, b) => a.year - b.year);

  return {
    id: rikishi.id,
    shikona: rikishi.shikona,
    birthYear: rikishi.birthYear,
    debutYear: rikishi.debutYear ?? yearlyAggregates[0]?.year,
    heyaId: rikishi.heyaId,
    origin: rikishi.origin,
    personId: rikishi.personId,
    avatarConfig: rikishi.avatarConfig,
    nationality: rikishi.nationality,
    weight: rikishi.weight,

    careerWins: rikishi.careerWins ?? 0,
    careerLosses: rikishi.careerLosses ?? 0,
    yushoCount,
    junYushoCount,
    sanshoCount,
    kinboshiCount: rikishi.economics?.kinboshiCount ?? 0,
    totalEarnings: rikishi.economics?.totalEarnings ?? 0,

    peakRank,
    peakRankYear,
    peakDivision,
    // Lifetime counters win where present; the bounded window only sees the
    // final year, so use it as a floor for legacy objects.
    sanyakuBashoCount: Math.max(rikishi.sanyakuBashoCount ?? 0, sanyakuBasho),
    makuuchiBashoCount: Math.max(rikishi.makuuchiBashoCount ?? 0, makuuchiBasho),
    sekitoriBashoCount: Math.max(rikishi.sekitoriBashoCount ?? 0, sekitoriBasho),

    retirementYear: rikishi.retirementYear ?? 0,
    retirementReason: rikishi.retirementReason ?? "Unknown",
    isRetired: true,
    deceased: rikishi.deceased === true ? true : undefined,
    deathYear: rikishi.deceasedYear,

    // Potential verdict — post-career so fog no longer applies. The live
    // rikishi's careerPeakCA is the lifetime best; the bounded history's
    // stat snapshots only cover the final 6 basho (legacy fallback).
    peakAbility: Math.max(
      rikishi.careerPeakCA ?? 0,
      ...careerHistory
        .filter((s): s is typeof s & { stats: NonNullable<typeof s.stats> } => !!s.stats)
        .map((s) => currentAbility({ stats: s.stats })),
      currentAbility(rikishi)
    ),
    potentialAbility: rikishi.potential ? potentialAbility(rikishi) : undefined,

    yearlyAggregates,

    lineage: rikishi.lineage,
    bloodlineTraitId: rikishi.lineage?.bloodlineTraitId,

    isSummary: true,
  };
}
