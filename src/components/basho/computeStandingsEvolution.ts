import type { MatchSchedule } from "@/engine/types/basho";
import { sortStandings } from "@/presenters/reads";

type ChartDataPoint = { day: number } & Record<string, number>;

interface StandingsEvolutionInput {
  day: number;
  /**
   * Canonical flat match list — the shape the live engine actually writes
   * (simulateBoutsForDay writes `result` per match as bouts resolve). The
   * legacy `results: BoutResult[][]` grid has no writer anywhere in the
   * codebase, so deriving from it left this chart permanently empty.
   */
  matches?: MatchSchedule[];
  standings: Map<string, { wins: number; losses: number }>;
}

interface RikishiRef {
  id: string;
  shikona: string;
  rank: string;
  rankNumber?: number;
}

export function computeStandingsEvolution(
  basho: StandingsEvolutionInput,
  rikishiMap: Map<string, RikishiRef>,
  maxLines: number = 8
): { data: ChartDataPoint[]; topIds: string[] } {
  if (!basho.matches || basho.matches.length === 0 || basho.day < 2) {
    return { data: [], topIds: [] };
  }

  // Only resolved, non-maezumo bouts count — maezumo never writes standings,
  // and future/unresolved matches carry no result.
  const resolved = basho.matches.filter((m) => m.result != null && !m.isMaezumoBout);
  if (resolved.length === 0) {
    return { data: [], topIds: [] };
  }

  const standingsEntries = Array.from(basho.standings.entries());
  const sorted = sortStandings(standingsEntries.map(([id, rec]) => ({ id, ...rec }))).slice(
    0,
    maxLines
  );
  const topIds = sorted.map((s) => s.id);
  const topIdSet = new Set(topIds);

  const cumulative: Record<string, number> = {};
  topIds.forEach((id) => (cumulative[id] = 0));

  // Group resolved bouts by basho day once — the flat array spans every
  // division, exactly as the legacy results grid did.
  const winsByDay = new Map<number, string[]>();
  for (const m of resolved) {
    const result = m.result;
    if (!result || !topIdSet.has(result.winnerRikishiId)) continue;
    const list = winsByDay.get(m.day) ?? [];
    list.push(result.winnerRikishiId);
    winsByDay.set(m.day, list);
  }

  const daysToShow = Math.min(basho.day, 15);
  const chartData: ChartDataPoint[] = [];

  for (let d = 1; d <= daysToShow; d++) {
    for (const winnerId of winsByDay.get(d) ?? []) {
      cumulative[winnerId] = (cumulative[winnerId] ?? 0) + 1;
    }

    const point: ChartDataPoint = { day: d };
    for (const id of topIds) {
      const rikishi = rikishiMap.get(id);
      const label = rikishi?.shikona ?? id;
      point[label] = cumulative[id] ?? 0;
    }
    chartData.push(point);
  }

  return { data: chartData, topIds };
}
