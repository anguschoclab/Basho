/**
 * AttendanceCard.tsx
 *
 * Live basho crowd card — paid tickets vs turnstile crowd as distinct lines,
 * with the real fudatome (sellout) / man'in onrei (full house) distinction.
 * Renders nothing when no persisted attendance exists: never a fallback,
 * never a forecast.
 */

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users } from "lucide-react";
import type { BashoAttendanceProjection } from "@/presenters/uiDigestTypes";

function formatCount(n: number): string {
  return n.toLocaleString("en-US");
}

export function AttendanceCard({
  attendance,
}: {
  attendance: BashoAttendanceProjection | undefined;
}) {
  if (!attendance) return null;

  return (
    <Card className="paper">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Users className="h-4 w-4" />
          Crowd — Day {attendance.day}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-muted-foreground">Paid tickets</span>
          <span className="tabular-nums font-medium">
            {formatCount(attendance.ticketsSold)}
            {attendance.sellout && (
              <span className="ml-2 rounded bg-success/15 px-1.5 py-0.5 text-xs font-semibold text-success">
                Sellout
              </span>
            )}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-muted-foreground">Crowd</span>
          <span className="tabular-nums font-medium">
            {formatCount(attendance.turnstileAttendance)} /{" "}
            {formatCount(attendance.spectatorCapacity)} ({attendance.occupancyPct.toFixed(1)}%)
            {attendance.fullHouse && (
              <span className="ml-2 rounded bg-warning/15 px-1.5 py-0.5 text-xs font-semibold text-warning">
                Full house
              </span>
            )}
          </span>
        </div>
        {!attendance.sellout && !attendance.fullHouse && (
          <div className="text-xs text-muted-foreground">Open seats</div>
        )}
        {(attendance.selloutStreak > 1 || attendance.fullHouseStreak > 1) && (
          <div className="border-t pt-2 text-xs text-muted-foreground space-y-1">
            {attendance.selloutStreak > 1 && (
              <div className="flex justify-between">
                <span>Sellout streak</span>
                <span className="tabular-nums">{attendance.selloutStreak} days</span>
              </div>
            )}
            {attendance.fullHouseStreak > 1 && (
              <div className="flex justify-between">
                <span>Full-house streak</span>
                <span className="tabular-nums">{attendance.fullHouseStreak} days</span>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
