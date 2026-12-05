import { Search, UserPlus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import { StableName } from "@/components/shared/ClickableName";
import { SumoAvatar } from "@/components/avatar/SumoAvatar";
import { resolveAvatar, candidateStageInput } from "@/presenters/projections/avatarProjections";
import { FOREIGN_RIKISHI_LIMIT_PER_HEYA } from "@/presenters/constants";
import { talentpool } from "@/presenters/reads";
import { getHeya, getOyakata } from "@/presenters/reads";
import { cn } from "@/lib/utils";
import type { TalentCandidate } from "@/engine/types/talent";
import { poolLabel, visibilityLabel } from "@/components/scouting/talentPoolLabels";
import type { WorldState } from "@/presenters/uiDigest";
import type { Heya } from "@/engine/types/heya";

function CandidateHeading({
  candidate,
  currentYear,
  visible,
  title,
  subtitle,
}: {
  candidate: TalentCandidate;
  currentYear: number;
  visible: boolean;
  title: string;
  subtitle: string;
}) {
  const avatar = visible
    ? resolveAvatar({
        id: candidate.personId,
        stored: candidate.avatarConfig,
        nationality: candidate.nationality,
        ...candidateStageInput(candidate, currentYear),
      })
    : undefined;
  return (
    <div className="flex items-center gap-3">
      <SumoAvatar avatar={avatar} size="md" fallback={visible ? candidate.name : "?"} />
      <div>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{subtitle}</CardDescription>
      </div>
    </div>
  );
}

export interface PoolSummaryEntry {
  pool: string;
  visible: number;
  hidden: number;
}

/** Recruitment overview card — stable summary, lead search, pool counts. */
export function RecruitmentOverviewCard({
  playerHeya,
  foreignCount,
  poolSummary,
  onReveal,
}: {
  playerHeya: Heya | null;
  foreignCount: number;
  poolSummary: PoolSummaryEntry[];
  onReveal: () => void;
}) {
  return (
    <Card className="paper">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Search className="h-5 w-5 text-primary" />
          Recruitment Overview
        </CardTitle>
        <CardDescription>
          Manage your stable's recruitment pipeline and candidate prospects.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {playerHeya && (
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm text-muted-foreground">My Stable</div>
              <div className="font-semibold">{playerHeya.name}</div>
            </div>
            <div className="text-sm text-muted-foreground flex flex-col items-end">
              <div>
                Runway:{" "}
                <span className="font-medium capitalize">{playerHeya.runwayBand ?? "unknown"}</span>
              </div>
              <div className="text-xs">
                Foreigners: {foreignCount}/{FOREIGN_RIKISHI_LIMIT_PER_HEYA}
              </div>
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={onReveal}>
            <Search className="h-4 w-4 mr-2" />
            Search for leads
          </Button>
          <div className="text-xs text-muted-foreground">
            This reveals hidden candidates into the list. Scouting a candidate increases scout
            report quality.
          </div>
        </div>
        {poolSummary.length > 0 && (
          <div className="flex flex-wrap gap-4 pt-2 border-t border-border/30">
            {poolSummary.map((s) => (
              <div key={s.pool} className="text-xs">
                <span className="font-medium">{poolLabel(s.pool)}</span>
                <span className="text-muted-foreground">
                  {" "}
                  : {s.visible} visible / {s.hidden} hidden
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** A single talent-pool candidate card with intel fog and scout/offer actions. */
export function TalentCandidateCard({
  candidate: c,
  world,
  focusId,
  playerHeyaId,
  onScout,
  onOffer,
}: {
  candidate: TalentCandidate;
  world: WorldState;
  focusId: string | undefined;
  playerHeyaId: string | undefined;
  onScout: (candidateId: string) => void;
  onOffer: (candidateId: string) => void;
}) {
  const intel = talentpool.getCandidateScoutingLevel(world, c.candidateId);
  const canShowName = c.visibilityBand === "public" || intel >= 65;
  const canShowDetails = c.visibilityBand === "public" || intel >= 35;
  const title = canShowName ? c.name : "Unknown Prospect";
  const sub = visibilityLabel(c.visibilityBand);

  return (
    <Card
      id={`candidate-${c.candidateId}`}
      className={cn("overflow-hidden", c.candidateId === focusId && "ring-2 ring-primary")}
    >
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CandidateHeading
            candidate={c}
            currentYear={world.year}
            visible={canShowName}
            title={title}
            subtitle={sub}
          />
          {c.tags.includes("amateur_star") && <Badge>Star</Badge>}
          {(c.nationality ?? "Japan") !== "Japan" && <Badge variant="secondary">Foreign</Badge>}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <div className="text-muted-foreground">Scout Level</div>
            <div className="font-mono">
              {intel >= 80
                ? "Full Report"
                : intel >= 50
                  ? "Good Report"
                  : intel >= 25
                    ? "Partial"
                    : "Limited"}
            </div>
          </div>
          <Progress value={intel} />
        </div>

        <Separator />

        <div className="text-sm space-y-1">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Age</span>
            <span>{world.year - c.birthYear}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Origin</span>
            <span>{canShowDetails ? c.originRegion : "—"}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Style</span>
            <span>{canShowDetails ? c.style : "—"}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Archetype</span>
            <span>{canShowDetails ? c.archetype.replace(/_/g, " ") : "—"}</span>
          </div>
        </div>

        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => onScout(c.candidateId)}>
            <Search className="h-4 w-4 mr-2" />
            Scout
          </Button>
          <Button
            className="flex-1"
            onClick={() => onOffer(c.candidateId)}
            disabled={!playerHeyaId}
          >
            <UserPlus className="h-4 w-4 mr-2" />
            Offer
          </Button>
        </div>

        {c.availabilityState === "in_talks" && (
          <div className="text-xs text-muted-foreground">
            In talks with {c.competingSuitors.length} stable
            {c.competingSuitors.length === 1 ? "" : "s"}.
            {intel >= 35 && c.competingSuitors.length > 0 && (
              <div className="mt-1 space-y-0.5">
                {c.competingSuitors.slice(0, 4).map((s) => {
                  const h = getHeya(world, s.heyaId);
                  const oy = h ? getOyakata(world, h.oyakataId) : null;
                  return (
                    <div key={s.heyaId} className="flex justify-between">
                      <span>{h ? <StableName id={h.id} name={h.name} /> : s.heyaId}</span>
                      <span className="opacity-80">{oy?.archetype ?? "oyakata"}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
