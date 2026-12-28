/**
 * src/engine/matchmaking/LowerDivisionSwiss.ts
 * ==========================================
 * Swiss-style matchmaking for 7-bout divisions (Makushita, Sandanme, Jonidan, Jonokuchi)
 *
 * Phase 1 (Days 1-2): Rank-Based Matching
 * Phase 2 (Days 3-13): Record-Based Swiss Matching
 *
 * Key differences from Makuuchi Swiss:
 * - No San'yaku gauntlet (no yokozuna/ozeki in lower divisions)
 * - Simpler rank-based phase (days 1-2 instead of days 1-7)
 * - Record matching starts earlier (day 3 vs day 8)
 * - 3-3 on day 13 is critical kachi-koshi bout (equivalent to 7-7 in Makuuchi)
 * - 7 total bouts instead of 15
 */

import type { BashoState } from "@/engine/types/basho";
import type { Division } from "@/engine/types/banzuke";
import type { Rikishi } from "@/engine/types/rikishi";
import type { RivalriesState } from "@/constants/engine/rivalry";
import { EIGHTH_BOUT_DAY } from "@/constants/engine/matchmaking";
import {
  type MatchPairing,
  type MatchmakingRules,
} from "@/engine/matchmaking/MatchmakingPhases";
import { toIdMap } from "@/engine/utils/index";
import { maxWinsInDivision } from "@/engine/basho/scopedStandings";
import { buildFacedSet, tryPair, type TryPairOptions } from "@/engine/matchmaking/swissShared";
import {
  swissPairOrdinal,
  pairByProximity,
  pairWinBuckets,
} from "@/engine/matchmaking/swissCore";

// ── Phase 2 pre-hook — Day 13: 3-3 kachi-koshi priority ─────────────────────

/**
 * Day 13 (the eighth/deciding bout for 7-bout divisions): pair 3-3 rikishi
 * adjacently in ordinal order before the general win-bucket machinery runs.
 * Lower-division-specific — sekitori has its own contender phases.
 * Mutates `paired`.
 */
function pairKachiKoshiPriority(
  basho: BashoState,
  pool: Rikishi[],
  facedSet: Set<string>,
  paired: Set<string>,
  day: number,
  tryOpts?: TryPairOptions
): MatchPairing[] {
  const pairings: MatchPairing[] = [];
  const standings = basho.standings;

  const threeThreePool: Rikishi[] = [];
  for (const r of pool) {
    const rec = standings?.get(r.id) ?? { wins: 0, losses: 0 };
    if (rec.wins === 3 && !paired.has(r.id)) threeThreePool.push(r);
  }
  threeThreePool.sort((a, b) => swissPairOrdinal(a, day) - swissPairOrdinal(b, day));

  for (let i = 0; i < threeThreePool.length - 1; i += 2) {
    const a = threeThreePool[i];
    const b = threeThreePool[i + 1];
    const p = tryPair(basho, a, b, facedSet, paired, tryOpts);
    if (p) {
      pairings.push({ ...p, reasons: [...p.reasons, "kachi_koshi_priority"] });
      paired.add(a.id);
      paired.add(b.id);
    }
  }

  return pairings;
}

// ── Lower Division Drama Scoring (3.3) ─────────────────────────────────────────

/**
 * Scores drama for 7-bout lower divisions.
 * Adapts the makuuchi drama labels for the shorter format:
 * - 3-3 on Day 13 = kachi-koshi showdown (equivalent to 7-7 Day 15)
 * - Winless on Day 4+ (equivalent to Day 5+ in makuuchi)
 * - Rookie vs veteran and archetype clash apply regardless of division
 */
