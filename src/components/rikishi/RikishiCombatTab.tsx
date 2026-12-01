/**
 * RikishiCombatTab.tsx
 *
 * Combat tab content for rikishi profile page.
 */

import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Activity, Shield, Flame } from "lucide-react";
import { RikishiRadarChart } from "@/components/rikishi/RikishiRadarChart";
import { RikishiPotentialPanel } from "@/components/rikishi/RikishiPotentialPanel";
import { KimariteDistributionChart } from "@/components/rikishi/KimariteDistributionChart";
import { useKimariteDistributionData } from "@/components/rikishi/useRikishiData";
import { cn } from "@/lib/utils";
import type { UIRikishi } from "@/presenters/uiModels";
import type { Rikishi } from "@/engine/types/index";
import { RIVALRY_HEAT_HIGH_THRESHOLD } from "@/constants/ui/animation";
import type { UIRivalEntry } from "@/presenters/rikishi/types";
import { getCombatArchetypeDescription } from "@/presenters/engineAccess";
import { resolveRegistryLabel } from "@/presenters/uiDigest";
import type { WorldState } from "@/presenters/uiDigest";

interface RikishiCombatTabProps {
  rikishi: UIRikishi;
  rawRikishi: Rikishi;
  isOwned?: boolean;
  world?: WorldState;
  playerHeyaId?: string | null;
}

export function RikishiCombatTab({ rikishi, rawRikishi, isOwned = false, world, playerHeyaId }: RikishiCombatTabProps) {
  const { rows: kimariteRows, totalWins } = useKimariteDistributionData(rikishi);
  const archetypeHistory = rawRikishi.archetypeHistory ?? [];
  return (
    <div className="space-y-8">
      <div className="grid md:grid-cols-2 gap-8">
        {/* Radar Chart */}
        <div className="space-y-6">
          <h3 className="text-xl font-display font-black flex items-center gap-2 uppercase tracking-tight">
            <Activity className="h-5 w-5 text-primary" /> Combat Radar
          </h3>
          <div className="bg-muted/20 rounded-lg p-6 border border-border/50">
            <RikishiRadarChart rikishi={rawRikishi} className="h-64" />
          </div>
        </div>

        {/* Archetype card */}
        <div className="space-y-6">
          <h3 className="text-xl font-display font-black flex items-center gap-2 uppercase tracking-tight">
            <Shield className="h-5 w-5 text-primary" /> Combat Archetype
          </h3>
          <div className="bg-muted/30 border-2 border-border/50 rounded-lg p-6 space-y-4">
            <div className="flex items-center gap-3">
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Badge className="text-[11px] font-black uppercase tracking-widest px-3 h-7 bg-primary/80 cursor-help">
                      {rikishi.styleName}
                    </Badge>
                  </TooltipTrigger>
                  {rikishi.combatArchetype && (
                    <TooltipContent>
                      <p className="max-w-xs">
                        {getCombatArchetypeDescription(rikishi.combatArchetype)}
                      </p>
                    </TooltipContent>
                  )}
                </Tooltip>
              </TooltipProvider>
              {rikishi.archetypeName.toLowerCase() !== rikishi.styleName.toLowerCase() && (
                <Badge
                  variant="outline"
                  className="text-[10px] font-black uppercase tracking-widest h-7"
                >
                  {rikishi.archetypeName}
                </Badge>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="bg-muted/40 rounded-lg p-3 space-y-1">
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  Preferred Grip
                </p>
                <p className="text-sm font-display font-black capitalize">
                  {rikishi.preferredGrip === "none" ? "No Preference" : rikishi.preferredGrip}
                </p>
              </div>
              <div className="bg-muted/40 rounded-lg p-3 space-y-1">
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  Grip Depth
                </p>
                <p className="text-sm font-display font-black capitalize">
                  {rikishi.preferredGripDepth}
                </p>
              </div>
            </div>
            {/* Style evolution — archetype transitions recorded by the weekly
                training tick (rawRikishi.archetypeHistory); hidden until the
                rikishi's style has actually changed. */}
            {archetypeHistory.length > 0 && (
              <div className="pt-3 border-t border-border/40 space-y-1.5">
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  Style Evolution
                </p>
                <ul className="space-y-1">
                  {archetypeHistory.map((h, i) => (
                    <li
                      key={`${h.archetype}-${h.year}-${i}`}
                      className="text-xs text-muted-foreground flex items-center justify-between gap-2"
                    >
                      <span className="font-bold capitalize">
                        {resolveRegistryLabel("archetypes", h.archetype)}
                      </span>
                      <span className="tabular-nums">{h.year}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Wins by technique — recorded kimarite distribution */}
      <KimariteDistributionChart rows={kimariteRows} totalWins={totalWins} />

      {/* Potential / CA vs PA panel — owned rikishi only */}
      <RikishiPotentialPanel
        rikishi={rawRikishi}
        isOwned={isOwned}
        world={world}
        observerHeyaId={playerHeyaId}
      />

      {/* Known Rivals Section (C5) */}
      <div className="space-y-6 pt-4 border-t border-border/50">
        <h3 className="text-xl font-display font-black flex items-center gap-2 uppercase tracking-tight">
          <Flame className="h-5 w-5 text-west" /> Known Rivals
        </h3>
        <div className="grid gap-3">
          {rikishi.topRivals.length > 0 ? (
            rikishi.topRivals.map((rival: UIRivalEntry) => (
              <div
                key={rival.opponentId}
                className="bg-muted/10 border border-border/30 rounded-lg p-3 flex items-center justify-between text-sm group hover:bg-muted/20 transition-all"
              >
                <div className="flex flex-col">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base">{rival.opponentShikona}</span>
                    <Badge
                      variant="outline"
                      className="text-[10px] uppercase font-black tracking-widest"
                    >
                      {rival.tone || "respect"}
                    </Badge>
                  </div>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-tight font-bold flex items-center gap-2">
                    Record: {rival.record} ({rival.totalBouts} bouts)
                    {Math.abs(rival.streak) > 1 && (
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] px-1 py-0 h-4 border-transparent bg-muted/20",
                          rival.streak > 0 ? "text-success" : "text-destructive"
                        )}
                      >
                        {rival.streak > 0 ? `W${rival.streak}` : `L${Math.abs(rival.streak)}`}
                      </Badge>
                    )}
                  </span>
                </div>
                <div className="flex flex-col items-end gap-1 w-24">
                  <div className="flex items-center justify-between w-full text-[10px] font-black uppercase tracking-tighter">
                    <span>HEAT</span>
                    <span className={rival.heat >= 70 ? "text-west" : "text-muted-foreground"}>
                      {Math.round(rival.heat)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                    <div
                      className={cn(
                        "h-full transition-all duration-1000",
                        rival.heat >= RIVALRY_HEAT_HIGH_THRESHOLD
                          ? "bg-west"
                          : rival.heat >= 40
                            ? "bg-gold"
                            : "bg-primary/40"
                      )}
                      style={{ width: `${rival.heat}%` }}
                    />
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="text-sm text-muted-foreground italic p-4 bg-muted/5 border border-dashed rounded-lg">
              No significant rivalries established yet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
