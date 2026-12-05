import { type BanzukeEntry, type BashoPerformance } from "@/engine/types/banzuke";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import { kachiKoshiThreshold } from "@/engine/banzuke/banzukeHelpers";
import { OzekiKadobanState } from "@/engine/banzuke/ozekiLogic";
import {
  SEKIWAKE_OZEKI_RECLAIM_WINS,
  SEKIWAKE_33_WIN_THRESHOLD,
  KOMUSUBI_PROMOTION_WINS,
  MAEGASHIRA_PROMOTION_WINS,
  MAEGASHIRA_TOP_RANK_THRESHOLD,
  JONOKUCHI_YUSHO_TIER,
  JONOKUCHI_KACHI_TIER,
  MAKUSHITA_PROMOTION_NETWINS,
} from "@/constants/engine/banzuke";

/**
 * WS-13 — full-kyūjō landing tiers by prior division (mirrors
 * KYUJO_LANDING_FLOOR in banzukeOps): one band down, floored.
 */
const KYUJO_FLOOR_TIER_BY_DIVISION: Record<string, number> = {
  makuuchi: 6,
  juryo: 7,
  makushita: 8,
  sandanme: 9,
  jonidan: 10,
  jonokuchi: 10,
};

/**
 * Whether a Yokozuna candidate's recent yusho/jun-yusho record constitutes a
 * stat-eligible strong case (2+ yusho, or 1 yusho + 1 jun-yusho). Shared by
 * lifecycle deliberation records and UI promotion projections so the rule
 * cannot drift between engine events and displayed narrative.
 */
export function isYokozunaStrongCase(yushos: number, junYushos: number): boolean {
  return yushos >= 2 || (yushos >= 1 && junYushos >= 1);
}

/** Determines the highest tier a rikishi is allowed to occupy based on performance. */
export function bestTierAllowed(
  entry: BanzukeEntry,
  perf: BashoPerformance | undefined,
  _ozekiState: OzekiKadobanState | undefined,
  demotedOzeki: Set<string>,
  reclaimableOzeki?: Set<string>
): number {
  const reclaimable = reclaimableOzeki ?? new Set<string>();
  const rank = entry.position.rank;
  const tier = RANK_HIERARCHY[rank].tier;

  if (rank === "yokozuna") return 1;
  if (rank === "ozeki" && demotedOzeki.has(entry.rikishiId)) return 3;
  if (rank === "ozeki" && perf?.promoteToYokozuna) return 1;
  if (rank === "sekiwake" && perf?.promoteToOzeki) return 2;
  // NOTE: no single-basho wins shortcut — JSA ozeki promotion always requires
  // the ~33-wins-over-3-sanyaku-basho body of work (handled below).
  // Ozeki reclaim: demoted ozeki at sekiwake with 10+ wins can return to ozeki
  if (
    rank === "sekiwake" &&
    reclaimable.has(entry.rikishiId) &&
    (perf?.wins ?? 0) >= SEKIWAKE_OZEKI_RECLAIM_WINS
  )
    return 2;
  // 33-win Ozeki promotion: sekiwake with 10+ wins and 33+ total across 3 basho
  if (
    rank === "sekiwake" &&
    (perf?.wins ?? 0) >= SEKIWAKE_OZEKI_RECLAIM_WINS &&
    (perf?.sekiwakeThreeBashoWins ?? 0) >= SEKIWAKE_33_WIN_THRESHOLD
  )
    return 2;
  if (rank === "komusubi" && perf?.promoteToOzeki) return 2;
  if (rank === "komusubi" && (perf?.wins ?? 0) >= KOMUSUBI_PROMOTION_WINS) return 3;

  // WS-11 — jōi demotion: a make-koshi komusubi/sekiwake is no longer
  // sanyaku-eligible — he drops to the maegashira band (the bounded jōi
  // cushion in scoreBanzukeCandidates softens how deep he lands).
  if ((rank === "komusubi" || rank === "sekiwake") && perf && (perf.losses ?? 0) > (perf.wins ?? 0))
    return 5;

  if (rank === "maegashira") {
    const wins = perf?.wins ?? 0;
    if (perf?.yusho) return 3;
    if (
      (entry.position.rankNumber ?? 99) <= MAEGASHIRA_TOP_RANK_THRESHOLD &&
      wins >= MAEGASHIRA_PROMOTION_WINS
    )
      return 4;
  }

  // WS-11 — Juryo→Makuuchi promotion ceiling: a juryo rikishi is only
  // makuuchi-eligible when his record CLEARS J1 — rankNumber − netWins ≤ 0
  // (J1E 8-7 is an effective lock) — or he takes the juryo yūshō, which
  // lifts him into contention. Juryo's own tier is 6; makuuchi is 5.
  if (rank === "juryo") {
    const netWins = (perf?.wins ?? 0) - (perf?.losses ?? 0);
    if (perf?.yusho) return 5;
    if ((entry.position.rankNumber ?? 99) - netWins <= 0) return 5;
  }

  // WS-11 — Makushita→Juryo promotion zone: only Ms1–Ms15 can rise, and
  // the required record scales with depth (Ms1-5 KK / Ms6-10 +3 / Ms11-15
  // +5 — the real JSA exchange convention). Ms16+ can NEVER promote —
  // even a zenshō lands ~Ms5.
  if (rank === "makushita") {
    const num = entry.position.rankNumber ?? 99;
    const netWins = (perf?.wins ?? 0) - (perf?.losses ?? 0);
    const band = MAKUSHITA_PROMOTION_NETWINS.find((b) => num <= b.maxRank);
    if (band && (perf?.yusho || netWins >= band.netWins)) return 6;
  }

  // Jonokuchi special promotion: yusho → sandanme (tier 8), kachi-koshi → jonidan (tier 9)
  if (rank === "jonokuchi") {
    const wins = perf?.wins ?? 0;
    const threshold = kachiKoshiThreshold(rank);
    if (perf?.yusho) return JONOKUCHI_YUSHO_TIER;
    if (wins >= threshold) return JONOKUCHI_KACHI_TIER;
  }

  // WS-13 — a full-kyūjō (absence-dominated) record is demotion-bound:
  // the landing floor maps one band down (makuuchi→~J5, juryo→~Ms15…).
  // An absentee never holds his division nor promotes — not even via
  // the quota backstop, which pulls the next ACTIVE body instead.
  // Yokozuna and non-demoted ōzeki retain rank via their own machinery.
  if (tier > 2 && perf && (perf.absences ?? 0) > 0 && (perf.wins ?? 0) === 0) {
    const floorTier = KYUJO_FLOOR_TIER_BY_DIVISION[entry.division];
    if (floorTier !== undefined && floorTier > tier) return floorTier;
  }

  return tier;
}
