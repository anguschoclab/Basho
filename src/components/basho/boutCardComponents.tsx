/**
 * boutCardComponents.tsx
 *
 * Helper components for BoutCard.
 */

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TooltipWrap } from "@/components/ui/tooltip-wrap";
import { TrendingUp, AlertTriangle, Users, Trophy, Swords, Flame, Shield, Zap } from "lucide-react";
import type { UIRikishi } from "@/presenters/rikishi/types";
import { RikishiName } from "@/components/shared/ClickableName";
import { SumoAvatar } from "@/components/avatar/SumoAvatar";
import type { MatchRowData, HEAT_CONFIG } from "@/components/basho/boutCardTypes";
import { TACTIC_PROFILES } from "@/presenters/constants";
import type { TacticProfile } from "@/presenters/types";
import type { BoutTactic } from "@/engine/types/combat";
import { activationKeyHandler } from "@/lib/a11y";

function getTacticRiskIcon(profile: TacticProfile) {
  if (profile.injuryRiskMultiplier >= 1.3) return <Flame className="h-3 w-3 text-destructive" />;
  if (profile.injuryRiskMultiplier <= 0.8) return <Shield className="h-3 w-3 text-success" />;
  return <Zap className="h-3 w-3 text-gold" />;
}

const TACTIC_ENTRIES = Object.values(TACTIC_PROFILES) as TacticProfile[];
const DEFAULT_TACTIC: BoutTactic = "STANDARD";

export function RikishiSide({
  rikishi,
  side,
  isWinner,
  onClick,
}: {
  rikishi: UIRikishi;
  side: "east" | "west";
  isWinner: boolean;
  onClick: () => void;
}) {
  const isEast = side === "east";
  return (
    <div
      className={`flex-1 min-w-0 flex items-center gap-2 ${
        isEast ? "flex-row-reverse text-right" : "text-left"
      }`}
    >
      <SumoAvatar
        avatar={rikishi.avatar}
        size="sm"
        fallback={rikishi.shikona}
        className="shrink-0"
      />
      <div className="min-w-0">
        <Button
          variant="ghost"
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
          className={`
          font-display text-sm truncate max-w-full h-auto p-0 hover:bg-transparent
          ${isWinner ? "font-bold winner-glow text-success hover:text-success/80" : "text-foreground"}
        `}
        >
          {rikishi.shikona}
        </Button>
        <div
          className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5"
          style={{ justifyContent: isEast ? "flex-end" : "flex-start" }}
        >
          <span className="font-mono">
            {rikishi.currentBashoWins ?? 0}-{rikishi.currentBashoLosses ?? 0}
          </span>
          <span className={`h-1.5 w-1.5 rounded-full ${isEast ? "bg-east" : "bg-west"}`} />
        </div>
      </div>
    </div>
  );
}

export function H2HCenter({ wins, losses }: { wins: number; losses: number }) {
  return (
    <div className="vs-divider shrink-0 w-16 text-center px-1">
      <div className="font-mono text-xs font-semibold tracking-wide">
        <span className={wins > losses ? "text-success" : "text-foreground"}>{wins}</span>
        <span className="text-muted-foreground mx-0.5">–</span>
        <span className={losses > wins ? "text-success" : "text-foreground"}>{losses}</span>
      </div>
      <div className="text-[10px] text-muted-foreground uppercase tracking-widest mt-0.5">H2H</div>
    </div>
  );
}

