/**
 * RecapAttendanceSection.tsx
 *
 * Post-basho commercial outcome: totals, sellout/full-house counts, final
 * streak positions, gross gate revenue, and the 15-day strip. Renders only
 * persisted facts — nothing when the result carries no attendance.
 */

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users } from "lucide-react";
import { formatYen } from "@/lib/engineUtils";
import type { BashoAttendanceSummary } from "@/engine/types/attendance";

function formatCount(n: number): string {
  return n.toLocaleString("en-US");
}

export function RecapAttendanceSection({
  attendance,
}: {
  attendance: BashoAttendanceSummary | undefined;
}) {
  if (!attendance) return null;

  return (
    <Card className="paper">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="h-5 w-5" />
          Attendance
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <div className="text-xs text-muted-foreground">Total attendance</div>
            <div className="tabular-nums font-medium">{formatCount(attendance.totalAttendance)}</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Avg daily crowd</div>
            <div className="tabular-nums font-medium">
              {formatCount(Math.round(attendance.averageDailyAttendance))} (
              {attendance.averageOccupancyPct.toFixed(1)}%)
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Sellout days</div>
            <div className="tabular-nums font-medium">{attendance.selloutDays} / 15</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Full-house days</div>
            <div className="tabular-nums font-medium">{attendance.fullHouseDays} / 15</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <div className="text-xs text-muted-foreground">Gross gate (ticket sales)</div>
            <div className="tabular-nums font-medium">{formatYen(attendance.totalGateRevenue)}</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Sellout streak</div>
            <div className="tabular-nums font-medium">{attendance.selloutStreakAtEnd} days</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Full-house streak</div>
            <div className="tabular-nums font-medium">{attendance.fullHouseStreakAtEnd} days</div>
          </div>
        </div>

        <div>
          <div className="text-xs text-muted-foreground mb-1">Day by day</div>
          <div data-testid="attendance-day-strip" className="flex gap-1">
            {attendance.days.map((d) => (
              <div
                key={d.day}
                title={`Day ${d.day}: ${formatCount(d.turnstileAttendance)} (${d.occupancyPct}%)${d.sellout ? " — sellout" : ""}${d.fullHouse ? " — full house" : ""}`}
                className={`h-6 flex-1 rounded-xs ${
                  d.sellout
                    ? "bg-success"
                    : d.fullHouse
                      ? "bg-warning"
                      : "bg-muted"
                }`}
              />
            ))}
          </div>
          <div className="mt-1 flex gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-xs bg-success" /> Sellout
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-xs bg-warning" /> Full house
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-xs bg-muted" /> Open seats
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
