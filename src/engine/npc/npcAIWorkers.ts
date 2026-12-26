/**
 * npcAIWorkers.ts
 * =================
 * Worker logic for NPC AI decision making.
 */

import type { WorldState, PendingExhibition } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Id } from "@/engine/types/common";
import { TrainingIntensity, TrainingFocus, RecoveryEmphasis } from "@/engine/types/training";
import { getRikishi } from "@/engine/core/queries";
import {
  decideTrainingIntensity,
  decideTrainingFocus,
  decideRecovery,
  decideScoutingPriority,
  identifyProtects,
  type TrainingIntensityResult,
  type TrainingFocusResult,
  type RecoveryResult,
  type ScoutingPriorityResult,
  type ProtectResult,
} from "@/engine/npc/strategy/NPCStrategyService";
import { PerceptionSnapshot, RikishiPerception } from "@/engine/npc/perception";
import { destr } from "destr";
import {
  OyakataStyleProfile,
  RecruitmentPhilosophy,
} from "@/engine/npc/personas/oyakataStylePreferences";
import { OyakataMood, OyakataArchetype } from "@/engine/types/oyakata";
import { Style } from "@/engine/types/combat";
import { RNGRegistry } from "@/engine/core/RNGRegistry";
import type { TrainingPhilosophy } from "@/engine/types/dynasty";

export interface TrainingWorkerContext {
  perception: PerceptionSnapshot;
  riskAppetite: number;
  welfareDiscipline: number;
  mood: OyakataMood;
  complianceCap?: TrainingIntensity;
  philosophy?: RecruitmentPhilosophy;
  styleBias?: Style | "neutral";
  tradition: number;
  /** W6.5 synthesis inputs — stable culture + master tenure/personality. */
  archetype: OyakataArchetype;
  trainingPhilosophy: TrainingPhilosophy;
  yearsInCharge: number;
  intensityDrift?: number;
}

export interface TrainingWorkerResult {
  trainingIntensity: TrainingIntensity;
  trainingFocus: TrainingFocus;
  recovery: RecoveryEmphasis;
  reasoning: string[];
}

export interface ScoutingWorkerContext {
  runwayBand: string;
  rosterSize: number;
  rosterStrengthBand: string;
  ambition: number;
  hasSleeperScout: boolean;
}

export interface ScoutingWorkerResult {
  priority: "none" | "passive" | "active" | "aggressive";
  reason: string;
}

export interface PersonnelWorkerContext {
  rikishiPerceptions: RikishiPerception[];
  welfareDiscipline: number;
  styleProfile?: OyakataStyleProfile;
  world: WorldState;
  pendingExhibitions?: PendingExhibition[];
  riskTolerance?: number; // oyakata.traits.riskTolerance (0-100)
}

export interface GlobalWorkerContext {
  heyaId: Id;
  ambition: number;
  riskAppetite: number;
  perception: PerceptionSnapshot;
  pendingExhibitions: PendingExhibition[];
  world: WorldState;
}

// @keep-export GlobalWorkerResult — live via same-file/dispatch call or public API contract
export interface GlobalWorkerResult {
  acceptedExhibitionId?: string;
  rikishiId?: string;
  reasoning: string[];
}

export interface PersonnelWorkerResult {
  protectIds: Id[];
  individualProtects: Id[];
  individualDevelops: Id[];
  individualPushes: Id[];
  withdrawalIds: Id[];
  reasoning: string[];
}

/**
 * Worker: Training Sub-Agent
 */
export function spawnTrainingWorker(ctx: TrainingWorkerContext): TrainingWorkerResult {
  const intensity: TrainingIntensityResult = decideTrainingIntensity({
    perception: ctx.perception,
    archetype: ctx.archetype,
    trainingPhilosophy: ctx.trainingPhilosophy,
    yearsInCharge: ctx.yearsInCharge,
    intensityDrift: ctx.intensityDrift,
    riskAppetite: ctx.riskAppetite,
    welfareDiscipline: ctx.welfareDiscipline,
    mood: ctx.mood,
    complianceCap: ctx.complianceCap,
  });
  const focus: TrainingFocusResult = decideTrainingFocus(
    ctx.perception,
    ctx.styleBias ?? "neutral",
    ctx.tradition,
    ctx.philosophy
  );
  const recovery: RecoveryResult = decideRecovery(ctx.perception, ctx.welfareDiscipline);

  return {
    trainingIntensity: intensity.intensity,
    trainingFocus: focus.focus,
    recovery: recovery.recovery,
    reasoning: [
      `[Training Worker] ${intensity.reason}`,
      `[Focus Worker] ${focus.reason}`,
      `[Recovery Worker] ${recovery.reason}`,
    ],
  };
}

