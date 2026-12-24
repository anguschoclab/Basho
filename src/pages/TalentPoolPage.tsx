import { useEffect, useMemo, useState } from "react";
import { useSearch } from "@tanstack/react-router";
import { useGame } from "@/state/game/useGame";
import { useGameStore } from "@/state/stores/gameStore";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/layout/page-shell/index";
import { ASSOCIATION_TABS } from "@/constants/ui/navigation";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/hooks/use-toast";
import { Globe, GraduationCap, School } from "lucide-react";

import type { TalentPoolType, TalentCandidate } from "@/engine/types/talent";
import type { WorldState } from "@/presenters/uiDigest";
import { perceivedTalentSeed, talentpool } from "@/presenters/reads";
import { getPlayerHeya } from "@/presenters/reads";
import { getTalentPool } from "@/presenters/reads";
import {
  TalentCandidateCard,
  RecruitmentOverviewCard,
} from "@/components/scouting/TalentPoolSections";
import { poolLabel } from "@/components/scouting/talentPoolLabels";
import { SortMenu, type SortOption } from "@/components/ui/SortMenu";
import { compareBy, type SortDirection } from "@/lib/sortUtils";

function poolIcon(pool: TalentPoolType) {
  switch (pool) {
    case "high_school":
      return School;
    case "university":
      return GraduationCap;
    case "foreign":
      return Globe;
    default:
      return School;
  }
}

const SORT_OPTIONS: SortOption[] = [
  { key: "name", label: "Name" },
  { key: "age", label: "Age" },
  { key: "potential", label: "Potential" },
  { key: "intel", label: "Scout Level" },
];

/** talent pool page. */
const POOL_TYPES: TalentPoolType[] = ["high_school", "university", "foreign"];

/** Apply the page's sort accessor to the visible-candidate list. */
function sortCandidates(
  world: WorldState,
  list: TalentCandidate[],
  sortKey: string,
  sortOrder: SortDirection
): TalentCandidate[] {
  const accessor: Record<string, (c: TalentCandidate) => string | number | undefined> = {
    name: (c) => c.name,
    age: (c) => (world ? world.year - c.birthYear : undefined),
    potential: (c) =>
      world?.playerHeyaId && talentpool.getCandidateScoutingLevel(world, c.candidateId) > 0
        ? perceivedTalentSeed(world, world.playerHeyaId, c)
        : undefined,
    intel: (c) => talentpool.getCandidateScoutingLevel(world, c.candidateId),
  };
  const fn = accessor[sortKey];
  return fn ? [...list].sort((a, b) => compareBy(a, b, fn, sortOrder)) : list;
}

/** Deep links: /jsa/talent?pool=<pool>&focus=<candidateId> (from global search). */
function useTalentDeepLink() {
  const search = useSearch({ strict: false }) as { pool?: string; focus?: string };
  const poolParam = POOL_TYPES.includes(search.pool as TalentPoolType)
    ? (search.pool as TalentPoolType)
    : undefined;
  const focusId = typeof search.focus === "string" ? search.focus : undefined;
  const [activePool, setActivePool] = useState<TalentPoolType>(poolParam ?? "high_school");
  // URL-param sync as a render adjustment: when the deep-link param changes,
  // adopt it into the picker. Effect-free per react-compiler guidance.
  const [prevPoolParam, setPrevPoolParam] = useState(poolParam);
  if (poolParam !== prevPoolParam) {
    setPrevPoolParam(poolParam);
    if (poolParam) setActivePool(poolParam);
  }
  useEffect(() => {
    if (!focusId) return;
    document.getElementById(`candidate-${focusId}`)?.scrollIntoView({ block: "center" });
    // focusId is the only reactive input: the pool picker adopts deep-link
    // params via the render adjustment above before the first effect pass,
    // and a manual pool switch can never make the target reappear.
  }, [focusId]);
  return { activePool, setActivePool, focusId };
}

