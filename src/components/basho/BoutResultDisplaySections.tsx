/**
 * BoutResultDisplaySections.tsx
 *
 * Section components for BoutResultDisplay — the winner reveal (avatars,
 * upset/kinboshi badges, kenshō), the kimarite card, and the stats row.
 */

import { cn } from "@/lib/utils";
import type { BoutResult } from "@/engine/types/basho";
import type { UIRikishi } from "@/presenters/rikishi/types";
import { Badge } from "@/components/ui/badge";
import { RikishiName } from "@/components/shared/ClickableName";
import { RikishiAvatarLink } from "@/components/shared/RikishiEntityLink";
import { Trophy, Zap, Timer, Shield } from "lucide-react";
import { formatStance } from "@/presenters/uiDigest";
import { KimariteTag } from "@/components/ui/KimariteTag";
import { GlossaryTip } from "@/components/ui/GlossaryTip";

/** Winner announcement — badges, winner/loser avatars, defeat line, kenshō (or Official Draw). */
export function WinnerReveal({
  result,
  winner,
  loser,
  eastRikishi,
  westRikishi,
  isUpset,
}: {
  result: BoutResult;
  winner: UIRikishi | undefined;
  loser: UIRikishi | undefined;
  eastRikishi?: UIRikishi;
  westRikishi?: UIRikishi;
  isUpset: boolean;
}) {
  if (result.isDraw) {
    const east = eastRikishi ?? winner;
    const west = westRikishi ?? loser;
    return (
      <div className="result-reveal">
        <Badge variant="outline" className="mb-3 gap-1 border-gold/50 text-gold">
          OFFICIAL DRAW
        </Badge>
        <div className="flex items-center justify-center gap-6 mb-3">
          {east && (
            <div className="flex flex-col items-center gap-1">
              <RikishiAvatarLink id={east.id} name={east.shikona}
                avatar={east.avatar}
                size="xl"
                expression="neutral"
                fallback={east.shikona}
                avatarClassName="border-2 border-east/50 shadow-xs"
              />
              <span className="text-xs text-muted-foreground">East</span>
            </div>
          )}
          <div className="text-2xl font-bold text-muted-foreground">△</div>
          {west && (
            <div className="flex flex-col items-center gap-1">
              <RikishiAvatarLink id={west.id} name={west.shikona}
                avatar={west.avatar}
                size="xl"
                expression="neutral"
                fallback={west.shikona}
                avatarClassName="border-2 border-west/50 shadow-xs"
              />
              <span className="text-xs text-muted-foreground">West</span>
            </div>
          )}
        </div>
        <h2 className="font-display text-xl font-bold text-foreground mb-1">
          {east ? <RikishiName id={east.id} name={east.shikona} /> : "East"} —{" "}
          {west ? <RikishiName id={west.id} name={west.shikona} /> : "West"}
        </h2>
        <p className="text-sm text-muted-foreground">No decision awarded ({result.kimariteName})</p>
      </div>
    );
  }

  return (
    <div className="result-reveal">
      {isUpset && (
        <Badge variant="destructive" className="mb-3 animate-scale-in gap-1">
          <Zap className="h-3 w-3" /> UPSET!
        </Badge>
      )}
      {result.isKinboshi && (
        <Badge variant="outline" className="mb-3 animate-scale-in gap-1 border-gold text-gold">
          <Trophy className="h-3 w-3" /> KINBOSHI — 金星
        </Badge>
      )}

      {/* Winner/Loser avatars */}
      <div className="flex items-center justify-center gap-6 mb-3">
        {winner && (
          <div className="flex flex-col items-center gap-1">
            <RikishiAvatarLink id={winner.id} name={winner.shikona}
              avatar={winner.avatar}
              size="xl"
              expression="confident"
              fallback={winner.shikona}
              avatarClassName="border-2 border-gold/50 shadow-lg"
            />
            <span className="text-xs text-muted-foreground">Winner</span>
          </div>
        )}
        <div className="text-2xl font-bold text-muted-foreground">VS</div>
        {loser && (
          <div className="flex flex-col items-center gap-1">
            <RikishiAvatarLink id={loser.id} name={loser.shikona}
              avatar={loser.avatar}
              size="xl"
              expression="neutral"
              fallback={loser.shikona}
              avatarClassName="border-2 border-muted opacity-70"
            />
            <span className="text-xs text-muted-foreground">Loser</span>
          </div>
        )}
      </div>

      <div className="flex items-center justify-center gap-2 mb-1">
        <Trophy className="h-5 w-5 text-gold" />
        <h2 className="font-display text-2xl font-bold text-foreground winner-glow">
          {winner ? <RikishiName id={winner.id} name={winner.shikona} /> : "Unknown"}
        </h2>
      </div>

      <p className="text-sm text-muted-foreground">
        defeats{" "}
        <span className="font-medium text-foreground/70">
          {loser ? <RikishiName id={loser.id} name={loser.shikona} /> : "Unknown"}
        </span>
      </p>
      {(result.kenshoEnvelopes ?? 0) > 0 && (
        <p className="mt-2 text-xs font-medium text-gold">
          {result.kenshoEnvelopes} kenshō envelopes collected
        </p>
      )}
    </div>
  );
}

