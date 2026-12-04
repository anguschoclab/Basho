/**
 * LeaguePerception.ts
 * ===================
 * Builds a league-wide derived view from the current WorldState.
 * The output is intentionally banded/derived (no hidden raw values) so it can
 * be used by NPC and player strategic planners without leaking cheat information.
 */

import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import { NPC_FALLBACK_MONTHLY_BURN_ESTIMATE } from "@/constants/engine/economic";
import type { Id } from "@/engine/types/common";
import type {
  DivisionPressure,
  LeaguePerception,
  YushoRaceSnapshot,
  RivalryCluster,
} from "@/engine/npc/types";
import { getRikishi } from "@/engine/core/queries";
import { buildMetaPerception } from "@/engine/npc/MetaPerception";

const ACTIVE_DIVISIONS = [
  "makuuchi",
  "juryo",
  "makushita",
  "sandanme",
  "jonidan",
  "jonokuchi",
] as const;

function getStanding(
  world: WorldState,
  rikishiId: Id
): { wins: number; losses: number } | undefined {
  return world.competition.basho?.standings?.get(rikishiId);
}

function activeRikishiInDivision(world: WorldState, division: string): Rikishi[] {
  const out: Rikishi[] = [];
  for (const id of world.activeRikishiIds) {
    const r = getRikishi(world, id);
    if (r && !r.isRetired && r.division === division) out.push(r);
  }
  return out;
}

function buildDivisionPressure(world: WorldState, division: string): DivisionPressure {
  const basho = world.competition.basho;
  const rikishi = activeRikishiInDivision(world, division);
  const withRecords = [];
  for (const r of rikishi) {
    const st = getStanding(world, r.id);
    const wins = st?.wins ?? 0;
    const losses = st?.losses ?? 0;
    if (wins > 0 || losses > 0) {
      withRecords.push({
        rikishiId: r.id,
        shikona: r.shikona,
        wins,
        losses,
      });
    }
  }

  const sorted = [...withRecords].sort((a, b) => {
    const netA = a.wins - a.losses;
    const netB = b.wins - b.losses;
    if (netB !== netA) return netB - netA;
    return b.wins - a.wins;
  });

  const daysRemaining = basho ? Math.max(0, 15 - basho.day) : 0;
  const leaders = sorted.slice(0, 3);
  const relegationLine = sorted.slice(-3);
  const topWinRate = leaders[0]?.wins ?? 0;
  const secondWinRate = leaders[1]?.wins ?? -1;
  const hasActiveYushoRace =
    sorted.length > 0 && daysRemaining > 0 && topWinRate - secondWinRate <= 1;

  return {
    division,
    leaders,
    relegationLine,
    hasActiveYushoRace,
    daysRemaining,
  };
}

function buildYushoRace(world: WorldState): YushoRaceSnapshot {
  const basho = world.competition.basho;
  if (!basho || world.cyclePhase !== "active_basho") {
    return { leaders: [], isClinched: false };
  }

  const leaders: YushoRaceSnapshot["leaders"] = [];
  for (const [rikishiId, record] of basho.standings.entries()) {
    const r = getRikishi(world, rikishiId);
    if (!r || r.division !== "makuuchi") continue;
    if (record.wins === 0 && record.losses === 0) continue;
    leaders.push({
      rikishiId,
      shikona: r.shikona,
      wins: record.wins,
      losses: record.losses,
    });
  }

  leaders.sort((a, b) => {
    const netA = a.wins - a.losses;
    const netB = b.wins - b.losses;
    if (netB !== netA) return netB - netA;
    return b.wins - a.wins;
  });

  const top = leaders[0];
  const isClinched =
    basho.day >= 15 && top !== undefined && leaders.slice(1).every((l) => l.wins < top.wins);

  return { leaders: leaders.slice(0, 3), isClinched };
}

