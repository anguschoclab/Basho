import { useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { LoadingPanel } from "@/components/ui/LoadingPanel";
import { useGame } from "@/state/game/useGame";
import { TOURNAMENT_TABS } from "@/constants/ui/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GlossaryTip } from "@/components/ui/GlossaryTip";
import { PageHeader } from "@/components/layout/page-shell/index";
import { YokozunaTrajectory } from "@/components/banzuke/YokozunaTrajectory";
import { DivisionTable } from "@/components/banzuke/DivisionTable";
import { BanzukeControlsRow, MovementLegend } from "@/components/banzuke/BanzukeControls";
import { useBanzukeDerived, DIVISION_KEYS } from "@/hooks/useBanzukeDerived";
import type { SortDirection } from "@/lib/sortUtils";
import { RikishiLink } from "@/components/shared/RikishiEntityLink";

/** banzuke page. */
export default function BanzukePage() {
  const { state } = useGame();
  const world = state.world;
  const [showChanges, setShowChanges] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortKey, setSortKey] = useState<string>("rank");
  const [sortOrder, setSortOrder] = useState<SortDirection>("asc");

  const { banzukeDigest, pyramidData, yokozunaCandidates, filteredRowsByDivision } =
    useBanzukeDerived(world, searchQuery, sortKey, sortOrder);

  if (!world || !banzukeDigest) {
    return (
      <AppLayout pageTitle="Official Banzuke" subNavTabs={TOURNAMENT_TABS} activeSubTab="banzuke">
        <LoadingPanel title="Loading Banzuke" description="Preparing the ranking sheet..." />
      </AppLayout>
    );
  }

  const { kadobanMap, heyaNameMap, hasPrevBasho } = banzukeDigest;

  return (
    <AppLayout pageTitle="Official Banzuke" subNavTabs={TOURNAMENT_TABS} activeSubTab="banzuke">
      <title>Official Banzuke — Rankings | Basho</title>

      <div className="space-y-4 animate-fade-in">
        {/* Header */}
        <PageHeader
          eyebrow="TOURNAMENT"
          title="Official Rankings"
          lede={`${world.year} ${world.competition.bashoName ?? "Upcoming"} · ${banzukeDigest.totalWrestlerCount} wrestlers listed`}
        />

        {/* Pyramid + controls row */}
        <BanzukeControlsRow
          pyramidData={pyramidData}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          hasPrevBasho={hasPrevBasho}
          showChanges={showChanges}
          onShowChanges={setShowChanges}
          onSortChange={(key, order) => {
            setSortKey(key);
            setSortOrder(order);
          }}
        />

        {/* Legend */}
        {hasPrevBasho && showChanges && <MovementLegend />}

        {/* Division tabs */}
        <Tabs defaultValue="makuuchi" className="w-full">
          <TabsList className="bg-muted/50">
            {DIVISION_KEYS.map((d) => (
              <TabsTrigger key={d} value={d} className="capitalize font-display text-xs gap-1">
                <GlossaryTip termId={d}>{d}</GlossaryTip>
                <span className="text-[10px] text-muted-foreground font-mono">
                  ({banzukeDigest.divisionCounts[d] ?? 0})
                </span>
              </TabsTrigger>
            ))}
          </TabsList>

          {DIVISION_KEYS.map((div) => (
            <TabsContent key={div} value={div}>
              <DivisionTable
                div={div}
                rows={filteredRowsByDivision.get(div) ?? []}
                kadobanMap={kadobanMap}
                heyaNameMap={heyaNameMap}
                showChanges={showChanges && hasPrevBasho}
                searchQuery={searchQuery}
              />
            </TabsContent>
          ))}
        </Tabs>

        {/* Yokozuna Promotion Watch */}
        <section className="space-y-3">
          <div className="flex items-center gap-3">
            <h2 className="font-display font-bold uppercase tracking-tight text-sm text-muted-foreground">
              Yokozuna Promotion Watch
            </h2>
            <span className="h-px flex-1 bg-border/40" />
            <span className="text-[10px] font-mono text-gold/70 uppercase tracking-wider">
              横綱
            </span>
          </div>
          <YokozunaTrajectory candidates={yokozunaCandidates} />
        </section>

        {/* Banzuke-gai (Off-Banzuke) */}
        {(banzukeDigest.banzukeGaiEntries?.length ?? 0) > 0 && (
          <section className="space-y-2">
            <div className="flex items-center gap-3">
              <h2 className="font-display font-bold uppercase tracking-tight text-sm text-muted-foreground">
                <GlossaryTip termId="banzuke-gai">Banzuke-gai (Off-Banzuke)</GlossaryTip>
              </h2>
              <span className="h-px flex-1 bg-border/40" />
              <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">
                番付外 · {banzukeDigest.banzukeGaiEntries?.length ?? 0}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {banzukeDigest.banzukeGaiEntries?.map((entry) => (
                <span
                  key={entry.id}
                  className="text-xs px-2.5 py-1 rounded-md border border-border/60 bg-muted/30 font-medium"
                >
                  <RikishiLink id={entry.id} name={entry.shikona} />
                  {heyaNameMap.get(entry.heyaId) ? ` (${heyaNameMap.get(entry.heyaId)})` : ""}
                </span>
              ))}
            </div>
          </section>
        )}
      </div>
    </AppLayout>
  );
}
