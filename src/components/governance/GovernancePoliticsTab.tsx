/**
 * GovernancePoliticsTab.tsx
 * =========================
 * Politics tab for GovernancePage: political capital standing, JSA
 * political favors, and ichimon influence rankings with sorting.
 */

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatCard, ListCard, SectionHeader } from "@/components/layout/page-shell/index";
import { TabsContent } from "@/components/ui/tabs";
import { Trophy, ShieldAlert, Coins, Scale } from "lucide-react";
import { useGameStore } from "@/state/stores/gameStore";
import { SortMenu, type SortOption } from "@/components/ui/SortMenu";
import { compareBy, type SortDirection } from "@/lib/sortUtils";
import type { StatItem } from "@/components/layout/page-shell/index";
import {
  POLITICAL_FAVORS,
  projectInfluenceTargets,
} from "@/presenters/projections/governanceProjections";
import type { IchimonName } from "@/engine/types/economy";
import { ICHIMON_DEFECTION_CAPITAL_COST } from "@/constants/engine/governance";
import { RikishiCouncilPanel } from "@/components/governance/RikishiCouncilPanel";
import { getOyakata } from "@/presenters/reads";
import type { WorldState } from "@/presenters/uiDigest";
import type { Heya } from "@/engine/types/heya";
import type { Faction } from "@/engine/types/economy";
import type { GovernanceDerivedData } from "@/hooks/useGovernanceDerived";

const ICHIMON_NAMES: IchimonName[] = [
  "Dewanoumi",
  "Nishonoseki",
  "Takasago",
  "Tokitsukaze",
  "Isegahama",
];

const FACTION_SORT_OPTIONS: SortOption[] = [
  { key: "influence", label: "Influence" },
  { key: "name", label: "Name" },
  { key: "rikishiCount", label: "Rikishi Count" },
];

interface Props {
  world: WorldState;
  heya: Heya;
  derived: GovernanceDerivedData;
}

export function GovernancePoliticsTab({ world, heya, derived }: Props) {
  return (
    <TabsContent value="politics" className="space-y-6">
      <JsaBoardPanel derived={derived} />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <PoliticalStanding heya={heya} />
        <PoliticalFavorsList heya={heya} world={world} />
        <RikishiCouncilPanel heyaId={heya.id} council={derived.rikishiCouncil} />
        <IchimonRankings world={world} heya={heya} derived={derived} />
      </div>
    </TabsContent>
  );
}

/**
 * The sitting JSA riji — directors elected through clan caucuses with the
 * internal chairman pick marked, plus the per-clan seat split and the next
 * election year. Absent until the first biennial election resolves.
 */
