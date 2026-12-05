import { Badge } from "@/components/ui/badge";
import { TooltipWrap } from "@/components/ui/tooltip-wrap";
import { Sparkles } from "lucide-react";
import type { PersonUranaiDTO } from "@/presenters/projections/uranaiProjections";
import type { AishoCompatibility } from "@/presenters/uiDigest";

export function RikishiUranaiCard({
  uranai,
  mentorCompatibility,
}: {
  uranai: PersonUranaiDTO;
  mentorCompatibility?: AishoCompatibility;
}) {
  return (
    <div className="bg-muted/20 border border-border/50 rounded-lg p-4 space-y-3">
      <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
        <Sparkles className="h-3.5 w-3.5 text-gold" /> Fortune & Tradition
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
        <div>
          <span className="opacity-60">Eto</span>
          <div className="font-bold capitalize">{uranai.etoAnimal}</div>
        </div>
        <div>
          <span className="opacity-60">Western sign</span>
          <div className="font-bold capitalize">{uranai.westernSign}</div>
        </div>
        <div>
          <span className="opacity-60">Nine Star Ki</span>
          <div className="font-bold capitalize">{uranai.nineStarKi}</div>
        </div>
        <div>
          <span className="opacity-60">Blood type</span>
          <div className="font-bold">{uranai.bloodType ?? "Unknown"}</div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 text-[10px] uppercase tracking-widest">
        <Badge variant="outline" className="font-bold">
          Yakudoshi: {uranai.yakudoshiBand}
        </Badge>
        <Badge variant="outline" className="font-bold">
          Four Pillars: {uranai.chartAvailability.fourPillars}
        </Badge>
        {uranai.beliefBand !== "unknown" && (
          <Badge variant="outline" className="font-bold">
            Belief: {uranai.beliefBand}
          </Badge>
        )}
        {mentorCompatibility && (
          <TooltipWrap content={mentorCompatibility.explanation} side="top">
            <Badge variant="outline" className="font-bold cursor-help">
              Mentor aishō: {mentorCompatibility.band}
            </Badge>
          </TooltipWrap>
        )}
      </div>
      {uranai.familyMembers.length > 0 && (
        <div className="pt-2 border-t border-border/40 space-y-1">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Family</div>
          <div className="flex flex-wrap gap-1.5">
            {uranai.familyMembers.slice(0, 5).map((member) => (
              <Badge key={member.personId} variant="outline" className="text-[10px] font-bold">
                {member.relation}: {member.displayName} · b. {member.birthYear}
              </Badge>
            ))}
          </div>
        </div>
      )}
      {uranai.recentReadings.length > 0 && (
        <div className="pt-2 border-t border-border/40 space-y-2">
          {uranai.recentReadings.slice(0, 2).map((reading) => (
            <div key={reading.actionKey} className="text-xs">
              <div className="font-bold capitalize">{reading.headline}</div>
              <div className="text-muted-foreground leading-snug">{reading.detail}</div>
              {reading.directional && (
                <div className="mt-1 rounded border border-border/40 bg-background/40 p-2 space-y-1">
                  <div className="text-[10px] uppercase tracking-widest opacity-70">
                    Directions: favorable{" "}
                    {reading.directional.favorableDirections.join(", ") || "none"} · caution{" "}
                    {reading.directional.cautionDirections.join(", ") || "none"}
                  </div>
                  {reading.directional.journeys.slice(0, 3).map((journey) => (
                    <div
                      key={`${reading.actionKey}-${journey.destination}`}
                      className="text-[10px] text-muted-foreground"
                    >
                      {journey.origin} → {journey.destination}: {journey.direction} ·{" "}
                      {journey.verdict}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
