/**
 * PreBashoAssessment.tsx (exports PreBashoAssessmentPanel)
 * =====================
 * Dashboard widget showing pre-basho health assessment and withdrawal recommendations.
 */

import React from "react";
import { useNavigate } from "@tanstack/react-router";
import { useGame } from "@/state/game/useGame";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Shield, Activity, UserMinus } from "lucide-react";
import { TooltipWrap } from "@/components/ui/tooltip-wrap";
import { RikishiName } from "@/components/shared/ClickableName";
import { RikishiAvatarLink } from "@/components/shared/RikishiEntityLink";
import { resolveAvatar, rikishiStageInput } from "@/presenters/projections/avatarProjections";
import { BaseWidget } from "@/components/dashboard/BaseWidget";
import { EmptyState } from "@/components/ui/EmptyState";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { PreBashoAssessment as PreBashoAssessmentType, WorldState } from "@/presenters/uiDigest";
import type { AvatarRenderData } from "@/engine/types/avatar";

const AssessmentRow = React.memo(
  ({
    rikishiId,
    shikona,
    avatar,
    injuryRisk,
    withdrawalRecommended,
    recommendedFocus,
    healthScore,
  }: {
    rikishiId: string;
    shikona: string;
    avatar?: AvatarRenderData;
    injuryRisk: string;
    withdrawalRecommended: boolean;
    recommendedFocus: string;
    healthScore: number;
  }) => {
    return (
      <div className="flex items-center justify-between py-1 px-2 rounded-md hover:bg-muted/50 text-xs">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <RikishiAvatarLink id={rikishiId} name={shikona} avatar={avatar} size="xs" fallback={shikona} />
          <span className="font-medium truncate">
            <RikishiName id={rikishiId} name={shikona} />
          </span>
          <Badge
            variant={
              injuryRisk === "low"
                ? "default"
                : injuryRisk === "medium"
                  ? "secondary"
                  : "destructive"
            }
            className="shrink-0"
          >
            {injuryRisk}
          </Badge>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {withdrawalRecommended && (
            <TooltipWrap content="Withdrawal recommended due to injury" side="left">
              <AlertTriangle className="h-3 w-3 text-destructive" />
            </TooltipWrap>
          )}
          {recommendedFocus !== "normal" && (
            <TooltipWrap content={`Recommended focus: ${recommendedFocus}`} side="left">
              <Shield
                className={`h-3 w-3 ${recommendedFocus === "protect" ? "text-destructive" : "text-warning"}`}
              />
            </TooltipWrap>
          )}
          <span className="text-muted-foreground w-8 text-right">{Math.round(healthScore)}%</span>
        </div>
      </div>
    );
  }
);

const AssessmentList = React.memo(
  ({ assessment, world }: { assessment: PreBashoAssessmentType; world: WorldState }) => {
    const nodes = [];
    for (const [rikishiId, rikishiAssessment] of assessment.rikishiAssessments.entries()) {
      const rikishi = world.rikishi.get(rikishiId);
      if (!rikishi) continue;

      nodes.push(
        <AssessmentRow
          key={rikishiId}
          rikishiId={rikishiId}
          shikona={rikishi.shikona}
          avatar={resolveAvatar({
            id: rikishi.id,
            stored: rikishi.avatarConfig,
            nationality: rikishi.nationality,
            ...rikishiStageInput(rikishi, world.year),
          })}
          injuryRisk={rikishiAssessment.injuryRisk}
          withdrawalRecommended={rikishiAssessment.withdrawalRecommended}
          recommendedFocus={rikishiAssessment.recommendedFocus}
          healthScore={rikishiAssessment.healthScore}
        />
      );
    }

    return <>{nodes}</>;
  }
);

export function PreBashoAssessmentPanel() {
  const navigate = useNavigate();
  const { state } = useGame();
  const world = state.world;
  const assessment = world?.runtime.preBashoAssessment;

  // Only show during pre_basho phase
  if (world?.cyclePhase !== "pre_basho" || !assessment) {
    return null;
  }

  const daysRemaining = world.runtime.interimDaysRemaining ?? 0;

  const footerAction =
    assessment.withdrawalsThisAssessment > 0
      ? {
          label: "View Roster for Withdrawals",
          onClick: () => navigate({ to: "/stable/roster" }),
        }
      : undefined;

  return (
    <BaseWidget
      title="Pre-Basho Assessment"
      icon={Activity}
      footerAction={footerAction}
      headerContent={
        <span className="text-[10px] text-muted-foreground">{daysRemaining} days left</span>
      }
    >
      {assessment.rikishiAssessments.size === 0 ? (
        <EmptyState compact icon={Activity} title="No assessment data" />
      ) : (
        <div className="space-y-4">
          {/* Overall Health Score */}
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Overall Health Score</span>
            <Badge
              variant={
                assessment.overallHealthScore >= 70
                  ? "default"
                  : assessment.overallHealthScore >= 50
                    ? "secondary"
                    : "destructive"
              }
            >
              {Math.round(assessment.overallHealthScore)}%
            </Badge>
          </div>

          {/* Withdrawals Recommended */}
          {assessment.withdrawalsThisAssessment > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Withdrawals Recommended</span>
              <Badge variant="destructive" className="flex items-center gap-1">
                <UserMinus className="h-3 w-3" />
                {assessment.withdrawalsThisAssessment}
              </Badge>
            </div>
          )}

          {/* Rikishi Assessments */}
          <ScrollArea className="max-h-60">
            <div className="space-y-2 pr-4">
              <AssessmentList assessment={assessment} world={world} />
            </div>
          </ScrollArea>
        </div>
      )}
    </BaseWidget>
  );
}