function JsaBoardPanel({ derived }: { derived: GovernanceDerivedData }) {
  const board = derived.jsaBoard;
  if (!board) return null;
  return (
    <div className="space-y-4">
      <SectionHeader eyebrow="BOARD" title="JSA Board of Directors" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <StatCard
          eyebrow=""
          title={`Elected ${board.electedYear} — next vote ${board.nextElectionYear}`}
          cols={2}
          stats={[
            {
              label: "Chairman",
              value: board.chairmanName ?? "—",
              tone: "gold",
              sub: "Internal board pick, not the top slate score",
            },
            {
              label: "Clan Seats",
              value: board.directors.length,
              sub: Object.entries(board.clanSeats)
                .map(([clan, n]) => `${clan} ${n}`)
                .join(" · "),
            },
          ]}
        />
        <Card className="border-border/40 bg-card">
          <CardContent className="p-3.5 space-y-2">
            <div className="text-xs font-bold text-foreground/90">Directors</div>
            <div className="flex flex-wrap gap-1.5">
              {board.directors.map((d) => (
                <Badge
                  key={d.oyakataId}
                  variant={d.isChairman ? "default" : "outline"}
                  className={
                    d.isChairman
                      ? "text-[10px] px-1.5 py-0 h-5"
                      : "text-[10px] px-1.5 py-0 h-5 border-primary/40"
                  }
                >
                  {d.oyakataName} · {d.heyaName}
                  {d.isChairman ? " ★" : ""}
                  {d.isPlayerHeya ? " (you)" : ""}
                </Badge>
              ))}
              {board.externalSeats > 0 && (
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-5">
                  +{board.externalSeats} external
                </Badge>
              )}
            </div>
            <p className="text-[10px] text-muted-foreground/80 leading-tight">
              Seats are won inside ichimon caucuses by kabu weight — holding same-clan elder stock
              raises both your clan's seat count and your own slate standing.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function PoliticalStanding({ heya }: { heya: Heya }) {
  const sendCommand = useGameStore((s) => s.sendCommand);
  const [targetIchimon, setTargetIchimon] = useState<IchimonName>(
    ICHIMON_NAMES.find((n) => n !== heya.ichimon) ?? "Dewanoumi"
  );
  const capital = heya.politicalCapital ?? 0;
  const canDefect = capital >= ICHIMON_DEFECTION_CAPITAL_COST && targetIchimon !== heya.ichimon;
  return (
    <div className="space-y-4">
      <SectionHeader eyebrow="CAPITAL" title="Your Political Standing" />
      <StatCard
        eyebrow=""
        title={`${heya.ichimon ?? "Independent"} Ichimon`}
        stats={[
          {
            label: "Political Capital",
            value: capital,
            tone: capital >= 100 ? "gold" : "default",
            sub: "Spent via the favors below — bare spending has no effect",
          },
        ]}
      />
      <Card className="border-border/40 bg-card">
        <CardContent className="p-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-foreground/90">Change Ichimon Allegiance</div>
            <div className="text-[10px] text-muted-foreground/80 leading-tight">
              Defect to another clan — costs {ICHIMON_DEFECTION_CAPITAL_COST} capital and damages
              standing with the abandoned ichimon.
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Target ichimon for defection"
              className="h-7 rounded border border-border/50 bg-background px-2 text-[11px]"
              value={targetIchimon}
              onChange={(e) => setTargetIchimon(e.target.value as IchimonName)}
            >
              {ICHIMON_NAMES.filter((n) => n !== heya.ichimon).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-3 text-[10px] uppercase font-black tracking-tighter border-primary/20 hover:border-primary/50 transition-all"
              disabled={!canDefect}
              tooltip={
                !canDefect
                  ? `Not enough Political Capital (need ${ICHIMON_DEFECTION_CAPITAL_COST})`
                  : undefined
              }
              onClick={() =>
                sendCommand({ type: "CHANGE_ICHIMON", heyaId: heya.id, ichimon: targetIchimon })
              }
            >
              Defect
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function PoliticalFavorsList({ heya, world }: { heya: Heya; world: WorldState }) {
  const sendCommand = useGameStore((s) => s.sendCommand);
  // C11.4 — the influence favor is fully configurable: direction, target,
  // bout count — identical capability to the NPC portfolio path.
  const influenceTargets = useMemo(() => projectInfluenceTargets(world, heya.id), [world, heya.id]);
  const [direction, setDirection] = useState<"attract" | "avoid">("avoid");
  const [targetHeyaId, setTargetHeyaId] = useState<string | undefined>(undefined);
  const [boutsTotal, setBoutsTotal] = useState<1 | 2>(1);
  const influenceCost = boutsTotal * 8;
  const effectiveTarget = targetHeyaId ?? influenceTargets[0]?.heyaId;

  return (
    <div className="space-y-4">
      <SectionHeader eyebrow="FAVORS" title="JSA Political Favors" />
      <div className="grid gap-3">
        {POLITICAL_FAVORS.map((favor) => {
          const icon =
            favor.id === "matchmaking_avoid"
              ? ShieldAlert
              : favor.id === "advance_payout"
                ? Coins
                : Scale;
          const isInfluence = favor.id === "matchmaking_avoid";
          const cost = isInfluence ? influenceCost : favor.cost;
          return (
            <Card
              key={favor.id}
              className="relative overflow-hidden group border-border/40 bg-card"
            >
              <CardContent className="p-3.5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-muted/40 rounded shadow-inner">
                    {(() => {
                      const Icon = icon;
                      return <Icon className="h-4.5 w-4.5 text-primary/80" />;
                    })()}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-foreground/90">{favor.label}</div>
                    <div className="text-[10px] text-muted-foreground/80 leading-tight">
                      {favor.description}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-[11px] font-mono font-bold text-primary">{cost} CAP</div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-3 text-[10px] uppercase font-black tracking-tighter border-primary/20 hover:border-primary/50 transition-all"
                    disabled={
                      (heya.politicalCapital ?? 0) < cost || (isInfluence && !effectiveTarget)
                    }
                    tooltip={
                      (heya.politicalCapital ?? 0) < cost
                        ? `Not enough Political Capital (need ${cost})`
                        : isInfluence && !effectiveTarget
                          ? "No rivalry exists to influence yet"
                          : undefined
                    }
                    onClick={() => {
                      sendCommand({
                        type: "REQUEST_POLITICAL_FAVOR",
                        heyaId: heya.id,
                        favorId: favor.id,
                        ...(isInfluence
                          ? {
                              influenceSpec: {
                                direction,
                                targetHeyaId: effectiveTarget,
                                boutsTotal,
                              },
                            }
                          : {}),
                      });
                    }}
                  >
                    Request
                  </Button>
                </div>
              </CardContent>
              {isInfluence && influenceTargets.length > 0 && (
                <div className="px-3.5 pb-3 flex flex-wrap items-center gap-2 text-[10px]">
                  <div className="flex rounded overflow-hidden border border-border/40">
                    {(["avoid", "attract"] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        className={`px-2 py-1 uppercase font-black tracking-tighter transition-colors ${
                          direction === d
                            ? "bg-primary/20 text-primary"
                            : "bg-muted/30 text-muted-foreground hover:bg-muted/50"
                        }`}
                        onClick={() => setDirection(d)}
                      >
                        {d === "avoid" ? "Avoid" : "Seek"}
                      </button>
                    ))}
                  </div>
                  <select
                    className="h-7 rounded border border-border/40 bg-background px-1.5 text-[10px]"
                    value={effectiveTarget ?? ""}
                    onChange={(e) => setTargetHeyaId(e.target.value)}
                  >
                    {influenceTargets.map((t) => (
                      <option key={t.heyaId} value={t.heyaId}>
                        {t.heyaName} (heat {t.heat})
                      </option>
                    ))}
                  </select>
                  <div className="flex rounded overflow-hidden border border-border/40">
                    {([1, 2] as const).map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`px-2 py-1 font-black transition-colors ${
                          boutsTotal === n
                            ? "bg-primary/20 text-primary"
                            : "bg-muted/30 text-muted-foreground hover:bg-muted/50"
                        }`}
                        onClick={() => setBoutsTotal(n)}
                      >
                        {n} bout{n > 1 ? "s" : ""}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function IchimonRankings({
  world,
  heya,
  derived,
}: {
  world: WorldState;
  heya: Heya;
  derived: GovernanceDerivedData;
}) {
  const [factionSortKey, setFactionSortKey] = useState<string>("influence");
  const [factionSortOrder, setFactionSortOrder] = useState<SortDirection>("desc");

  const sortedFactionRows = useMemo(() => {
    if (derived.factionList.length === 0) return [];
    const accessor: Record<string, (fac: Faction) => string | number | undefined> = {
      influence: (f) => f.influence,
      name: (f) => f.name,
      rikishiCount: (f) =>
        [...world.heyas.values()]
          .filter((h) => h.ichimon === f.id)
          .reduce((sum, h) => sum + (h.rikishiIds?.length ?? 0), 0),
    };
    const fn = accessor[factionSortKey];
    if (!fn) return derived.factionRows;
    const sorted = [...derived.factionList].sort((a, b) => compareBy(a, b, fn, factionSortOrder));
    const chairmanIchimon = world.economy.jsaBoard?.directors.find((d) => d.isChairman)?.ichimon;
    return sorted.map((fac) => ({
      id: fac.id,
      label: (
        <span className="flex items-center gap-1.5 flex-wrap">
          {fac.name}
          {chairmanIchimon === fac.id && (
            <Badge variant="default" className="text-[10px] px-1.5 py-0 h-3.5">
              Chairman
            </Badge>
          )}
          {heya?.ichimon === fac.id && (
            <Badge
              variant="outline"
              className="text-[10px] px-1.5 py-0 h-3.5 border-primary text-primary"
            >
              Yours
            </Badge>
          )}
        </span>
      ),
      sub: `Leader: ${getOyakata(world, fac.oyakataLeaderId ?? "")?.name ?? "—"}`,
      value: fac.influence,
      tone: (heya?.ichimon === fac.id ? "gold" : "default") as StatItem["tone"],
    }));
  }, [derived, world, factionSortKey, factionSortOrder, heya]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <SectionHeader eyebrow="RANKINGS" title="Ichimon Influence Rankings" />
        {derived.factionList.length > 0 && (
          <SortMenu
            options={FACTION_SORT_OPTIONS}
            storageKey="basho_sort_governance_faction"
            defaultSortKey="influence"
            defaultSortOrder="desc"
            onSortChange={(key, order) => {
              setFactionSortKey(key);
              setFactionSortOrder(order);
            }}
          />
        )}
      </div>
      {derived.factionList.length > 0 ? (
        <ListCard eyebrow="" title="Current Standing" rows={sortedFactionRows} icon={Trophy} />
      ) : (
        <p className="text-sm text-muted-foreground">No faction data available.</p>
      )}
    </div>
  );
}