/**
 * Worker: Scouting Sub-Agent
 */
export function spawnScoutingWorker(ctx: ScoutingWorkerContext): ScoutingWorkerResult {
  const decision: ScoutingPriorityResult = decideScoutingPriority(
    {
      runwayBand: ctx.runwayBand,
      rosterSize: ctx.rosterSize,
      rosterStrengthBand: ctx.rosterStrengthBand,
    },
    ctx.ambition,
    ctx.hasSleeperScout
  );
  return {
    priority: decision.priority,
    reason: `[Scouting Worker] ${decision.reason}`,
  };
}

/**
 * Worker: Personnel Sub-Agent
 */
export function spawnPersonnelWorker(ctx: PersonnelWorkerContext): PersonnelWorkerResult {
  const reasoning: string[] = [];
  const protectDecision: ProtectResult = identifyProtects(ctx, ctx.welfareDiscipline);
  if (protectDecision.protectIds.length > 0) {
    reasoning.push(`[Personnel Worker] ${protectDecision.reason}`);
  }

  // Withdrawal decisions for injured rikishi
  const withdrawalIds: Id[] = [];
  for (const rp of ctx.rikishiPerceptions) {
    const rikishi = getRikishi(ctx.world, rp.rikishiId);
    if (!rikishi) continue;

    // Check if rikishi should be withdrawn (kyujo)
    if (rikishi.injured && !rikishi.isKyujo) {
      const severity = rikishi.injuryStatus?.severity;
      const weeksRemaining = rikishi.injuryWeeksRemaining;

      const isSerious = severity === "serious" && weeksRemaining > 2;
      const isModerate = severity === "moderate" && weeksRemaining > 1;
      const riskTolerance = ctx.riskTolerance ?? 50;

      // Serious injuries always withdraw; moderate is probabilistic based on oyakata risk tolerance
      const withdrawRng = RNGRegistry.getSystemRNG(
        ctx.world,
        "npcPersonnel",
        `withdraw::${rikishi.id}::${ctx.world.week}`
      );
      if (isSerious || (isModerate && withdrawRng.next() > riskTolerance / 100)) {
        withdrawalIds.push(rikishi.id);
        reasoning.push(
          `[Withdrawal Worker] Withdrawing ${rikishi.shikona} due to ${severity} injury (${weeksRemaining} weeks remaining)`
        );
      }
    }
  }

  const individualDevelops: Id[] = [];
  const individualPushes: Id[] = [];
  const protectedSet = new Set(protectDecision.protectIds);

  if (ctx.styleProfile && ctx.rikishiPerceptions.length > 0) {
    for (const rp of ctx.rikishiPerceptions) {
      if (protectedSet.has(rp.rikishiId)) continue;
      const rikishi = getRikishi(ctx.world, rp.rikishiId);
      if (!rikishi) continue;

      const matchesStyle =
        ctx.styleProfile.preferredStyle === "any" ||
        rikishi.style === ctx.styleProfile.preferredStyle;
      const rikishiArchetype = rikishi.combatProfile?.archetype;
      const matchesArchetype =
        rikishiArchetype &&
        (ctx.styleProfile.preferredArchetypes as string[]).includes(rikishiArchetype);

      if (matchesArchetype && matchesStyle) {
        if (
          (rp.healthBand === "peak" || rp.healthBand === "good") &&
          (ctx.styleProfile.philosophy === "style_purist" ||
            ctx.styleProfile.philosophy === "size_matters")
        ) {
          individualPushes.push(rp.rikishiId);
        } else if (rp.healthBand === "peak" || rp.healthBand === "good") {
          individualDevelops.push(rp.rikishiId);
        }
      } else if (matchesArchetype || matchesStyle) {
        individualDevelops.push(rp.rikishiId);
      }
    }
    individualPushes.splice(3);
    individualDevelops.splice(5);

    if (individualPushes.length > 0) {
      reasoning.push(`[Personnel Worker] Philosophy push: ${individualPushes.length} wrestlers`);
    }
  }

  return {
    protectIds: protectDecision.protectIds,
    individualProtects: protectDecision.protectIds,
    individualDevelops,
    individualPushes,
    withdrawalIds,
    reasoning,
  };
}

