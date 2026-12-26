import type { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";
import type { PerceptionSnapshot } from "@/engine/npc/perception";
import {
  spawnTrainingWorker,
  spawnScoutingWorker,
  spawnPersonnelWorker,
  spawnGlobalWorker,
  rpPerception,
  type TrainingWorkerContext,
  type ScoutingWorkerContext,
  type PersonnelWorkerContext,
  type GlobalWorkerContext,
} from "@/engine/npc/npcAIWorkers";
import type { WeeklyContext } from "@/engine/npc/weekly/context";
import { TrainingPhilosophyService } from "@/engine/legacy/TrainingPhilosophyService";

export interface WorkerProposals {
  trainingProposal: ReturnType<typeof spawnTrainingWorker>;
  scoutingProposal: ReturnType<typeof spawnScoutingWorker>;
  personnelProposal: ReturnType<typeof spawnPersonnelWorker>;
  globalProposal: ReturnType<typeof spawnGlobalWorker>;
}

export function runWeeklyWorkers(
  world: WorldState,
  heyaId: Id,
  ctx: WeeklyContext
): WorkerProposals {
  const { persona, perception, complianceCap, styleProfile, reasoning } = ctx;

  const heya = world.heyas.get(heyaId);
  const oyakata = heya ? world.oyakata.get(heya.oyakataId) : undefined;
  const trainingPhilosophy =
    heya?.trainingPhilosophy ?? TrainingPhilosophyService.getDefault();
  const trainingCtx: TrainingWorkerContext = {
    perception: rpPerception(perception) as PerceptionSnapshot,
    riskAppetite: persona.riskAppetite,
    welfareDiscipline: persona.welfareDiscipline,
    mood: persona.mood,
    complianceCap,
    philosophy: styleProfile?.philosophy,
    styleBias: persona.styleBias,
    tradition: persona.traits.identityRigidity,
    archetype:
      persona.archetype !== "unknown" ? persona.archetype : (oyakata?.archetype ?? "strategist"),
    trainingPhilosophy,
    yearsInCharge: oyakata?.yearsInCharge ?? 0,
    intensityDrift: trainingPhilosophy.intensityDrift ?? 0,
  };
  const trainingProposal = spawnTrainingWorker(trainingCtx);
  reasoning.push(...trainingProposal.reasoning);

  const scoutingCtx: ScoutingWorkerContext = {
    runwayBand: perception.runwayBand,
    rosterSize: perception.rosterSize,
    rosterStrengthBand: perception.rosterStrengthBand,
    ambition: persona.traits.starBias,
    hasSleeperScout: persona.quirks.includes("sleeper_scout"),
  };
  const scoutingProposal = spawnScoutingWorker(scoutingCtx);
  reasoning.push(scoutingProposal.reason);

  const personnelCtx: PersonnelWorkerContext = {
    rikishiPerceptions: perception.rikishiPerceptions,
    welfareDiscipline: persona.welfareDiscipline,
    styleProfile,
    world,
    riskTolerance: persona.traits.riskTolerance ?? 50,
  };
  const personnelProposal = spawnPersonnelWorker(personnelCtx);
  reasoning.push(...personnelProposal.reasoning);

  const globalCtx: GlobalWorkerContext = {
    heyaId,
    ambition: persona.traits.starBias,
    riskAppetite: persona.riskAppetite,
    perception,
    pendingExhibitions: world.competition.pendingExhibitions || [],
    world,
  };
  const globalProposal = spawnGlobalWorker(globalCtx);
  reasoning.push(...globalProposal.reasoning);

  return { trainingProposal, scoutingProposal, personnelProposal, globalProposal };
}
