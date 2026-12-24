/**
 * NewGameWizard.tsx
 *
 * Cinematic onboarding flow for new stable inaugurations.
 * Features a "Rich Aesthetics" Heroic layout with Noto Serif JP overlays.
 * Architecturally cleaned up to use centralized engine utilities.
 */

import { useState, useMemo, useEffect, useRef } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useGame } from "@/state/game/useGame";
import { useGameStore } from "@/state/stores/gameStore";
import { makeDeterministicSeed } from "@/presenters/interactive";
import { generateToshiyoriName } from "@/presenters/reads";
import { SeededRNG } from "@/presenters/interactive";
import type { Heya } from "@/engine/types/heya";
import { ExhibitionBout } from "@/components/onboarding/ExhibitionBout";
import { WizardHeader } from "@/components/wizard/WizardHeader";
import { WizardFooter } from "@/components/wizard/WizardFooter";
import { IdentityStep } from "@/components/wizard/IdentityStep";
import { FactionStep } from "@/components/wizard/FactionStep";
import { StableStep } from "@/components/wizard/StableStep";
import { LoadingState } from "@/components/wizard/LoadingState";
import { OYAKATA_BACKSTORIES, ICHIMON_FACTIONS } from "@/constants/ui/wizard";
import type { IchimonName } from "@/engine/types/economy";
import { EntityCollection } from "@/presenters/utils";

export default function NewGameWizard() {
  const navigate = useNavigate();
  const { heyaId: preselectedHeyaId } = useSearch({ from: "/new-game" });
  const { createWorld, state, quickSave } = useGame();

  const workerWorld = useGameStore((s) => s.workerWorld);

  useEffect(() => {
    // Skip auto-create while a world is in transit (workerWorld is set
    // synchronously on WORLD_UPDATED, before the reducer commit).
    if (!state.world && !workerWorld) {
      createWorld(makeDeterministicSeed("world"));
    }
  }, [state.world, workerWorld, createWorld]);

  const [step, setStep] = useState(1);
  const [oyakataName, setOyakataName] = useState("");
  const [background, setBackground] = useState(OYAKATA_BACKSTORIES[0].id);
  const [ichimon, setIchimon] = useState<IchimonName>(ICHIMON_FACTIONS[0].id);
  const [selectedHeyaId, setSelectedHeyaId] = useState<string | null>(preselectedHeyaId ?? null);
  const [careerMode, setCareerMode] = useState<"career" | "sandbox" | "ironman">("career");

  const world = state.world;
  const stables = useMemo<Heya[]>(() => (!world ? [] : EntityCollection.getHeyas(world)), [world]);

  // When a heya is pre-selected, the wizard has 3 steps (skip StableStep)
  const totalSteps = preselectedHeyaId ? 3 : 4;

  const handleRandomName = () => {
    const rng = new SeededRNG(String(Date.now()));
    setOyakataName(generateToshiyoriName(rng));
  };

  const handleNext = () => setStep((s) => s + 1);
  const handlePrev = () => setStep((s) => Math.max(1, s - 1));

  // Autosave once the world is fully initialized with player heya
  const quickSaveRef = useRef(quickSave);
  useEffect(() => {
    quickSaveRef.current = quickSave;
  });
  useEffect(() => {
    if (state.world?.playerHeyaId && quickSaveRef.current) {
      quickSaveRef.current();
    }
  }, [state.world?.playerHeyaId]);

  const handleFinish = () => {
    if (!world || !selectedHeyaId) return;
    const config = {
      name: oyakataName.trim(),
      backstoryId: background,
      ichimon,
      careerMode,
    };
    createWorld(world.seed, selectedHeyaId, config);
    setStep(4);
  };

  // When pre-selected, step 2 skips directly to finish (step 4) instead of going to step 3
  const handleFactionNext = () => {
    if (preselectedHeyaId) {
      handleFinish();
    } else {
      handleNext();
    }
  };

  const handleExhibitionComplete = () => {
    void navigate({ to: "/" });
  };

  if (!world) {
    return <LoadingState />;
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center hero-gradient">
      <title>New Career Setup | Basho</title>

      <WizardHeader currentStep={step} totalSteps={totalSteps} />

      <main className="max-w-4xl w-full px-6 -mt-8 relative z-20 pb-32">
        {step === 1 && (
          <IdentityStep
            oyakataName={oyakataName}
            background={background}
            careerMode={careerMode}
            onNameChange={setOyakataName}
            onBackgroundChange={setBackground}
            onCareerModeChange={setCareerMode}
            onRandomName={handleRandomName}
            onNext={handleNext}
          />
        )}

        {step === 2 && (
          <FactionStep
            ichimon={ichimon}
            onIchimonChange={setIchimon}
            onNext={handleFactionNext}
            onPrev={handlePrev}
          />
        )}

        {step === 3 && !preselectedHeyaId && (
          <StableStep
            stables={stables}
            world={state.world}
            selectedHeyaId={selectedHeyaId}
            onHeyaSelect={setSelectedHeyaId}
            onPrev={handlePrev}
            onFinish={handleFinish}
          />
        )}
        {/* ── STEP 4: EXHIBITION BOUT ── */}
        {step === 4 && (
          <div className="animate-in fade-in slide-in-from-right-10 duration-700">
            <div className="glass rounded-lg shadow-2xl border-2 border-primary/10 overflow-hidden">
              <ExhibitionBout onComplete={handleExhibitionComplete} />
            </div>
          </div>
        )}
      </main>

      <WizardFooter
        oyakataName={oyakataName}
        background={background}
        ichimon={ichimon}
        world={world}
      />
    </div>
  );
}
