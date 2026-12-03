/**
 * phase_pre_basho_assessment.ts
 * =============================
 * Pipeline Phase — Pre-basho health assessment and withdrawal recommendations.
 * Runs during pre_basho phase to assess rikishi health and recommend withdrawals.
 */

import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { PreBashoAssessment } from "@/engine/types/world";
import { triggerPreBashoJournalism } from "@/engine/media/MediaService";
import { mergeImpacts } from "@/engine/core/impactMerge";
import { getRikishi } from "@/engine/core/queries";
import { rngForWorld } from "@/engine/core/rng";
import {
  ASSESSMENT_DAYS_MAX,
  INJURY_SERIOUS_PENALTY,
  INJURY_MINOR_PENALTY,
  FATIGUE_HEALTH_PENALTY,
  NPC_DEFY_WITHDRAWAL_CHANCE,
  CONDITION_HEALTH_PENALTY,
  STAMINA_HEALTH_PENALTY,
  HEALTH_CRITICAL_THRESHOLD,
  HEALTH_WARNING_THRESHOLD,
  HEALTH_CAUTION_THRESHOLD,
  HEALTH_MINOR_THRESHOLD,
} from "@/constants/engine/healthAssessment";

/**
 * Run pre-basho health assessment for all rikishi.
 * Assesses injury risk, recommends training focus, and suggests withdrawals.
 */
export function phase_pre_basho_assessment(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase_pre_basho_assessment");

  // Only run during pre_basho phase
  if (world.cyclePhase !== "pre_basho") {
    return builder.build();
  }

  // Only run once per pre_basho phase (check if already assessed)
  if (world.runtime.preBashoAssessment?.assessedAtWeek === world.calendar?.currentWeek) {
    return builder.build();
  }

  // Run assessment in the middle of pre_basho phase (interimDaysRemaining around 7-14)
  const daysRemaining = world.runtime.interimDaysRemaining ?? 0;
  // The phase is entered at ≤6 days remaining — the previous [MIN, MAX] window
  // (7–14) was unreachable, so this assessment never ran.
  if (daysRemaining <= 0 || daysRemaining > ASSESSMENT_DAYS_MAX) {
    return builder.build();
  }

  // Assess all rikishi
  const rikishiAssessments = new Map();
  let totalHealthScore = 0;
  let totalRikishi = 0;
  let withdrawalsRecommended = 0;

  for (const rikishiId of world.activeRikishiIds) {
    const rikishi = getRikishi(world, rikishiId);
    if (!rikishi || !rikishi.heyaId) continue;

    const assessment = assessRikishi(rikishi);
    rikishiAssessments.set(rikishiId, assessment);

    totalHealthScore += assessment.healthScore;
    totalRikishi++;

    if (assessment.withdrawalRecommended) {
      withdrawalsRecommended++;

      // For NPCs, automatically withdraw if recommended
      // For players, just mark as recommended (UI will handle actual withdrawal)
      if (world.playerHeyaId !== rikishi.heyaId) {
        // W AA10 — a seeded minority of NPC rikishi defy the recommendation
        // and enter injured anyway ("he wouldn't listen"). The assessment
        // still records withdrawalRecommended, which the post-basho press
        // reads as doubted-entry context.
        const defyRng = rngForWorld(world, "health", `pre_basho_defy_${rikishiId}`);
        if (defyRng.next() < NPC_DEFY_WITHDRAWAL_CHANCE) {
          builder.logEvent(
            "MEDICAL_REPORT",
            "injury",
            {
              shikona: rikishi.shikona,
              rikishiId,
              incident: "Defied Withdrawal Advice",
              narrative: [
                {
                  text: `${rikishi.shikona} was advised to sit out but refused — he intends to fight through the injury.`,
                  id: `defy-${rikishiId}-${world.year}`,
                  phase: "pre_bout" as const,
                  tags: ["kyujo", "defiance"] as const,
                },
              ],
            },
            { importance: "notable" }
          );
          continue;
        }
        builder.updateRikishi(rikishiId, {
          isKyujo: true,
          kyujoReason: "injury" as const,
          medicalCertificate: {
            injury: rikishi.injuryStatus?.type || "unknown",
            severity: rikishi.injuryStatus?.severity || "moderate",
            treatmentWeeks: rikishi.injuryWeeksRemaining ?? 4,
            submittedDate: world.calendar?.currentWeek ?? 0,
          },
        });
      }
    }
  }

  const overallHealthScore = totalRikishi > 0 ? totalHealthScore / totalRikishi : 100;

  const assessment: PreBashoAssessment = {
    assessedAtWeek: world.calendar?.currentWeek ?? 0,
    rikishiAssessments,
    overallHealthScore,
    withdrawalsThisAssessment: withdrawalsRecommended,
  };

  builder.updateRuntime({ preBashoAssessment: assessment });

  const baselineImpact = builder.build();
  const journalismImpact = triggerPreBashoJournalism(world);

  return mergeImpacts([baselineImpact, journalismImpact]);
}

/**
 * Assess a single rikishi's health status.
 */
function assessRikishi(rikishi: Rikishi): {
  rikishiId: string;
  healthScore: number;
  injuryRisk: "low" | "medium" | "high";
  recommendedFocus: "protect" | "rebuild" | "normal";
  withdrawalRecommended: boolean;
} {
  const rikishiId = rikishi.id;

  // Calculate health score based on multiple factors
  let healthScore = 100;

  // Subtract for injury
  if (rikishi.injured) {
    healthScore -= INJURY_SERIOUS_PENALTY;
    if (rikishi.injuryStatus?.severity === "serious") {
      healthScore -= INJURY_SERIOUS_PENALTY;
    } else if (rikishi.injuryStatus?.severity === "moderate") {
      healthScore -= INJURY_MINOR_PENALTY;
    }
  }

  // Subtract for fatigue
  healthScore -= rikishi.fatigue * FATIGUE_HEALTH_PENALTY;

  // Subtract for low condition
  healthScore -= (100 - (rikishi.condition ?? 100)) * CONDITION_HEALTH_PENALTY;

  // Subtract for low stamina
  healthScore -= (100 - (rikishi.stats.stamina ?? 100)) * STAMINA_HEALTH_PENALTY;

  // Clamp health score to 0-100
  healthScore = Math.max(0, Math.min(100, healthScore));

  // Determine injury risk
  let injuryRisk: "low" | "medium" | "high" = "low";
  if (healthScore < HEALTH_CRITICAL_THRESHOLD) {
    injuryRisk = "high";
  } else if (healthScore < HEALTH_WARNING_THRESHOLD) {
    injuryRisk = "medium";
  }

  // Determine recommended focus
  let recommendedFocus: "protect" | "rebuild" | "normal" = "normal";
  if (rikishi.injured || healthScore < HEALTH_CAUTION_THRESHOLD) {
    recommendedFocus = "protect";
  } else if (healthScore < HEALTH_MINOR_THRESHOLD) {
    recommendedFocus = "rebuild";
  }

  // Determine if withdrawal is recommended
  const withdrawalRecommended =
    rikishi.injured &&
    (rikishi.injuryStatus?.severity === "serious" || rikishi.injuryWeeksRemaining > 3);

  return {
    rikishiId,
    healthScore,
    injuryRisk,
    recommendedFocus,
    withdrawalRecommended,
  };
}
