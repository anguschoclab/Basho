/**
 * GlobalCupParticipant.tsx
 * ========================
 * Participant card with nationality flag for Global Cup.
 */

import { cn } from "@/lib/utils";
import { RikishiAvatarLink, RikishiLink } from "@/components/shared/RikishiEntityLink";
import { useGame } from "@/state/game/useGame";
import { resolveAvatar, rikishiStageInput } from "@/presenters/projections/avatarProjections";
import { getFlagForNationality } from "@/presenters/projections/globalCupProjections";
import type { GlobalCupParticipant } from "@/engine/types/globalCup";

interface GlobalCupParticipantProps {
  participant: GlobalCupParticipant;
  isChampion?: boolean;
  className?: string;
}

/**
 * Card for a single Global Cup participant — record, seed, and bout controls.
 */
export function GlobalCupParticipantCard({
  participant,
  isChampion,
  className,
}: GlobalCupParticipantProps) {
  const flag = getFlagForNationality(participant.nationality);
  const { state } = useGame();
  const rikishi = state.world?.rikishi.get(participant.rikishiId);
  const avatar = rikishi
    ? resolveAvatar({
        id: rikishi.id,
        stored: rikishi.avatarConfig,
        nationality: rikishi.nationality,
        ...rikishiStageInput(rikishi, state.world?.year ?? 0),
      })
    : undefined;

  return (
    <div
      className={cn(
        "p-3 rounded-lg border transition-all",
        isChampion ? "border-gold bg-gold/10" : "border-border bg-card hover:border-primary/20",
        className
      )}
    >
      <div className="flex items-center gap-3">
        <div className="relative">
          <RikishiAvatarLink id={participant.rikishiId} name={participant.shikona} avatar={avatar} size="sm" fallback={participant.shikona} />
          <span className="absolute -bottom-1 -right-1 text-[10px] leading-none">{flag}</span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono font-bold text-muted-foreground uppercase">
              #{participant.seed}
            </span>
            <RikishiLink id={participant.rikishiId} name={participant.shikona} className="font-bold truncate" />
          </div>
          <div className="text-xs text-muted-foreground">
            {participant.rank}
            {participant.isChallenger && (
              <span className="ml-2 text-[10px] uppercase text-gold">Challenger</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
