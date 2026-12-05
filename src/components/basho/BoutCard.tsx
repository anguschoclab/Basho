import React from "react";
import { Badge } from "@/components/ui/badge";
import { useNavigate } from "@tanstack/react-router";
import { Star, Eye, CircleDot } from "lucide-react";
import { SumoAvatar } from "@/components/avatar/SumoAvatar";
import { GlossaryTip } from "@/components/ui/GlossaryTip";
import { BookmarkButton } from "@/components/bookmark/BookmarkButton";
import type { MatchRowData } from "@/components/basho/boutCardTypes";
import { HEAT_CONFIG } from "@/components/basho/boutCardTypes";
import {
  RikishiSide,
  H2HCenter,
  MatchFooter,
  TacticPrepPanel,
} from "@/components/basho/boutCardComponents";
import { activationKeyHandler } from "@/lib/a11y";

export const BoutCard = React.memo(
  ({
    match,
    idx,
    onBoutClick,
    onTacticChange,
    playerTactics,
  }: {
    match: MatchRowData;
    idx: number;
    onBoutClick?: (match: MatchRowData) => void;
    onTacticChange?: (boutId: string, tactic: string) => void;
    playerTactics?: Record<string, string>;
  }) => {
    const navigate = useNavigate();
    const hasResult = !!match.result;
    return (
      <div
        key={match.boutId || `${match.eastRikishiId}-${match.westRikishiId}-${idx}`}
        role={hasResult ? "button" : undefined}
        tabIndex={hasResult ? 0 : undefined}
        aria-label={
          hasResult ? `View bout detail: ${match.east.shikona} vs ${match.west.shikona}` : undefined
        }
        onClick={() => hasResult && onBoutClick?.(match)}
        onKeyDown={
          hasResult
            ? activationKeyHandler(() => onBoutClick?.(match), { selfOnly: true })
            : undefined
        }
        className={`
                  bout-card bout-enter p-3 px-4
                  ${hasResult ? "cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary" : ""}
                  ${match.isPlayerBout ? "bout-card--player bg-primary/[0.03]" : ""}
                  ${hasResult ? "bg-card" : "bg-card/60"}
                `}
      >
        <div className="flex items-center gap-2">
          {match.isPlayerBout && (
            <Star className="h-3.5 w-3.5 text-primary shrink-0" fill="currentColor" />
          )}

          <SumoAvatar
            avatar={match.east.avatar}
            size="sm"
            fallback={match.east.shikona}
            expression={match.east.condition < 50 ? "intense" : "neutral"}
          />
          <RikishiSide
            rikishi={match.east}
            side="east"
            isWinner={!match.result?.isDraw && match.result?.winner === "east"}
            onClick={() =>
              navigate({ to: "/rikishi/$rikishiId", params: { rikishiId: match.east.id } })
            }
          />

          <H2HCenter wins={match.h2h.wins} losses={match.h2h.losses} />

          <RikishiSide
            rikishi={match.west}
            side="west"
            isWinner={!match.result?.isDraw && match.result?.winner === "west"}
            onClick={() =>
              navigate({ to: "/rikishi/$rikishiId", params: { rikishiId: match.west.id } })
            }
          />
          <SumoAvatar
            avatar={match.west.avatar}
            size="sm"
            fallback={match.west.shikona}
            expression={match.west.condition < 50 ? "intense" : "neutral"}
          />

          <div className="shrink-0 ml-1 flex items-center gap-1.5">
            <BookmarkButton entityType="rikishi" entityId={match.east.id} size="sm" />
            <BookmarkButton entityType="rikishi" entityId={match.west.id} size="sm" />
            {hasResult ? (
              <div className="result-reveal flex items-center gap-1.5">
                <Badge
                  variant="outline"
                  className={`text-[10px] font-mono ${
                    match.result?.rarity === "legendary" || match.result?.rarity === "rare"
                      ? "kimarite-rare"
                      : ""
                  }`}
                >
                  {match.result?.kimariteName ? (
                    <GlossaryTip termId={match.result.kimarite ?? match.result.kimariteName}>
                      {match.result.kimariteName}
                    </GlossaryTip>
                  ) : (
                    "—"
                  )}
                </Badge>
                <Eye className="h-3.5 w-3.5 text-muted-foreground/60" />
              </div>
            ) : (
              <Badge variant="secondary" className="text-[10px]">
                <CircleDot className="h-3 w-3 mr-0.5 animate-pulse-glow" />
                Pending
              </Badge>
            )}
          </div>
        </div>

        {match.isPlayerBout && !hasResult && onTacticChange && (
          <TacticPrepPanel
            match={match}
            playerTactics={playerTactics}
            onTacticChange={onTacticChange}
            onConfirm={() => onBoutClick?.(match)}
          />
        )}

        <MatchFooter match={match} heatConfig={HEAT_CONFIG} />
      </div>
    );
  }
);
