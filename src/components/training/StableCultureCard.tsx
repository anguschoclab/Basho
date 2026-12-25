/**
 * StableCultureCard.tsx
 *
 * Player-facing surface for the stable's training tradition (W6.5 parity
 * deliverable). The house culture is the institutional memory of how this
 * stable trains — written by the player's own practice and results through
 * exactly the emergence machinery that shapes NPC stable cultures. What the
 * player sees here is what the house is becoming.
 */

import { Flame, BookOpen, TrendingUp, TrendingDown, ArrowRightLeft } from "lucide-react";
import type { TrainingPhilosophy } from "@/engine/types/dynasty";

interface StableCultureCardProps {
  philosophy: TrainingPhilosophy;
}

const CULTURE_LABELS: Record<TrainingPhilosophy["intensityBias"], string> = {
  grueling: "Grueling",
  moderate: "Moderate",
  scientific: "Scientific",
};

const CULTURE_DESCRIPTIONS: Record<TrainingPhilosophy["intensityBias"], string> = {
  grueling: "Hard keiko is the house norm — this stable has always pushed its athletes.",
  moderate: "A measured house — tradition balances work and preservation.",
  scientific: "Managed load is the house way — this stable trains smart, not hard.",
};

/** Drift magnitude below this reads as institutionally quiet. */
const DRIFT_QUIET_BAND = 0.05;

export function StableCultureCard({ philosophy }: StableCultureCardProps) {
  const drift = philosophy.intensityDrift ?? 0;
  const inTransition =
    philosophy.targetIntensityBias !== undefined && philosophy.transitionProgress !== undefined;
  const transitionYear = inTransition
    ? Math.floor((philosophy.transitionProgress ?? 0) / 0.25) + 1
    : 0;

  return (
    <section className="rounded-lg border border-border bg-card p-5 space-y-3">
      <div className="flex items-center gap-3">
        <Flame className="h-4 w-4 text-primary" />
        <h3 className="pro-header">House Tradition</h3>
      </div>

      <div className="flex items-baseline gap-2">
        <span className="text-lg font-semibold">{CULTURE_LABELS[philosophy.intensityBias]}</span>
        {!inTransition && Math.abs(drift) < DRIFT_QUIET_BAND && (
          <span className="text-xs text-muted-foreground">— stable</span>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        {CULTURE_DESCRIPTIONS[philosophy.intensityBias]}
      </p>

      {inTransition && (
        <div className="flex items-center gap-2 text-sm">
          <ArrowRightLeft className="h-3.5 w-3.5 text-warning" />
          <span>
            Culture in transition — becoming{" "}
            <strong>{CULTURE_LABELS[philosophy.targetIntensityBias ?? "moderate"]}</strong> (year{" "}
            {transitionYear} of 4)
          </span>
        </div>
      )}

      {Math.abs(drift) >= DRIFT_QUIET_BAND && (
        <div className="flex items-center gap-2 text-sm">
          {drift > 0 ? (
            <TrendingUp className="h-3.5 w-3.5 text-destructive" />
          ) : (
            <TrendingDown className="h-3.5 w-3.5 text-success" />
          )}
          <span>
            Recent results are pushing the house toward{" "}
            <strong>{drift > 0 ? "harsher" : "milder"}</strong> methods
          </span>
        </div>
      )}

      <p className="text-xs text-muted-foreground border-t border-border pt-3">
        <BookOpen className="inline h-3 w-3 mr-1" />
        Your practice writes this tradition: how hard the stable actually trains, and whether it
        wins, decides what the house becomes.
      </p>
    </section>
  );
}