export default function TalentPoolPage() {
  const { state } = useGame();
  const world = state.world;
  const { activePool, setActivePool, focusId } = useTalentDeepLink();
  const [sortKey, setSortKey] = useState<string>("name");
  const [sortOrder, setSortOrder] = useState<SortDirection>("asc");
  const sendCommand = useGameStore((s) => s.sendCommand);

  const playerHeyaId = world?.playerHeyaId;
  const playerHeya = world ? (getPlayerHeya(world) ?? null) : null;
  const foreignCount = useMemo(() => {
    if (!world || !playerHeyaId) return 0;
    return talentpool.getForeignCountInHeya(world, playerHeyaId);
  }, [world, playerHeyaId]);

  const candidates = useMemo(() => {
    if (!world) return [] as TalentCandidate[];
    const list = talentpool.listVisibleCandidates(world, activePool);
    return sortCandidates(world, list, sortKey, sortOrder);
  }, [world, activePool, sortKey, sortOrder]);

  const poolState = world ? getTalentPool(world) : undefined;
  const poolSummary = poolState
    ? POOL_TYPES.map((pt) => ({
        pool: pt,
        visible: poolState.pools[pt]?.candidatesVisible.length ?? 0,
        hidden: poolState.pools[pt]?.candidatesHidden.length ?? 0,
      }))
    : [];

  if (!world) {
    return (
      <AppLayout pageTitle="Talent Pools" subNavTabs={ASSOCIATION_TABS} activeSubTab="talent">
        <Card className="paper">
          <CardHeader>
            <CardTitle>Talent Pools</CardTitle>
            <CardDescription>Load or create a world to view prospects.</CardDescription>
          </CardHeader>
        </Card>
      </AppLayout>
    );
  }

  const onReveal = () => {
    if (!sendCommand({ type: "SCOUT_POOL", pool: activePool, revealCount: 1 })) return;
    toast({
      title: "Search initiated",
      description: `Your scouts are looking for new leads in the ${poolLabel(activePool)} pool.`,
    });
  };

  const onScout = (candidateId: string) => {
    if (!sendCommand({ type: "SCOUT_CANDIDATE", candidateId, effort: 1 })) return;
    toast({
      title: "Scouting initiated",
      description: "Your scouts are gathering reports on this prospect.",
    });
  };

  const onOffer = (candidateId: string) => {
    if (!playerHeyaId) {
      toast({ title: "No stable selected", description: "Choose a player stable first." });
      return;
    }
    if (!sendCommand({ type: "OFFER_CONTRACT", candidateId, heyaId: playerHeyaId })) return;
    toast({
      title: "Offer submitted",
      description: "The prospect will decide within a few weeks.",
    });
  };

  return (
    <AppLayout pageTitle="Talent Pools" subNavTabs={ASSOCIATION_TABS} activeSubTab="talent">
      <div className="space-y-6">
        <PageHeader
          eyebrow="ASSOCIATION"
          title="Talent Pools"
          lede="Persistent recruit pipelines: prospects exist before they enter sumo. Scout to reveal, then make offers."
        />
        <RecruitmentOverviewCard
          playerHeya={playerHeya}
          foreignCount={foreignCount}
          poolSummary={poolSummary}
          onReveal={onReveal}
        />

        <Tabs value={activePool} onValueChange={(v) => setActivePool(v as TalentPoolType)}>
          <div className="flex items-center justify-between gap-2">
            <TabsList>
              {POOL_TYPES.map((pt) => {
                const I = poolIcon(pt);
                return (
                  <TabsTrigger key={pt} value={pt}>
                    <I className="h-4 w-4 mr-2" />
                    {poolLabel(pt)}
                  </TabsTrigger>
                );
              })}
            </TabsList>
            <SortMenu
              options={SORT_OPTIONS}
              storageKey="basho_sort_talent_pool"
              defaultSortKey="name"
              defaultSortOrder="asc"
              onSortChange={(key, order) => {
                setSortKey(key);
                setSortOrder(order);
              }}
            />
          </div>

          {POOL_TYPES.map((pt) => (
            <TabsContent key={pt} value={pt}>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
                {candidates.length === 0 ? (
                  <Card className="md:col-span-2 lg:col-span-3">
                    <CardHeader>
                      <CardTitle>No visible prospects</CardTitle>
                      <CardDescription>
                        Use "Search for leads" to surface candidates from the hidden reserve.
                      </CardDescription>
                    </CardHeader>
                  </Card>
                ) : (
                  candidates.map((c) => (
                    <TalentCandidateCard
                      key={c.candidateId}
                      candidate={c}
                      world={world}
                      focusId={focusId}
                      playerHeyaId={playerHeyaId}
                      onScout={onScout}
                      onOffer={onOffer}
                    />
                  ))
                )}
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </AppLayout>
  );
}
