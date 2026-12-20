import React, { useMemo } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useGame } from "@/state/game/useGame";
import { Badge } from "@/components/ui/badge";
import { RikishiName } from "@/components/shared/ClickableName";
import { Trophy, Crown, Star, Swords, HeartPulse } from "lucide-react";
import { BaseWidget } from "@/components/dashboard/BaseWidget";
import { RikishiAvatarLink } from "@/components/shared/RikishiEntityLink";
import { resolveAvatar, rikishiStageInput } from "@/presenters/projections/avatarProjections";
import type { AvatarRenderData } from "@/engine/types/avatar";
import { selectInjuredRikishi } from "@/presenters/selectors";
import { sortStandings, scopedEntries } from "@/presenters/reads";
import { EmptyState } from "@/components/ui/EmptyState";
import type { BashoState } from "@/engine/types/basho";

type BashoMatch = BashoState["matches"][number];

/** Single-pass tally of bout outcomes for the leaderboard header stats. */
function countMatchOutcomes(matches: BashoMatch[]) {
  let bouts = 0;
  let kinboshi = 0;
  let upsets = 0;
  for (const m of matches) {
    if (!m.result) continue;
    bouts++;
    if ((m.result as { isKinboshi?: boolean })?.isKinboshi) kinboshi++;
    if (m.result?.upset) upsets++;
  }
  return { bouts, kinboshi, upsets };
}

const LeaderboardRow = React.memo(
  ({
    id,
    shikona,
    avatar,
    wins,
    losses,
    i,
    isPlayer,
  }: {
    id: string;
    shikona: string;
    avatar?: AvatarRenderData;
    wins: number;
    losses: number;
    i: number;
    isPlayer: boolean;
  }) => {
    return (
      <div
        className={`flex items-center gap-2 text-xs py-1.5 px-2 rounded-md transition-colors ${
          isPlayer
            ? "bg-primary/10 border border-primary/20"
            : i === 0
              ? "bg-gold/5"
              : "hover:bg-muted/40"
        }`}
      >
        <span
          className={`w-5 font-mono tabular-nums font-bold text-sm ${i === 0 ? "text-gold" : i === 1 ? "text-silver" : i === 2 ? "text-bronze" : "text-muted-foreground"}`}
        >
          {i + 1}
        </span>
        <RikishiAvatarLink id={id} name={shikona} avatar={avatar} size="xs" fallback={shikona} />
        {i === 0 && <Crown className="h-3.5 w-3.5 text-gold" />}
        <RikishiName id={id} name={shikona} className="flex-1 font-medium truncate" />

        <span className="font-mono text-muted-foreground tabular-nums">
          {wins}-{losses}
        </span>
        {isPlayer && (
          <Badge className="text-[10px] h-3.5 bg-primary/20 text-primary px-1">YOU</Badge>
        )}
      </div>
    );
  }
);

export function BashoWidget() {
  const { state } = useGame();
  const navigate = useNavigate();
  const headerAction = useMemo(
    () => ({
      label: "View",
      onClick: () => navigate({ to: "/basho" }),
      tooltip: "Review current tournament standings and bracket details",
    }),
    [navigate]
  );
  const world = state.world;

  const stats = useMemo(() => {
    if (!world?.competition.basho) return null;
    const basho = world.competition.basho;
    const matches = basho.matches || [];

    // Single-pass loops to avoid allocating intermediate arrays
    const { bouts: completedCount, kinboshi, upsets } = countMatchOutcomes(matches);
    const injuries = selectInjuredRikishi(world).length;

    // The dashboard leaderboard is the makuuchi yusho race — the flat
    // standings table spans every division, and a flat top-5 lets
    // lower-division records displace makuuchi contenders (§3). Entries
    // absent from world.rikishi are excluded — division unknowable.
    const standingsArr = sortStandings(
      scopedEntries(basho.standings, world.rikishi, "makuuchi")
    );

    return {
      day: basho.day,
      bouts: completedCount,
      kinboshi,
      upsets,
      injuries,
      top5: standingsArr.slice(0, 5),
    };
  }, [world]);

  if (!world) return null;

  if (!stats || !world.competition.basho) {
    return (
      <BaseWidget title="Tournament" icon={Trophy}>
        <EmptyState
          icon={Trophy}
          title="No active basho"
          description="Advance time to begin the tournament"
          compact
        />
      </BaseWidget>
    );
  }

  return (
    <BaseWidget
      title={`${world.competition.basho.bashoName?.toUpperCase()} — Day ${stats.day}`}
      icon={Trophy}
      className="border-primary/20 relative overflow-hidden"
      headerAction={headerAction}
    >
      {/* Subtle shimmer accent for active tournament */}
      <div className="absolute top-0 left-0 right-0 h-0.5 bg-accent/40 shimmer-bar" />

      {/* Quick stats with visual emphasis */}
      <div className="grid grid-cols-4 gap-2">
        {[
          {
            label: "Bouts",
            value: stats.bouts,
            icon: Swords,
            color: "text-foreground",
          },
          {
            label: "Kinboshi",
            value: stats.kinboshi,
            icon: Star,
            color: stats.kinboshi > 0 ? "text-gold" : "text-muted-foreground",
          },
          {
            label: "Upsets",
            value: stats.upsets,
            icon: Swords,
            color: stats.upsets > 3 ? "text-accent" : "text-muted-foreground",
          },
          {
            label: "Injuries",
            value: stats.injuries,
            icon: HeartPulse,
            color: stats.injuries > 2 ? "text-destructive" : "text-muted-foreground",
          },
        ].map((s) => (
          <div key={s.label} className="text-center p-1.5 rounded-md bg-muted/30">
            <div className={`text-lg font-bold font-mono tabular-nums ${s.color}`}>{s.value}</div>
            <div className="text-[10px] text-muted-foreground">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Leaderboard */}
      <div className="space-y-0.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-1 mb-1">
          Leaderboard
        </div>
        {stats.top5.flatMap((s, i) => {
          const r = world.rikishi.get(s.id);
          return r
            ? [
                <LeaderboardRow
                  key={s.id}
                  id={r.id}
                  shikona={r.shikona}
                  avatar={resolveAvatar({
                    id: r.id,
                    stored: r.avatarConfig,
                    nationality: r.nationality,
                    ...rikishiStageInput(r, world.year),
                  })}
                  wins={s.wins}
                  losses={s.losses}
                  i={i}
                  isPlayer={r.heyaId === world.playerHeyaId}
                />,
              ]
            : [];
        })}
      </div>
    </BaseWidget>
  );
}
