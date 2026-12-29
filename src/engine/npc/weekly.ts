import type { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";
import type { NPCWeeklyDecision } from "@/engine/npc/npcTypes";
import type { AIPlan } from "@/engine/npc/types";
import { coordinateDecision } from "@/engine/npc/TacticalCoordinator";
import { buildWeeklyContext } from "@/engine/npc/weekly/context";
import { runWeeklyWorkers } from "@/engine/npc/weekly/workers";
import { runAgentLayer, buildWeeklyImpact } from "@/engine/npc/weekly/agents";
import {
  applyPromotionAwareness,
  applyInjuryRiskReduction,
  applySuccessionAnticipation,
} from "@/engine/npc/weekly/postPasses";

/**
 * Weekly NPC decision orchestrator.
 *
 * Pipeline: `buildWeeklyContext` (persona + perception) → `runWeeklyWorkers`
 * (training/scouting/personnel proposals) → `runAgentLayer` (specialist agents)
 * → persona overrides → `coordinateDecision` → `buildWeeklyImpact`.
 *
 * Returns an `NPCWeeklyDecision` with reasoning trace; the caller applies the
 * decision's `impact` to the world. Does not mutate `world` directly.
 */
export function makeNPCWeeklyDecision(
  world: WorldState,
  heyaId: Id,
  plan?: AIPlan,
  opts?: { deferAgentExecution?: boolean }
): NPCWeeklyDecision {
  const ctx = buildWeeklyContext(world, heyaId);
  const { persona, perception, reasoning } = ctx;

  const proposals = runWeeklyWorkers(world, heyaId, ctx);
  const { trainingProposal, personnelProposal } = proposals;

  const agentDecisions = runAgentLayer(world, heyaId, ctx, proposals, plan);

  // NOTE — the pre-L6 furious hard-override (Lead Review imposing punishing
  // intensity) is removed: mood affects weighting only per the C8 contract.
  // The canon weighting (+0.15 effective training risk posture when
  // furious/obsessed) is applied inside decideTrainingIntensity's deviation
  // term — a lean, never an override.

  const impact = buildWeeklyImpact(world, heyaId, ctx, proposals, agentDecisions, opts);

  const decision: NPCWeeklyDecision = {
    heyaId,
    archetype: persona.archetype,
    trainingIntensity: trainingProposal.trainingIntensity,
    trainingFocus: trainingProposal.trainingFocus,
    recovery: trainingProposal.recovery,
    individualProtects: personnelProposal.individualProtects,
    individualDevelops: personnelProposal.individualDevelops,
    individualPushes: personnelProposal.individualPushes,
    reasoning,
    mood: persona.mood,
    impact,
    agentDecisions,
  };

  applyPromotionAwareness(world, heyaId, decision);
  applySuccessionAnticipation(world, heyaId, decision);
  applyInjuryRiskReduction(world, heyaId, decision);

  // The post-passes above can raise intensity (e.g., Ozeki yokozuna-run push)
  // past the plan's max_intensity cap — re-clamp so plan constraints hold.
  if (plan) {
    coordinateDecision(plan, decision, perception);
  }

  return decision;
}
