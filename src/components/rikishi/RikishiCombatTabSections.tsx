/**
 * RikishiCombatTabSections.tsx
 *
 * Extracted section components for RikishiCombatTab (function-length budget).
 */

import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Shield } from "lucide-react";
import { getCombatArchetypeDescription } from "@/presenters/engineAccess";
import { resolveRegistryLabel } from "@/presenters/uiDigest";
import type { UIRikishi } from "@/presenters/uiModels";
import type { Rikishi } from "@/engine/types/index";

interface CombatArchetypeCardProps {
  rikishi: UIRikishi;
  rawRikishi: Rikishi;
}

export function CombatArchetypeCard({ rikishi, rawRikishi }: CombatArchetypeCardProps) {
  const archetypeHistory = rawRikishi.archetypeHistory ?? [];
  return (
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
  );
}
