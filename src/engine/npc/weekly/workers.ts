import type { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";
import type { PerceptionSnapshot } from "@/engine/npc/perception";
import {
  spawnTrainingWorker,
  spawnPersonnelWorker,
  spawnGlobalWorker,
  rpPerception,
  type TrainingWorkerContext,
  type PersonnelWorkerContext,
  type GlobalWorkerContext,
} from "@/engine/npc/npcAIWorkers";
import type { WeeklyContext } from "@/engine/npc/weekly/context";
import { TrainingPhilosophyService } from "@/engine/legacy/TrainingPhilosophyService";
import { metaLeverDirectives } from "@/engine/npc/metaLeverDirectives";

export interface WorkerProposals {
  trainingProposal: ReturnType<typeof spawnTrainingWorker>;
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
    // L5 meta-lever 5 — the committed posture narrows focus allocation onto
    // the committed family's stat track: push→power, speed→speed,
    // belt→balance, trick→technique.
    metaFocusOverride: (() => {
      const directives = metaLeverDirectives(
        oyakata?.memory?.metaAdaptation?.committedPosture,
        oyakata?.memory?.metaAdaptation?.committedFamily
      );
      const fam = directives.focusFamilyBias?.family;
      if (!fam) return undefined;
      return fam === "push"
        ? ("power" as const)
        : fam === "speed"
          ? ("speed" as const)
          : fam === "belt"
            ? ("balance" as const)
            : ("technique" as const);
    })(),
  };
  const trainingProposal = spawnTrainingWorker(trainingCtx);
  reasoning.push(...trainingProposal.reasoning);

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

  return { trainingProposal, personnelProposal, globalProposal };
}