export function BoutTags({
  match,
  heatConfig,
}: {
  match: MatchRowData;
  heatConfig: typeof HEAT_CONFIG;
}) {
  const { heatBand, rivalry, h2h, east, west } = match;
  const streak = east.h2h?.[west.id]?.streak ?? 0;

  return (
    <div className="flex items-center gap-1.5 flex-wrap mt-2">
      {heatBand && heatBand !== "dormant" && heatConfig[heatBand] && (
        <TooltipWrap
          content={
            <>
              <p className="text-xs max-w-[200px]">
                {rivalry?.tone && (
                  <span className="capitalize">{rivalry.tone.replace("_", " ")}</span>
                )}
                {rivalry && ` · ${rivalry.meetings} meetings`}
              </p>
            </>
          }
          side="bottom"
        >
          <Badge
            variant="outline"
            className={`text-[10px] gap-1 ${heatConfig[heatBand].classes} border`}
          >
            {heatConfig[heatBand].icon}
            {heatConfig[heatBand].label}
          </Badge>
        </TooltipWrap>
      )}

      {match.result?.isKinboshi && (
        <TooltipWrap
          content={<p className="text-xs max-w-[200px]">A Maegashira defeated a Yokozuna.</p>}
          side="bottom"
        >
          <Badge variant="outline" className="text-[10px] border-gold text-gold bg-gold/10 gap-1">
            <Trophy className="h-3 w-3 text-gold" /> Kinboshi
          </Badge>
        </TooltipWrap>
      )}

      {h2h.wins === 0 && h2h.losses === 0 && (
        <Badge variant="secondary" className="text-[10px] gap-1">
          <Users className="h-3 w-3" /> First Meeting
        </Badge>
      )}

      {streak >= 3 && (
        <Badge variant="outline" className="text-[10px] text-success border-success/25 gap-1">
          <TrendingUp className="h-3 w-3" />
          <RikishiName id={east.id} name={east.shikona} /> {streak}W streak
        </Badge>
      )}
      {streak <= -3 && (
        <Badge
          variant="outline"
          className="text-[10px] text-destructive border-destructive/25 gap-1"
        >
          <AlertTriangle className="h-3 w-3" />
          <RikishiName id={east.id} name={east.shikona} /> {Math.abs(streak)}L streak
        </Badge>
      )}
    </div>
  );
}

export function MatchFooter({
  match,
  heatConfig,
}: {
  match: MatchRowData;
  heatConfig: typeof HEAT_CONFIG;
}) {
  return (
    <>
      <BoutTags match={match} heatConfig={heatConfig} />
      {match.h2hCommentary && (match.h2h.wins > 0 || match.h2h.losses > 0) && (
        <p className="mt-1.5 text-[11px] text-muted-foreground/70 italic line-clamp-1 pl-5">
          {match.h2hCommentary}
        </p>
      )}
    </>
  );
}

/** Shikiri-prep tactic picker shown on pending player bouts. */
export function TacticPrepPanel({
  match,
  playerTactics,
  onTacticChange,
  onConfirm,
}: {
  match: MatchRowData;
  playerTactics?: Record<string, string>;
  onTacticChange?: (boutId: string, tactic: string) => void;
  onConfirm: () => void;
}) {
  return (
    <div
      className="mt-3 p-3 bg-card border rounded-md shadow-xs"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-2 mb-2 pb-2 border-b">
        <Swords className="h-4 w-4 text-primary" />
        <h4 className="font-semibold text-sm">Shikiri Prep: Set Tactic</h4>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs mb-3 p-2 bg-muted/30 rounded">
        <div className="text-muted-foreground">Opponent Style:</div>
        <div className="font-medium capitalize">
          {match.east.style} vs {match.west.style}
        </div>
        {match.scoutHint && (
          <div className="col-span-2 text-[10px] text-primary/70 italic">{match.scoutHint}</div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {TACTIC_ENTRIES.map((t) => {
          const isSelected = (playerTactics?.[match.boutId || ""] || DEFAULT_TACTIC) === t.id;
          return (
            <Button
              variant={isSelected ? "secondary" : "outline"}
              key={t.id}
              onClick={() => match.boutId && onTacticChange?.(match.boutId, t.id)}
              className={`h-auto p-2 justify-start flex-col items-start ${isSelected ? "bg-primary/10 border-primary ring-1 ring-primary" : ""}`}
            >
              <div className="flex items-center gap-1.5 w-full">
                <span className="font-semibold text-xs">{t.label}</span>
                {getTacticRiskIcon(t)}
              </div>
              <span className="text-[10px] text-muted-foreground font-normal">{t.desc}</span>
              <span className="text-[10px] text-muted-foreground/60 mt-0.5">
                {t.tachiaiPowerModifier > 0 && `+${t.tachiaiPowerModifier} power `}
                {t.tachiaiPowerModifier < 0 && `${t.tachiaiPowerModifier} power `}
                {t.fatigueCost > 0 && `| ${t.fatigueCost} fatigue`}
              </span>
            </Button>
          );
        })}
      </div>
      <div className="mt-3 pt-2 text-right">
        <Badge
          variant="outline"
          role="button"
          tabIndex={0}
          className="text-xs bg-muted hover:bg-muted/80 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary"
          onClick={onConfirm}
          onKeyDown={activationKeyHandler(onConfirm)}
        >
          Confirm & Sim Bout &rarr;
        </Badge>
      </div>
    </div>
  );
}