/** Winning-technique card — name, kanji, description, rarity badge. */
export function KimariteCard({
  kimariteId,
  kimariteName,
  kimariteNameJa,
  kimariteDescription,
  isDraw = false,
  rarity,
  compact,
  kimariteObservedPct,
}: {
  kimariteId: string;
  kimariteName: string;
  kimariteNameJa: string;
  kimariteDescription: string;
  isDraw?: boolean;
  rarity: string;
  compact: boolean;
  kimariteObservedPct?: number;
}) {
  return (
    <div
      className={cn(
        "rounded-lg p-4 border",
        rarity === "legendary"
          ? "kimarite-rare border-gold/30"
          : rarity === "rare"
            ? "kimarite-rare"
            : "bg-secondary/40 border-border/50"
      )}
    >
      <p className="text-[10px] text-muted-foreground uppercase tracking-[0.15em] mb-1.5">
        {isDraw ? "Official Ruling" : "Winning Technique"}
      </p>
      <KimariteTag
        kimariteId={kimariteId}
        kimariteName={kimariteName}
        observedPct={kimariteObservedPct}
        className="font-display text-xl font-semibold text-foreground"
      />
      {kimariteNameJa && (
        <p className="text-base text-muted-foreground/80 mt-0.5">{kimariteNameJa}</p>
      )}
      {kimariteDescription && !compact && (
        <p className="text-xs text-muted-foreground mt-2 max-w-sm mx-auto">{kimariteDescription}</p>
      )}
      {rarity && rarity !== "common" && !compact && (
        <Badge
          variant="outline"
          className={cn(
            "mt-2.5 capitalize text-[10px]",
            rarity === "legendary" && "border-gold text-gold",
            rarity === "rare" && "border-accent text-accent",
            rarity === "uncommon" && "border-primary text-primary"
          )}
        >
          {rarity}
        </Badge>
      )}
    </div>
  );
}

/** Stats row — tachiai winner, stance, duration. */
export function BoutStatsRow({
  result,
  eastRikishi,
  westRikishi,
  tachiaiWinner,
  duration,
}: {
  result: BoutResult;
  eastRikishi: UIRikishi;
  westRikishi: UIRikishi;
  tachiaiWinner: BoutResult["tachiaiWinner"];
  duration: number;
}) {
  return (
    <div className="grid grid-cols-3 gap-3 text-xs">
      <div className="flex flex-col items-center gap-1 p-2 rounded-md bg-muted/30">
        <Zap className="h-3.5 w-3.5 text-muted-foreground" />
        <GlossaryTip termId="tachiai">
          <p className="text-[10px] text-muted-foreground uppercase">Tachiai</p>
        </GlossaryTip>
        <p
          className={cn(
            "font-medium text-sm",
            tachiaiWinner === "east"
              ? "text-east"
              : tachiaiWinner === "west"
                ? "text-west"
                : "text-muted-foreground"
          )}
        >
          {tachiaiWinner === "east"
            ? (eastRikishi?.shikona ?? "—")
            : tachiaiWinner === "west"
              ? (westRikishi?.shikona ?? "—")
              : "—"}
        </p>
      </div>

      <div className="flex flex-col items-center gap-1 p-2 rounded-md bg-muted/30">
        <Shield className="h-3.5 w-3.5 text-muted-foreground" />
        <p className="text-[10px] text-muted-foreground uppercase">Stance</p>
        <p className="font-medium text-sm text-foreground">{formatStance(result.stance)}</p>
      </div>

      <div className="flex flex-col items-center gap-1 p-2 rounded-md bg-muted/30">
        <Timer className="h-3.5 w-3.5 text-muted-foreground" />
        <p className="text-[10px] text-muted-foreground uppercase">Duration</p>
        <p className="font-medium text-sm text-foreground">
          {duration > 0 ? `${duration} ticks` : "—"}
        </p>
      </div>
    </div>
  );
}
