// BashoPage.tsx — Redesigned Tournament Page
// Clean layout with prominent day controls, better standings, and bout cards

import { useMemo } from "react";
import { TOURNAMENT_TABS } from "@/constants/ui/navigation";
import { AppLayout } from "@/components/layout/AppLayout";
import { LoadingPanel } from "@/components/ui/LoadingPanel";
import { PageHeader } from "@/components/layout/page-shell/index";
import { MatchDayViewer } from "@/components/basho/MatchDayViewer";
import { CornerAdvicePanel } from "@/components/basho/CornerAdvicePanel";
import { UpcomingTorikumiCard } from "@/components/basho/UpcomingTorikumiCard";
import { BashoStandingsEvolution } from "@/components/basho/BashoStandingsEvolution";
import { BASHO_CALENDAR, getDayName } from "@/presenters/uiDigest";
import type { BashoName } from "@/engine/types/basho";
import { getRikishiMap } from "@/presenters/reads";
import { NakabiHighlightCard } from "@/components/basho/NakabiHighlightCard";
import { OfficialsPanel } from "@/components/officials/OfficialsPanel";
import { useBashoPageState } from "@/hooks/useBashoPageState";
import {
  BashoDayControls,
  JungyoResultsCard,
  GlobalCupBanner,
  ScheduleOverviewPanel,
  BashoStandingsSidebar,
  BashoModals,
  NoActiveBashoEmpty,
  SanyakuCallout,
  BashoHeaderActions,
} from "@/components/basho/BashoPageSections";
import { AttendanceCard } from "@/components/basho/AttendanceCard";

/** basho page. */
export default function BashoPage() {
  const s = useBashoPageState();
  const { world, bashoDigest } = s;

  // One Set shared by the standings sidebar and the match viewer — rebuilt
  // only when the digest's roster array changes, not per render.
  const playerRikishiIdSet = useMemo(
    () => new Set(bashoDigest?.playerRikishiIds ?? []),
    [bashoDigest?.playerRikishiIds]
  );

  if (!world) {
    return (
      <AppLayout pageTitle="Tournament" subNavTabs={TOURNAMENT_TABS} activeSubTab="basho">
        <LoadingPanel title="Loading Basho" description="Preparing the tournament hall..." />
      </AppLayout>
    );
  }

  if (!bashoDigest) {
    return <NoActiveBashoEmpty />;
  }

  const { bashoName, day, matches, standings, completedBouts, dayProgress, seasonalFlavor } =
    bashoDigest;
  const bashoInfo = BASHO_CALENDAR[bashoName as keyof typeof BASHO_CALENDAR];
  const dayInfo = getDayName(day);
  const remainingBouts = matches.length - completedBouts;

  return (
    <AppLayout
      pageTitle={bashoInfo?.nameEn || "Tournament"}
      subNavTabs={TOURNAMENT_TABS}
      activeSubTab="basho"
    >
      <title>{`${bashoInfo?.nameEn || "Tournament"} Day ${day}`}</title>

      <div className="space-y-4">
        {/* ═══════════ DAY HEADER ═══════════ */}
        <PageHeader
          eyebrow="TOURNAMENT"
          title={bashoInfo?.nameJa ?? "Basho"}
          lede={`${dayInfo?.dayJa ?? `Day ${day}`} · ${bashoInfo?.location ?? "—"}${world?.competition.basho?.dohyoCondition ? ` · dohyo: ${world.competition.basho.dohyoCondition}` : ""} · ${completedBouts}/${matches.length} bouts complete${seasonalFlavor ? ` · ${seasonalFlavor}` : ""}`}
          actions={<BashoHeaderActions day={day} isNakabiDay={bashoDigest.isNakabiDay} />}
        />
        <BashoDayControls
          day={day}
          remainingBouts={remainingBouts}
          nextBoutIndex={s.nextBoutIndex}
          dayProgress={dayProgress}
          onSimulateNext={s.handleSimulateNext}
          onSimulateAll={s.handleSimulateAll}
          onNextDay={s.handleNextDay}
        />

        {/* Kore-yori-sanyaku ceremony call — shown once the day's final three bouts begin */}
        {bashoDigest?.sanyakuCallout && (
          <SanyakuCallout announcement={bashoDigest.sanyakuCallout} />
        )}

        {/* Persisted crowd facts for the current day — never a forecast */}
        {bashoDigest?.attendance && <AttendanceCard attendance={bashoDigest.attendance} />}

        {/* Nakabi highlight card — shown on day 8 */}
        {bashoDigest?.isNakabiDay && <NakabiHighlightCard projection={s.nakabiProjection} />}

        {/* Officials panel — gyoji & shimpan */}
        {s.officialsProjection.gyoji.length > 0 && (
          <OfficialsPanel projection={s.officialsProjection} />
        )}

        {/* Jungyo (exhibition) results from event log */}
        <JungyoResultsCard world={world} />

        {/* Global Cup Banner - During Interim Weeks */}
        <GlobalCupBanner world={world} day={day} />

        {/* ═══════════ MAIN LAYOUT ═══════════ */}
        <div className="grid gap-4 lg:grid-cols-4">
          {/* Schedule Overview - Collapsible */}
          <ScheduleOverviewPanel
            day={day}
            open={s.showScheduleOverview}
            onOpenChange={s.setShowScheduleOverview}
          />

          {/* Standings sidebar */}
          <BashoStandingsSidebar standings={standings} playerRikishiIds={playerRikishiIdSet} />

          {/* Match viewer */}
          <div className="lg:col-span-3 lg:order-1 space-y-3">
            <CornerAdvicePanel advice={s.cornerAdvice} />
            <UpcomingTorikumiCard
              day={day}
              postedThroughDay={bashoDigest.postedThroughDay}
              upcomingMatches={bashoDigest.upcomingMatches ?? []}
            />
            <MatchDayViewer
              matches={matches}
              world={world}
              onTacticChange={s.handleTacticChange}
              playerTactics={s.state.boutTactics}
              onBoutClick={s.handleBoutClick}
            />
          </div>
        </div>

        {/* Standings evolution chart — active basho only */}
        {world.cyclePhase === "active_basho" && world.competition.basho && (
          <BashoStandingsEvolution
            basho={world.competition.basho}
            rikishiMap={getRikishiMap(world)}
            currentYear={world.year}
          />
        )}
      </div>

      {/* Modals */}
      <BashoModals
        world={world}
        bashoName={bashoName as BashoName}
        day={day}
        officialsProjection={s.officialsProjection}
        selectedBout={s.selectedBout}
        autoShowPlayerBout={s.autoShowPlayerBout}
        onCloseSelected={() => s.setSelectedBout(null)}
        onCloseAutoShow={() => s.setAutoShowPlayerBout(null)}
        showEndBashoConfirm={s.showEndBashoConfirm}
        onEndBashoChange={s.setShowEndBashoConfirm}
        onConfirmEndBasho={s.confirmEndBasho}
      />
    </AppLayout>
  );
}