function buildFinanciallyFragileHeyas(world: WorldState): Id[] {
  const ids: Id[] = [];
  if (world.recruitment.perceptionCache) {
    for (const [heyaId, snapshot] of Object.entries(world.recruitment.perceptionCache)) {
      if (snapshot.runwayBand === "desperate" || snapshot.runwayBand === "critical") {
        ids.push(heyaId);
      }
    }
  }
  // Fallback heuristic when perception cache is missing.
  if (ids.length === 0) {
    for (const [heyaId, heya] of world.heyas.entries()) {
      const monthlyBurn = NPC_FALLBACK_MONTHLY_BURN_ESTIMATE;
      const runwayMonths = (heya.funds ?? 0) / monthlyBurn;
      if (runwayMonths < 2) ids.push(heyaId);
    }
  }
  return ids;
}

function buildRivalryClusters(world: WorldState): RivalryCluster[] {
  const clusters: Record<Id, RivalryCluster> = {};
  const clusterRivalSets: Record<Id, Set<Id>> = {};
  if (!world.narrative.rivalriesState?.pairs) return [];

  for (const pair of Object.values(world.narrative.rivalriesState.pairs)) {
    if (pair.heat < 40) continue;
    for (const [keyId, rivalId] of [
      [pair.aId, pair.bId],
      [pair.bId, pair.aId],
    ] as const) {
      if (!clusters[keyId]) {
        clusters[keyId] = { keyRikishiId: keyId, rivalIds: [], averageHeat: 0 };
        clusterRivalSets[keyId] = new Set();
      }
      if (!clusterRivalSets[keyId].has(rivalId)) {
        clusterRivalSets[keyId].add(rivalId);
        clusters[keyId].rivalIds.push(rivalId);
        clusters[keyId].averageHeat += pair.heat;
      }
    }
  }

  const result: RivalryCluster[] = [];
  for (const c of Object.values(clusters)) {
    result.push({
      ...c,
      averageHeat: c.rivalIds.length ? c.averageHeat / c.rivalIds.length : 0,
    });
  }
  return result.sort((a, b) => b.averageHeat - a.averageHeat);
}

function topRecruitAvailable(world: WorldState): boolean {
  if (!world.recruitment.talentPool?.candidates) return false;
  return Object.values(world.recruitment.talentPool.candidates).some(
    (c) => c.isEmergentProdigy || c.tags?.includes("amateur_star")
  );
}

export function emptyLeaguePerception(world: WorldState): LeaguePerception {
  return {
    generatedAtWeek: world.week,
    generatedAtYear: world.year,
    divisionPressures: {},
    yushoRace: { leaders: [], isClinched: false },
    financiallyFragileHeyas: [],
    rivalryClusters: [],
    topRecruitAvailable: false,
  };
}

/**
 * Build a league-wide perception snapshot.
 * Safe to call outside active basho (returns empty pressure data).
 */
export function buildLeaguePerception(world: WorldState): LeaguePerception {
  const divisionPressures: Record<string, DivisionPressure> = {};
  for (const division of ACTIVE_DIVISIONS) {
    divisionPressures[division] = buildDivisionPressure(world, division);
  }

  return {
    generatedAtWeek: world.week,
    generatedAtYear: world.year,
    divisionPressures,
    yushoRace: buildYushoRace(world),
    financiallyFragileHeyas: buildFinanciallyFragileHeyas(world),
    rivalryClusters: buildRivalryClusters(world),
    topRecruitAvailable: topRecruitAvailable(world),
    ichimonLeaders: buildIchimonLeaders(world),
    meta: buildMetaPerception(world),
  };
}

/**
 * Banded ichimon leadership: the heya with the most political capital in each
 * faction. Bands keep this within the A7.1 no-raw-values contract.
 */
function buildIchimonLeaders(world: WorldState): LeaguePerception["ichimonLeaders"] {
  const leaders: NonNullable<LeaguePerception["ichimonLeaders"]> = {};
  const best = new Map<string, { heyaId: string; capital: number }>();
  for (const heya of world.heyas.values()) {
    if (!heya.ichimon) continue;
    const capital = heya.politicalCapital ?? 0;
    const cur = best.get(heya.ichimon);
    if (!cur || capital > cur.capital) {
      best.set(heya.ichimon, { heyaId: heya.id, capital });
    }
  }
  for (const [ichimon, entry] of best) {
    leaders[ichimon] = {
      heyaId: entry.heyaId,
      capitalBand: entry.capital >= 80 ? "dominant" : entry.capital >= 50 ? "strong" : "modest",
    };
  }
  return leaders;
}