function scoreLowerDivisionDrama(
  a: Rikishi,
  b: Rikishi,
  day: number,
  standings: Map<string, { wins: number; losses: number }>,
  rikishiLookup?: Map<string, Rikishi>
): import("@/engine/matchmaking/DramaMatchmaker").DramaContext | null {
  const aRecord = standings.get(a.id) ?? { wins: 0, losses: 0 };
  const bRecord = standings.get(b.id) ?? { wins: 0, losses: 0 };

  // Day 13: 3-3 kachi-koshi showdown (highest drama in lower divisions)
  if (
    day === EIGHTH_BOUT_DAY &&
    aRecord.wins === 3 &&
    aRecord.losses === 3 &&
    bRecord.wins === 3 &&
    bRecord.losses === 3
  ) {
    return {
      label: "make_or_break",
      score: 100,
      reason: "kachi_koshi_showdown_day13_lower",
    };
  }

  // Yusho decider: both rikishi undefeated or within 1 win of leader (day 5+).
  // The scan MUST scope to the bout's division — basho.standings is one flat
  // table across every division, and the makuuchi 15-bout win totals dominate
  // a flat scan so completely that lower-division contenders are never within
  // one win of it: the decider label was dead on arrival until scoped (§3).
  const leaderWins = rikishiLookup
    ? maxWinsInDivision(standings, rikishiLookup, a.division)
    : 0;
  if (day >= 5 && leaderWins >= 4) {
    const aIsContender = leaderWins - aRecord.wins <= 1;
    const bIsContender = leaderWins - bRecord.wins <= 1;
    if (aIsContender && bIsContender) {
      return {
        label: "yusho_decider",
        score: 85,
        reason: "lower_division_yusho_contender_matchup",
      };
    }
  }

  // Archetype clash: opposing archetype families face off
  const aArchetype = a.combatProfile?.archetype;
  const bArchetype = b.combatProfile?.archetype;
  if (aArchetype && bArchetype) {
    const isPushVsBelt =
      (aArchetype === "tsuppari" && bArchetype === "yotsu") ||
      (aArchetype === "yotsu" && bArchetype === "tsuppari") ||
      (aArchetype === "oshi" && bArchetype === "yotsu") ||
      (aArchetype === "yotsu" && bArchetype === "oshi");
    if (isPushVsBelt) {
      return {
        label: "archetype_clash",
        score: 60,
        reason: `archetype_clash_${aArchetype}_vs_${bArchetype}`,
      };
    }
  }

  // Rookie vs veteran: young debutant vs established veteran
  const aIsRookie = a.careerWins + a.careerLosses < 5;
  const bIsRookie = b.careerWins + b.careerLosses < 5;
  const aIsVeteran = a.careerWins + a.careerLosses > 100;
  const bIsVeteran = b.careerWins + b.careerLosses > 100;
  if ((aIsRookie && bIsVeteran) || (bIsRookie && aIsVeteran)) {
    return {
      label: "rookie_vs_veteran",
      score: 55,
      reason: "rookie_vs_veteran_lower",
    };
  }

  // Winless warrior: rikishi still winless on day 4+
  if (day >= 4 && (aRecord.wins === 0 || bRecord.wins === 0)) {
    return {
      label: "winless_warrior",
      score: 45,
      reason: "winless_streak_lower",
    };
  }

  // Streak breaker: one rikishi on a 3+ win streak (lower threshold for 7-bout)
  const aStreak = (a as Rikishi & { winStreak?: number }).winStreak ?? 0;
  const bStreak = (b as Rikishi & { winStreak?: number }).winStreak ?? 0;
  if (aStreak >= 3 || bStreak >= 3) {
    return {
      label: "streak_breaker",
      score: 50,
      reason: `win_streak_${Math.max(aStreak, bStreak)}_lower`,
    };
  }

  return null;
}

/**
 * Applies drama budget post-processing for lower division pairings.
 * Adds drama labels to pairing reasons for narrative context.
 */
function applyLowerDivisionDramaLabels(
  pairings: MatchPairing[],
  rikishiMap: Map<string, Rikishi>,
  day: number,
  standings: Map<string, { wins: number; losses: number }>
): MatchPairing[] {
  const out: MatchPairing[] = [];
  for (const p of pairings) {
    if (p.reasons.some((r: string) => r.startsWith("drama_"))) {
      out.push(p);
      continue;
    }
    const east = rikishiMap.get(p.eastId);
    const west = rikishiMap.get(p.westId);
    const drama = east && west ? scoreLowerDivisionDrama(east, west, day, standings, rikishiMap) : null;
    out.push(
      drama && drama.score > 0 ? { ...p, reasons: [...p.reasons, `drama_${drama.label}`] } : p
    );
  }
  return out;
}

// ── Public: buildLowerDivisionSwiss ─────────────────────────────────────────────────

/**
 * Build Swiss torikumi for 7-bout divisions.
 * Implements a two-phase Swiss system:
 *   - Days 1-2: Rank-based matching
 *   - Days 3-7: Record-based Swiss matching
 *   - Day 13: Prioritize 3-3 kachi-koshi bouts
 *
 * @param basho - Current basho state
 * @param rikishi - Pool of rikishi to schedule
 * @param options - Configuration options; `rivalriesState` enables the
 *   sekitori heat bonus — passed by the juryo crossover caller only (the
 *   true lower divisions deliberately receive none; see `tryPair`)
 * @returns Array of match pairings
 */
export function buildLowerDivisionSwiss(
  basho: BashoState,
  rikishi: Rikishi[],
  options: {
    seed: string;
    division?: Division;
    rules?: Partial<MatchmakingRules>;
    day?: number;
    rivalriesState?: RivalriesState;
    /** C11.4 — sekitori-only influence channel (juryo crossover path). */
    torikumiInfluence?: {
      registrations: readonly import("@/engine/matchmaking/torikumiInfluence").TorikumiInfluenceRegistration[];
      consumption: Map<string, number>;
    };
  }
): MatchPairing[] {
  const pool: Rikishi[] = [];
  for (const r of rikishi) {
    // W A: injured-but-entered rikishi stay in the pool — see SwissAlgorithm.
    if (r.isRetired || r.isKyujo) continue;
    if (options.division && r.division !== options.division) continue;
    pool.push(r);
  }

  const facedSet = buildFacedSet(basho);
  const day = options.day ?? basho.day ?? 1;
  const tryOpts: TryPairOptions = {
    rivalriesState: options.rivalriesState,
    day,
    rules: options.rules,
    torikumiInfluence: options.torikumiInfluence,
  };

  let raw: MatchPairing[];
  if (day <= 2) {
    raw = pairByProximity(basho, pool, facedSet, new Set(), tryOpts);
  } else {
    const paired = new Set<string>();
    const pulledUp = new Set<string>();
    raw = [];
    if (day === EIGHTH_BOUT_DAY) {
      raw.push(...pairKachiKoshiPriority(basho, pool, facedSet, paired, day, tryOpts));
    }
    raw.push(...pairWinBuckets(basho, pool, facedSet, paired, pulledUp, day, tryOpts));
  }

  // Apply drama labels for lower division narrative context (3.3)
  const rikishiMap = toIdMap(rikishi);
  const withDrama = applyLowerDivisionDramaLabels(raw, rikishiMap, day, basho.standings);

  return withDrama;
}
