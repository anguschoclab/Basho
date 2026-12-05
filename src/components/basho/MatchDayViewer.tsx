// MatchDayViewer.tsx - Polished match day panel with staggered animations,
// east/west color coding, and immersive bout cards

import { useMemo, useState } from "react";
import { BoutCard } from "@/components/basho/BoutCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CircleDot, Swords } from "lucide-react";
import { compareRanks, buildBoutPreviewUI } from "@/presenters/uiDigest";
import { toRankPosition } from "@/presenters/format";
import { BoutPreMatchOverlay } from "@/components/basho/BoutPreMatchOverlay";
import type { BoutMatchUI } from "@/presenters/types";
import type { UIRikishi } from "@/presenters/rikishi/index";
import type { WorldState } from "@/presenters/uiDigest";
import type { MatchRowData } from "@/components/basho/boutCardTypes";

// ── Types ──────────────────────────────────────────────

type ScoutingMap = NonNullable<
  import("@/engine/types/world").RecruitmentState["playerKnowledge"]
>["scouting"];

/** Enriched display row: canonical BoutMatchUI plus BoutCard's east/west refs. */
type ViewerMatch = Omit<BoutMatchUI, "result"> & {
  result?: NonNullable<BoutMatchUI["result"]>;
  east: UIRikishi;
  west: UIRikishi;
  scoutHint?: string;
};

/** Scouting hint for a player bout, derived from the player's knowledge of the opponent. */
function scoutHintFor(
  match: Pick<BoutMatchUI, "isPlayerBout" | "eastRikishi" | "westRikishi">,
  scouting: ScoutingMap
): string | undefined {
  if (!match.isPlayerBout || !scouting) return undefined;
  const opponentId =
    match.eastRikishi?.isPlayerOwned === false
      ? match.eastRikishi?.id
      : match.westRikishi?.isPlayerOwned === false
        ? match.westRikishi?.id
        : null;
  if (!opponentId) return undefined;
  const scouted = scouting[opponentId];
  if (!scouted?.publicInfo?.archetype) return undefined;
  return `Scouting: likely ${scouted.publicInfo.archetype} fighter (Lvl ${scouted.scoutingLevel})`;
}

/** Defines the structure for match day viewer props. */
interface MatchDayViewerProps {
  matches: BoutMatchUI[]; // enriched via projectBashoUIDigest
  world: WorldState;
  /** Returns false when the mutation was drop-guarded (tick in flight). */
  onBoutClick?: (match: BoutMatchUI) => boolean;
  onTacticChange?: (boutId: string, tactic: string) => void;
  playerTactics?: Record<string, string>;
}

// ── Main Component ─────────────────────────────────────

export function MatchDayViewer({
  matches,
  world,
  onBoutClick,
  onTacticChange,
  playerTactics = {},
}: MatchDayViewerProps) {
  const [previewBoutId, setPreviewBoutId] = useState<string | null>(null);

  const previewData = useMemo(() => {
    if (!previewBoutId) return null;
    return buildBoutPreviewUI(previewBoutId, world);
  }, [previewBoutId, world]);

  const handleBoutClick = (match: MatchRowData) => {
    // Show pre-match overlay for pending player bouts
    if (match.boutId && !match.result && match.isPlayerBout) {
      setPreviewBoutId(match.boutId);
      return;
    }
    // Pass the canonical BoutMatchUI (rows are enriched spread copies).
    const source = match.boutId ? matches.find((m) => m.boutId === match.boutId) : undefined;
    if (source) onBoutClick?.(source);
  };

  const sortedMatches = useMemo(() => {
    const scouting = world?.recruitment.playerKnowledge?.scouting;
    const mapped = [...matches].map((m): ViewerMatch | null => {
      if (!m) return m;
      const enriched: ViewerMatch = {
        ...m,
        result: m.result ?? undefined,
        east: m.eastRikishi,
        west: m.westRikishi,
      };
      enriched.scoutHint = scoutHintFor(enriched, scouting);
      return enriched;
    });
    return mapped.sort((a, b) => {
      if (!a || !b) return 0;
      if (a.isPlayerBout !== b.isPlayerBout) return a.isPlayerBout ? -1 : 1;
      const aHeat = a.rivalry?.heat ?? 0;
      const bHeat = b.rivalry?.heat ?? 0;
      if (aHeat !== bHeat) return bHeat - aHeat;
      const aPlayed = !!a.result;
      const bPlayed = !!b.result;
      if (aPlayed !== bPlayed) return aPlayed ? 1 : -1;
      const aPos = toRankPosition({
        rank: a.eastRikishi.rank,
        side: a.eastRikishi.side,
        rankNumber: a.eastRikishi.rankNumber,
      });
      const bPos = toRankPosition({
        rank: b.eastRikishi.rank,
        side: b.eastRikishi.side,
        rankNumber: b.eastRikishi.rankNumber,
      });
      return compareRanks(aPos, bPos);
    });
  }, [matches, world?.recruitment.playerKnowledge?.scouting]);

  const completedCount = useMemo(() => {
    let count = 0;
    for (const m of sortedMatches) if (m?.result) count++;
    return count;
  }, [sortedMatches]);

  const handleBeginPreview = () => {
    const match = matches.find((m) => m.boutId === previewData?.boutId);
    if (!match) {
      setPreviewBoutId(null);
      return;
    }
    // Close only when the mutation actually dispatched: a mid-tick drop must
    // not strand the player — the overlay stays up so they can retry once
    // the tick lands (the drop itself surfaces via commandRejected).
    const dispatched = onBoutClick?.(match);
    if (dispatched !== false) setPreviewBoutId(null);
  };

  if (sortedMatches.length === 0) {
    return (
      <Card className="paper">
        <CardContent className="py-12 text-center">
          <CircleDot className="h-8 w-8 mx-auto text-muted-foreground/40 mb-3" />
          <p className="text-muted-foreground text-sm">No matches scheduled for today.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      {previewData && (
        <BoutPreMatchOverlay
          preview={previewData}
          onDismiss={() => setPreviewBoutId(null)}
          onBegin={handleBeginPreview}
        />
      )}
      <Card className="paper overflow-hidden">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Swords className="h-4.5 w-4.5" />
              Today's Card
            </CardTitle>
            <Badge variant="secondary" className="font-mono text-xs">
              {completedCount}/{sortedMatches.length}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="flex h-0.5">
            <div className="flex-1 bg-east/30" />
            <div className="flex-1 bg-west/30" />
          </div>

          <div className="divide-y divide-border/50 max-h-[620px] overflow-auto">
            {sortedMatches.map((match, i) =>
              match ? (
                <BoutCard
                  key={match.boutId || `${match.eastRikishiId}-${match.westRikishiId}-${i}`}
                  match={match}
                  idx={i}
                  onBoutClick={handleBoutClick}
                  onTacticChange={onTacticChange}
                  playerTactics={playerTactics}
                />
              ) : null
            )}
          </div>
        </CardContent>
      </Card>
    </>
  );
}
