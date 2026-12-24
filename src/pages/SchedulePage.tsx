import { useState, useMemo } from "react";
import { useGame } from "@/state/game/useGame";
import { AppLayout } from "@/components/layout/AppLayout";
import { TOURNAMENT_TABS } from "@/constants/ui/navigation";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Trophy } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/layout/page-shell/index";
import type { Division } from "@/engine/types/banzuke";
import { needsScheduleForDay } from "@/presenters/uiDigest";
import { BASHO_DAYS } from "@/constants/engine/calendar";
import { getRikishi } from "@/presenters/reads";
import { ScheduleFilters, ScheduleBoutList } from "@/components/basho/ScheduleSections";

/** schedule page. */
export default function SchedulePage() {
  const { state } = useGame();
  const world = state.world;
  const currentBasho = world?.competition.basho;

  const [selectedDivision, setSelectedDivision] = useState<Division>("makuuchi");
  // Manual pick is an override on the LIVE basho day — the old useState
  // initializer snapshotted the day at mount and never followed the basho
  // forward (S8-3 stale selectedDay).
  const [dayOverride, setDayOverride] = useState<number | null>(null);

  // The picker spans all 15 calendar days for every division — lower
  // divisions fight on odd days only; needsScheduleForDay marks their rest
  // days "(Rest)". (getTotalBashodays is the BOUT count, not the day range.)
  const maxDays = BASHO_DAYS;

  // Follow the basho: when the tournament or day advances, drop any manual
  // pick so the view tracks the live day again.
  const bashoDay = currentBasho?.day ?? 1;
  // Drop the manual pick when the tournament or day advances — render
  // adjustment keyed on the composite, effect-free per react-compiler guidance.
  const bashoKey = `${currentBasho?.bashoName ?? ""}-${currentBasho?.year ?? 0}-${bashoDay}`;
  const [prevBashoKey, setPrevBashoKey] = useState(bashoKey);
  if (bashoKey !== prevBashoKey) {
    setPrevBashoKey(bashoKey);
    setDayOverride(null);
  }

  // Clamp to the division's real day count in the derivation — no
  // render-phase setState (S8-3).
  const selectedDay = Math.min(dayOverride ?? bashoDay, maxDays);

  const matches = useMemo(() => {
    if (!currentBasho || !world) return [];
    return currentBasho.matches.filter((m) => {
      if (m.day !== selectedDay) return false;
      const eastRikishi = getRikishi(world, m.eastRikishiId);
      const westRikishi = getRikishi(world, m.westRikishiId);
      // Either side — a cross-division bout (juryo call-up) belongs on both
      // divisions' schedules.
      return (
        eastRikishi?.division === selectedDivision || westRikishi?.division === selectedDivision
      );
    });
  }, [currentBasho, selectedDay, selectedDivision, world]);

  const isValidFightDay = needsScheduleForDay(selectedDivision, selectedDay) || matches.length > 0;

  if (!world || !currentBasho) {
    return (
      <AppLayout subNavTabs={TOURNAMENT_TABS} activeSubTab="schedule" pageTitle="Schedule">
        <Card>
          <EmptyState
            icon={Trophy}
            title="No active basho"
            description="Advance time to begin the tournament"
          />
        </Card>
      </AppLayout>
    );
  }

  return (
    <AppLayout subNavTabs={TOURNAMENT_TABS} activeSubTab="schedule" pageTitle="Schedule">
      <title>Schedule | Basho</title>

      <div className="space-y-6">
        <PageHeader
          eyebrow="TOURNAMENT"
          title="Schedule"
          lede="View upcoming and past bouts for all divisions."
          actions={
            <Badge variant="outline" className="px-3 py-1">
              {currentBasho.bashoName.charAt(0).toUpperCase() + currentBasho.bashoName.slice(1)}{" "}
              Basho {currentBasho.year}
            </Badge>
          }
        />

        <div className="grid gap-6 md:grid-cols-[250px_1fr]">
          <ScheduleFilters
            selectedDivision={selectedDivision}
            selectedDay={selectedDay}
            maxDays={maxDays}
            onDivisionChange={setSelectedDivision}
            onDayChange={setDayOverride}
          />

          <div className="space-y-4">
            <ScheduleBoutList
              world={world}
              matches={matches}
              isValidFightDay={isValidFightDay}
              selectedDivision={selectedDivision}
              selectedDay={selectedDay}
            />
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
