/**
 * Successor eligibility rules.
 *
 * Extracted from DynastyService.ts in the Wave 6 monolith split — the
 * eligibility responsibility: who may inherit a stable when its oyakata
 * retires. Leaf-ward by construction: pure reads over world state, no
 * calls into succession execution — execution imports eligibility, never
 * the reverse.
 */

import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { RetiredRikishiSummary } from "@/engine/types/history";
import type { Rank } from "@/engine/types/banzuke";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import { isSekitoriDivision, isYokozunaOrOzekiRank } from "@/constants/engine/rankDisplay";
import { getRikishi } from "@/engine/core/queries";
import { OYAKATA_MANDATORY_RETIREMENT_AGE } from "@/constants/engine/succession";
import { INHERIT_MAKUUCHI_BASHO, INHERIT_SEKITORI_BASHO } from "@/constants/engine/economic";

export function isSummary(entry: unknown): entry is RetiredRikishiSummary {
  return (
    !!entry && typeof entry === "object" && (entry as { isSummary?: unknown }).isSummary === true
  );
}

export function computeHighestRank(rikishi: Rikishi | RetiredRikishiSummary): Rank {
  // Summaries already carry peakRank (computed from careerHistory at summarization).
  if (isSummary(rikishi)) return rikishi.peakRank;
  let best: Rank = rikishi.rank;
  let bestTier = RANK_HIERARCHY[best]?.tier ?? 99;
  for (const snap of rikishi.careerHistory ?? []) {
    const tier = RANK_HIERARCHY[snap.rank as Rank]?.tier ?? 99;
    if (tier < bestTier) {
      best = snap.rank;
      bestTier = tier;
    }
  }
  return best;
}

export function findEligibleSuccessors(world: WorldState, heyaId: string): string[] {
  const eligible: string[] = [];
  // A retiree already holding an oyakata chair is not a free heir — the
  // historical-legends pool below would re-pick the same man for every
  // heya needing a successor in one batch, minting the SAME deterministic
  // oyakata_promoted_${id} key for several stables (v15 dangle: 3 heyas →
  // 1 oyakata entity; any later removal dangles the rest).
  const chairedRikishiIds = new Set<string>();
  for (const o of world.oyakata?.values() ?? []) {
    if (o.formerRikishiId) chairedRikishiIds.add(o.formerRikishiId);
  }

  // 1. Current roster & alumni
  for (const rikishiId of world.activeRikishiIds) {
    const rikishi = getRikishi(world, rikishiId);
    if (!rikishi) continue;
    // A candidate already at/past the mandatory retirement age cannot take
    // the chair — he would be forced straight back out, minting one-year
    // lame-duck reigns (the 65-rule leak: historical legends appointed at
    // 65+ exited at 66).
    if (world.year - rikishi.birthYear >= OYAKATA_MANDATORY_RETIREMENT_AGE) continue;
    const isSekitori = isSekitoriDivision(rikishi.division);
    // WS-6 — inherit is the LOWEST ladder tier: 12 makuuchi or 20 sekitori
    // basho (career juryo-lifers like Kanechika qualify; fresh J13s don't).
    // careerHistory is truncated to the last 6 basho, so the bar is
    // unreachable from the window alone — read the lifetime counters and
    // fall back to the window only for legacy objects that predate them.
    const history = rikishi.careerHistory ?? [];
    let windowSekitori = 0;
    let windowMakuuchi = 0;
    for (const h of history) {
      if (h.division === "makuuchi" || h.division === "juryo") windowSekitori++;
      if (h.division === "makuuchi") windowMakuuchi++;
    }
    const sekitoriBasho = rikishi.sekitoriBashoCount ?? windowSekitori;
    const makuuchiBasho = rikishi.makuuchiBashoCount ?? windowMakuuchi;
    const meetsInheritBar =
      makuuchiBasho >= INHERIT_MAKUUCHI_BASHO || sekitoriBasho >= INHERIT_SEKITORI_BASHO;
    // Elite candidates: seasoned current sekitori or qualifying alumni.
    if (rikishi.heyaId === heyaId && isSekitori && meetsInheritBar) {
      eligible.push(rikishi.id);
      continue;
    }

    const wasAlumnus = rikishi.heyaHistory?.some((h) => h.heyaId === heyaId);
    if (wasAlumnus && meetsInheritBar) {
      eligible.push(rikishi.id);
    }
  }

  // 1.5. Drought Fallback: Senior Makushita from current roster
  if (eligible.length === 0) {
    for (const rikishiId of world.activeRikishiIds) {
      const rikishi = getRikishi(world, rikishiId);
      if (!rikishi) continue;
      if (
        rikishi.heyaId === heyaId &&
        rikishi.division === "makushita" &&
        world.year - rikishi.birthYear < OYAKATA_MANDATORY_RETIREMENT_AGE &&
        (rikishi.rankNumber || 99) <= 10
      ) {
        eligible.push(rikishi.id);
      }
    }
  }

  // 2. Fallback: Check historical rikishi (retired legends)
  if (eligible.length === 0 && world.historicalRikishi) {
    for (const [id, r] of world.historicalRikishi) {
      if (chairedRikishiIds.has(id)) continue;
      // Retired legends keep aging in the chair too — an elder statesman
      // past the mandatory age is not a viable successor.
      if (!isSummary(r) && world.year - r.birthYear >= OYAKATA_MANDATORY_RETIREMENT_AGE) continue;
      const highestRank = computeHighestRank(r);
      if (isYokozunaOrOzekiRank(highestRank)) {
        eligible.push(id);
      }
    }
  }

  return eligible;
}
