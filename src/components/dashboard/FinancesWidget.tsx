import { Coins, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { formatYen } from "@/lib/engineUtils";
import { BaseWidget } from "@/components/dashboard/BaseWidget";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  Tooltip,
  ReferenceLine,
  ReferenceDot,
  XAxis,
} from "recharts";
import { useFinancesData } from "@/hooks/useFinancesData";

type WeeklyFinances = ReturnType<typeof useFinancesData>["finances"];

/** Tooltip copy: the forward points are a recurring weekly-model projection;
    only the Now point is a recorded balance — say so explicitly. */
function FinanceTooltipContent({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value: number; payload: { projected?: boolean } }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const pt = payload[0].payload;
  return (
    <div className="bg-background border border-border rounded px-2 py-1 text-[10px] font-bold shadow">
      <span className="opacity-60">{label}</span> {formatYen(payload[0].value as number)}{" "}
      {pt.projected && (
        <span className="ml-1 text-muted-foreground">projected — recurring weekly model</span>
      )}
      {!pt.projected && <span className="ml-1 text-muted-foreground">recorded balance</span>}
    </div>
  );
}

/** Bottom mini-stats: weekly revenue, burn, and net from the canonical breakdown. */
function FinanceStatsGrid({ finances }: { finances: WeeklyFinances }) {
  const net = (finances?.revenue ?? 0) - (finances?.expenses ?? 0);
  const isPositive = net >= 0;
  return (
    <div className="grid grid-cols-3 gap-2">
      <div className="p-2 rounded-md bg-muted/30 border border-border/50">
        <div className="flex items-center gap-1 text-[10px] font-mono font-bold text-muted-foreground tracking-tight">
          <ArrowUpRight className="h-3 w-3 text-success" />
          Revenue
        </div>
        <div className="text-sm font-bold tabular-nums">{formatYen(finances?.revenue ?? 0)}</div>
      </div>
      <div className="p-2 rounded-md bg-muted/30 border border-border/50">
        <div className="flex items-center gap-1 text-[10px] font-mono font-bold text-muted-foreground tracking-tight">
          <ArrowDownRight className="h-3 w-3 text-destructive" />
          Burn
        </div>
        <div className="text-sm font-bold tabular-nums">{formatYen(finances?.expenses ?? 0)}</div>
      </div>
      <div className="p-2 rounded-md bg-muted/30 border border-border/50">
        <div className="flex items-center gap-1 text-[10px] font-mono font-bold text-muted-foreground tracking-tight">
          {isPositive ? (
            <ArrowUpRight className="h-3 w-3 text-success" />
          ) : (
            <ArrowDownRight className="h-3 w-3 text-destructive" />
          )}
          Net/wk
        </div>
        <div
          className={`text-sm font-bold tabular-nums ${isPositive ? "text-success" : "text-destructive"}`}
        >
          {isPositive ? "+" : ""}
          {formatYen(net)}
        </div>
      </div>
    </div>
  );
}

/** finances widget. */
export function FinancesWidget() {
  const { heya, config, finances, history, headerAction } = useFinancesData();

  if (!heya) return null;

  return (
    <BaseWidget title="Finances" icon={Coins} headerAction={headerAction}>
      <div className="space-y-4">
        {/* Top: Status & Runway */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg ${config.bgAccent}`}>
              <config.icon className={`h-5 w-5 ${config.color}`} />
            </div>
            <div>
              <div className="text-xs text-muted-foreground font-mono font-bold tracking-tight">
                Status
              </div>
              <div className={`text-lg font-bold leading-none ${config.color}`}>{config.label}</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-muted-foreground font-mono font-bold tracking-tight">
              Balance
            </div>
            <div className="text-lg font-bold leading-none tabular-nums">
              {formatYen(heya.funds)}
            </div>
          </div>
        </div>

        {/* Middle: Sparkline Area Chart — the trend is a recurring weekly-model
            projection except for the single recorded Now point, so the series
            is dashed/desaturated and the recorded balance is anchored with a
            solid marker. */}
        <div className="h-24 w-full bg-muted/20 rounded-lg overflow-hidden border border-border/30">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={history} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="colorFunds" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="name" hide />
              <ReferenceLine
                y={0}
                stroke="hsl(var(--destructive))"
                strokeDasharray="3 3"
                strokeOpacity={0.5}
              />
              <ReferenceDot
                x="Now"
                y={heya.funds}
                r={4}
                fill="hsl(var(--primary))"
                stroke="hsl(var(--background))"
                strokeWidth={2}
              />
              <Tooltip content={<FinanceTooltipContent />} />
              <Area
                type="monotone"
                dataKey="value"
                stroke="hsl(var(--primary))"
                strokeOpacity={0.7}
                fillOpacity={0.5}
                fill="url(#colorFunds)"
                strokeWidth={2}
                strokeDasharray="6 3"
                animationDuration={1500}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Legend: one recorded balance point vs the forward weekly-model projection. */}
        <div className="flex items-center gap-4 text-[10px] font-mono text-muted-foreground tracking-tight">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-primary" />
            Recorded now
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-4 border-t-2 border-dashed border-primary/70" />
            Projected weekly model — recurring, not a forecast of fact
          </span>
        </div>

        {/* Bottom: Mini Stats */}
        <FinanceStatsGrid finances={finances} />

        {heya.riskIndicators?.financial && (
          <div className="text-[10px] text-destructive font-bold bg-destructive/10 px-2 py-1.5 rounded border border-destructive/20 uppercase tracking-tight animate-pulse">
            ⚠ HIGH INSOLVENCY RISK — LIQUIDITY CRISIS
          </div>
        )}
      </div>
    </BaseWidget>
  );
}
