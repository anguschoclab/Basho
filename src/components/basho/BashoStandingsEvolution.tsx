/**
 * BashoStandingsEvolution.tsx
 * ===========================
 * Line chart showing cumulative wins per day for top competitors
 * during an active basho tournament.
 */

import { primitiveText } from "@/presenters/format";
import { useMemo } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { resolveAvatar, rikishiStageInput } from "@/presenters/projections/avatarProjections";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";
import type { MatchSchedule } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";
import { computeStandingsEvolution } from "@/components/basho/computeStandingsEvolution";
import { CHART_SERIES } from "@/constants/ui/drawingPalette";
import { RikishiIdentityLink } from "@/components/shared/RikishiEntityLink";

/** Color palette cycling through primary + 7 accent colors */
const LINE_COLORS = [
  "hsl(var(--primary))",
  CHART_SERIES[0],
  CHART_SERIES[1],
  CHART_SERIES[2],
  CHART_SERIES[3],
  CHART_SERIES[4],
  CHART_SERIES[5],
  CHART_SERIES[6],
];

interface BashoStandingsEvolutionProps {
  basho: {
    day: number;
    matches?: MatchSchedule[];
    standings: Map<string, { wins: number; losses: number }>;
  };
  rikishiMap: Map<string, Rikishi>;
  maxLines?: number;
  /** Current world year — drives avatar stage derivation. */
  currentYear?: number;
}

export function BashoStandingsEvolution({
  basho,
  rikishiMap,
  maxLines = 8,
  currentYear = DEFAULT_START_YEAR,
}: BashoStandingsEvolutionProps) {
  const { data, topIds } = useMemo(
    () => computeStandingsEvolution(basho, rikishiMap, maxLines),
    [basho, rikishiMap, maxLines]
  );

  // Labels for the lines (shikona or fallback to id)
  const lineLabels = useMemo(
    () => topIds.map((id) => rikishiMap.get(id)?.shikona ?? id),
    [topIds, rikishiMap]
  );

  // Leader chips with pre-resolved avatars — keeps JSX free of nested conditionals
  const leaderChips = useMemo(
    () =>
      topIds.slice(0, 4).flatMap((id) => {
        const r = rikishiMap.get(id);
        if (!r) return [];
        const rec = basho.standings.get(id);
        return [
          {
            id,
            rikishi: r,
            record: rec ? `${rec.wins}-${rec.losses}` : undefined,
            avatar: resolveAvatar({
              id: r.id,
              stored: r.avatarConfig,
              nationality: r.nationality,
              ...rikishiStageInput(r, currentYear),
            }),
          },
        ];
      }),
    [topIds, rikishiMap, basho.standings, currentYear]
  );

  const isEmpty = data.length === 0;

  return (
    <Card className="paper">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Tournament Standings Evolution
        </CardTitle>
        <CardDescription className="text-xs">Cumulative wins by day</CardDescription>
      </CardHeader>
      <CardContent>
        {isEmpty ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            Standings evolution available after Day 2.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-3 pb-3">
              {leaderChips.map((chip) => (
                <div key={chip.id} className="flex items-center gap-1.5 text-xs">
                  <RikishiIdentityLink
                    id={chip.id}
                    name={chip.rikishi.shikona}
                    fallback={chip.rikishi.shikona}
                    avatar={chip.avatar}
                    size="xs"
                    className="font-medium"
                  />
                  {chip.record && (
                    <span className="text-muted-foreground tabular-nums">{chip.record}</span>
                  )}
                </div>
              ))}
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={{ top: 4, right: 16, left: 0, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                  <XAxis
                    dataKey="day"
                    type="number"
                    domain={[1, 15]}
                    ticks={[1, 3, 5, 7, 9, 11, 13, 15]}
                    tick={{ fontSize: 11 }}
                    label={{ value: "Day", position: "insideBottom", offset: -8, fontSize: 11 }}
                  />
                  <YAxis
                    domain={[0, 15]}
                    ticks={[0, 3, 6, 9, 12, 15]}
                    tick={{ fontSize: 11 }}
                    label={{
                      value: "Wins",
                      angle: -90,
                      position: "insideLeft",
                      offset: 10,
                      fontSize: 11,
                    }}
                    width={36}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "6px",
                      fontSize: "12px",
                    }}
                    labelFormatter={(label) => `Day ${primitiveText(label)}`}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }}
                    iconType="circle"
                    iconSize={8}
                  />
                  {lineLabels.map((label, idx) => (
                    <Line
                      key={label}
                      type="monotone"
                      dataKey={label}
                      stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4 }}
                      isAnimationActive={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
