/**
 * TrainingPage.tsx
 *
 * Dedicated stable training management.
 * Features a "Rich Aesthetics" Dossier style with pro-management dashboards.
 * FM-style layout for beya-wide training controls and individual development plans.
 * State/handlers live in useTrainingState; derived data in useTrainingDerived.
 */

import { useGame } from "@/state/game/useGame";
import { AppLayout } from "@/components/layout/AppLayout";
import { LoadingPanel } from "@/components/ui/LoadingPanel";
import { STABLE_TABS } from "@/constants/ui/navigation";
import type {  } from "@/engine/types/training";
import { TrainingHeader } from "@/components/training/TrainingHeader";
import { StableCultureCard } from "@/components/training/StableCultureCard";
import { BeyaWideRegime } from "@/components/training/BeyaWideRegime";
import { TrainingAnalytics } from "@/components/training/TrainingAnalytics";
import { IndividualFocusSlots } from "@/components/training/IndividualFocusSlots";
import { WeeklyDrillPlanner } from "@/components/training/WeeklyDrillPlanner";
import { ReferenceLegend } from "@/components/training/ReferenceLegend";
import { SparringPanel } from "@/components/training/SparringPanel";
import { DegeikoPanel } from "@/components/training/DegeikoPanel";
import { WeightJourneysSection } from "@/components/training/WeightJourneysSection";
import {
  CoachAdvisoryPanel,
  ProjectedGainsPanel,
} from "@/components/training/TrainingAdvisorySections";
import { getPlayerHeya } from "@/presenters/reads";
import { getAllHeyas } from "@/presenters/reads";
import { useTrainingState } from "@/hooks/useTrainingState";
import { useTrainingDerived } from "@/hooks/useTrainingDerived";

export default function TrainingPage() {
  const { state, addSparringPair, removeSparringPair } = useGame();
  const { world, playerHeyaId } = state;
  const heya = world ? (getPlayerHeya(world) ?? null) : null;

  const { rikishiList, encouragementCount, trainingEffectivenessData, focusBiasData } =
    useTrainingDerived(world, heya);

  const {
    trainingState,
    handleIntensityChange,
    handleFocusChange,
    handleRecoveryChange,
    handleIndividualFocusChange,
    handlePlanUpdate,
    handleBulkUpdate,
    handleMultiBulkUpdate,
  } = useTrainingState(world, playerHeyaId);

  if (!world || !playerHeyaId || !heya) {
    return (
      <AppLayout pageTitle="Training Management" subNavTabs={STABLE_TABS} activeSubTab="training">
        <LoadingPanel title="Loading Training" description="Fetching training state..." />
      </AppLayout>
    );
  }

  const currentIntensity = trainingState.activeProfile.intensity;

  return (
    <AppLayout pageTitle="Training Management" subNavTabs={STABLE_TABS} activeSubTab="training">
      <title>Training Ground — {heya.name} | Basho</title>

      <div className="max-w-6xl mx-auto space-y-10 pb-20 animate-in fade-in duration-700">
        <TrainingHeader heya={heya} rikishiList={rikishiList} currentIntensity={currentIntensity} />

        {heya.trainingPhilosophy && <StableCultureCard philosophy={heya.trainingPhilosophy} />}

        {encouragementCount > 0 && (
          <p className="text-xs text-muted-foreground">
            {encouragementCount} encouragement interactions recorded this basho
          </p>
        )}

        <BeyaWideRegime
          trainingState={trainingState}
          onIntensityChange={handleIntensityChange}
          onFocusChange={handleFocusChange}
          onRecoveryChange={handleRecoveryChange}
        />

        <TrainingAnalytics
          trainingEffectivenessData={trainingEffectivenessData}
          focusBiasData={focusBiasData}
        />

        {/* W10/V21 — advisor recommendations surface (coach advisory notes) */}
        <CoachAdvisoryPanel world={world} playerHeyaId={playerHeyaId} />

        {/* P2 Phase O: Weekly Drill Scheduler */}
        <WeeklyDrillPlanner
          rikishiList={rikishiList}
          weeklyPlan={trainingState.weeklyPlan || {}}
          onPlanUpdate={handlePlanUpdate}
          onBulkUpdate={handleBulkUpdate}
          onMultiBulkUpdate={handleMultiBulkUpdate}
          currentYear={world.year}
        />

        <SparringPanel
          heyaRikishi={rikishiList}
          currentYear={world.year}
          pairs={Object.values(world.training?.sparringPairs?.get(playerHeyaId)?.pairs ?? {})}
          onAddPair={(aId, bId) => addSparringPair(playerHeyaId, aId, bId)}
          onRemovePair={(aId, bId) => removeSparringPair(playerHeyaId, aId, bId)}
        />

        {/* W I — degeiko request to a host stable */}
        <DegeikoPanel
          heyas={getAllHeyas(world)}
          trainingState={world.training?.heyaStates}
          playerHeyaId={playerHeyaId}
          heyaRikishi={rikishiList}
        />

        <WeightJourneysSection rikishiList={rikishiList} currentYear={world.year} />

        <IndividualFocusSlots
          rikishiList={rikishiList}
          trainingState={trainingState}
          currentYear={world.year}
          onIndividualFocusChange={handleIndividualFocusChange}
        />

        {/* P3 — predicted weekly gains preview via production calculateGains */}
        <ProjectedGainsPanel
          world={world}
          rikishiList={rikishiList}
          trainingState={trainingState}
        />

        <ReferenceLegend />
      </div>
    </AppLayout>
  );
}