/**
 * Worker: Global Sub-Agent (World Circuit)
 */
export function spawnGlobalWorker(ctx: GlobalWorkerContext): GlobalWorkerResult {
  const reasoning: string[] = [];
  // Only live invitations are actionable — expired ones are dead letters.
  const week = ctx.world.week ?? 0;
  const invitations = ctx.pendingExhibitions.filter(
    (i) => i.heyaId === ctx.heyaId && i.expiresAtWeek >= week
  );

  if (invitations.length === 0) {
    return { reasoning };
  }

  // Pick the best invitation based on prestige AND style alignment (Style Drift)
  const sortedInvitations = invitations.sort((a, b) => {
    let scoreA = a.prestige;
    let scoreB = b.prestige;

    // Style Drift awareness: prefer regions that match our styleBias
    const styleBias = ctx.perception.styleBias;
    if (styleBias && styleBias !== "neutral") {
      if (a.dominantStyle === styleBias) scoreA += 20;
      if (b.dominantStyle === styleBias) scoreB += 20;
    }

    return scoreB - scoreA;
  });

  const invitation = sortedInvitations[0];

  // Evaluate if we have a suitable rikishi
  // Single-pass manual loop replaces .map().filter().sort()[0] — avoids
  // intermediate arrays and O(N log N) sort in a frequent NPC path.
  // Semantics preserved: first-max on power ties (stable sort ≡ strict >).
  let bestRikishi: Rikishi | undefined;
  let maxPower = -Infinity;
  for (let i = 0; i < ctx.perception.rikishiPerceptions.length; i++) {
    const r = getRikishi(ctx.world, ctx.perception.rikishiPerceptions[i].rikishiId);
    if (r && !r.isRetired && !r.injured && !r.isKyujo) {
      const power = r.stats.power || 0;
      if (power > maxPower) {
        maxPower = power;
        bestRikishi = r;
      }
    }
  }

  // NPC accepts if ambition is high enough relative to prestige,
  // or if they have a rikishi who meets the rank requirement.
  if (!bestRikishi) {
    reasoning.push(`[Global Worker] No healthy rikishi available for exhibition.`);
    return { reasoning };
  }

  let rankMet = true;
  if (invitation.requiresRank) {
    const ranks = [
      "jonokuchi",
      "jonidan",
      "sandanme",
      "makushita",
      "juryo",
      "maegashira",
      "komusubi",
      "sekiwake",
      "ozeki",
      "yokozuna",
    ];
    const reqIdx = ranks.indexOf(invitation.requiresRank.toLowerCase());
    const hasIdx = ranks.indexOf((bestRikishi.rank || "maegashira").toLowerCase());
    rankMet = hasIdx >= reqIdx;
  }

  if (rankMet && (ctx.ambition > 0.4 || invitation.prestige > 50)) {
    reasoning.push(
      `[Global Worker] Accepting ${invitation.region} exhibition for ${bestRikishi.shikona} (Style Match: ${invitation.dominantStyle === ctx.perception.styleBias})`
    );
    return {
      acceptedExhibitionId: invitation.id,
      rikishiId: bestRikishi.id,
      reasoning,
    };
  }

  reasoning.push(
    `[Global Worker] Declined exhibitions due to lack of suitable candidates or low priority.`
  );
  return { reasoning };
}

/**
 * Helper: Isolated perception view
 */
export function rpPerception(p: PerceptionSnapshot) {
  // Deep clone or filter to ensure absolute isolation from WorldState
  return destr(
    JSON.stringify({
      rikishiPerceptions: p.rikishiPerceptions,
      welfareRiskBand: p.welfareRiskBand,
      rosterSize: p.rosterSize,
      moraleBand: p.moraleBand,
      rosterStrengthBand: p.rosterStrengthBand,
      runwayBand: p.runwayBand,
    })
  );
}
