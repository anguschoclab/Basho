/**
 * TrainingPhilosophyService.ts
 * ============================
 * Manages the inheritance and evolution of a stable's training identity.
 * (Phase 5: The Legacy Engine)
 */

import type { TrainingPhilosophy } from "@/engine/types/dynasty";
import type { Oyakata, OyakataArchetype } from "@/engine/types/oyakata";
import type { TrainingIntensity } from "@/engine/types/training";
import {
  FEEDBACK_DRIFT_RATE,
  YUSHO_CONFIRMATION_WRITE,
  SANCTION_RECKONING_WRITE,
  REGIME_SHIFT_THRESHOLD,
  TRANSITION_YEARLY_ADVANCE,
  DRIFT_YEARLY_DECAY,
  GENESIS_CULTURE_DEVIATION_CHANCE,
} from "@/constants/engine/trainingCulture";

/** Dimension shift — how a new Oyakata's archetype nudges the inherited philosophy. */
const ARCHETYPE_SHIFTS: Record<OyakataArchetype, Partial<TrainingPhilosophy>> = {
  traditionalist: { intensityBias: "grueling", focusBias: "power" },
  scientist: { intensityBias: "scientific", focusBias: "technique" },
  gambler: { recruitmentBias: "international" },
  nurturer: { intensityBias: "moderate", focusBias: "balanced" },
  tyrant: { intensityBias: "grueling", focusBias: "power" },
  strategist: { focusBias: "technique", intensityBias: "scientific" },
  strict: { intensityBias: "grueling" },
  indulgent: { intensityBias: "moderate" },
};

export const TrainingPhilosophyService = {
  getDefault(): TrainingPhilosophy {
    return {
      focusBias: "balanced",
      intensityBias: "moderate",
      recruitmentBias: "domestic",
    };
  },

  /**
   * Evolves the philosophy when a new Oyakata takes charge.
   * Phase 5 Depth: Instead of snapping, we set target biases.
   *
   * C1b.5 consumer — cultural-momentum drift resistance (L5 exact ladder):
   * the predecessor's cultural momentum decays linearly across the legacy
   * window; the resistance factor r = culturalMomentum × bashoRemaining/3
   * determines how much of the succession snap the inherited culture
   * resists:
   *   r ≥ 2/3 → the culture holds entirely — no target snap at all;
   *   r ≥ 1/3 → the deep habits hold (intensity/recruitment stay at the
   *     current culture) and only the focus target snaps;
   *   r < 1/3 → full snap, as before.
   * A fresh champion reign (0.8 × 3/3 = 0.8) resists completely; a plain
   * reign (0.4 × 3/3 = 0.4) resists the deep habits only. Measurable and
   * monotone in momentum.
   */
  evolveForSuccessor(
    current: TrainingPhilosophy,
    incomingOyakata: Oyakata,
    legacy?: { culturalMomentum?: number; bashoRemaining: number }
  ): TrainingPhilosophy {
    const shifts = ARCHETYPE_SHIFTS[incomingOyakata.archetype] ?? {};
    const resistance = ((legacy?.culturalMomentum ?? 0) * ((legacy?.bashoRemaining ?? 0) / 3));
    if (resistance >= 2 / 3) {
      // The culture holds entirely — transition never begins.
      return { ...current, transitionProgress: 0 };
    }
    const deepHabitsHold = resistance >= 1 / 3;
    return {
      ...current,
      targetFocusBias: shifts.focusBias || current.focusBias,
      targetIntensityBias: deepHabitsHold
        ? current.intensityBias
        : shifts.intensityBias || current.intensityBias,
      transitionProgress: 0,
    };
  },

  /**
   * Phase 5 Depth: Ticks the drift at the yearly boundary.
   * Moves 25% of the way toward the targets each year (Full transition in 4 years).
   */
  /**
   * Phase 5 Depth: Ticks the drift at the yearly boundary.
   * Moves 25% of the way toward the targets each year (Full transition in 4 years).
   * Also normalizes and decays numeric style biases (Phase 5).
   */
  /**
   * W6.5 genesis initialization — the founding culture of a new stable.
   * Derives from the founder-oyakata's archetype (the same shift semantics
   * succession uses — a stable is born reflecting its first master), with a
   * seeded one-step deviation chance so the league is texture, not a pure
   * archetype lookup table.
   */
  foundingPhilosophyForArchetype(
    archetype: OyakataArchetype,
    rng: { bool: (p: number) => boolean }
  ): TrainingPhilosophy {
    const shifts = ARCHETYPE_SHIFTS[archetype] ?? {};
    const base: TrainingPhilosophy = {
      focusBias: shifts.focusBias ?? "balanced",
      intensityBias: shifts.intensityBias ?? "moderate",
      recruitmentBias: shifts.recruitmentBias ?? "domestic",
      intensityDrift: 0,
    };
    if (!rng.bool(GENESIS_CULTURE_DEVIATION_CHANCE)) return base;
    // One-step deviation on the intensity ladder, direction seeded.
    const LADDER: TrainingPhilosophy["intensityBias"][] = ["scientific", "moderate", "grueling"];
    const idx = LADDER.indexOf(base.intensityBias);
    const step = rng.bool(0.5) ? 1 : -1;
    const target = Math.min(LADDER.length - 1, Math.max(0, idx + step));
    return { ...base, intensityBias: LADDER[target] };
  },

  /**
   * W6.5 emergence writer — accumulate one basho's results into the stable's
   * intensity-culture drift. Pure function; the basho-end wiring calls it for
   * EVERY heya (player and NPC alike — the parity invariant).
   *
   * Attribution model: outcome sign × practice direction. Winning validates
   * the methods actually used; losing indicts them. Balanced practice gives
   * no directional signal. Division yusho is a large direction-aware
   * confirmation; sanction entry is a forced reckoning toward milder that
   * overwhelms any results-based write. Drift crossing ±REGIME_SHIFT_THRESHOLD
   * initiates a one-step regime transition (grueling↔moderate↔scientific)
   * through the existing succession machinery and is consumed; drift at an
   * extreme of the ladder dissipates without a phantom target.
   */
  accumulateBashoFeedback(
    philosophy: TrainingPhilosophy,
    feedback: {
      practiceIntensity: TrainingIntensity;
      wins: number;
      losses: number;
      wonDivisionYusho: boolean;
      enteredSanction: boolean;
    }
  ): TrainingPhilosophy {
    const practiceDirection =
      feedback.practiceIntensity === "intensive" || feedback.practiceIntensity === "punishing"
        ? 1
        : feedback.practiceIntensity === "conservative"
          ? -1
          : 0;
    const outcomeSign =
      feedback.wins > feedback.losses ? 1 : feedback.losses > feedback.wins ? -1 : 0;

    let drift = philosophy.intensityDrift ?? 0;
    drift += outcomeSign * practiceDirection * FEEDBACK_DRIFT_RATE;
    if (feedback.wonDivisionYusho) {
      drift += practiceDirection * YUSHO_CONFIRMATION_WRITE;
    }
    if (feedback.enteredSanction) {
      drift += SANCTION_RECKONING_WRITE;
    }

    const next: TrainingPhilosophy = { ...philosophy, intensityDrift: drift };

    // Regime shift: threshold crossing initiates a one-step transition.
    const transitionInProgress =
      next.transitionProgress !== undefined && next.transitionProgress < 1;
    if (Math.abs(drift) >= REGIME_SHIFT_THRESHOLD && !transitionInProgress) {
      const LADDER: TrainingPhilosophy["intensityBias"][] = ["scientific", "moderate", "grueling"];
      const idx = LADDER.indexOf(philosophy.intensityBias);
      const step = drift > 0 ? 1 : -1;
      const targetIdx = idx + step;
      if (targetIdx >= 0 && targetIdx < LADDER.length) {
        next.targetIntensityBias = LADDER[targetIdx];
        next.transitionProgress = 0;
      }
      // Consumed either way — at the ladder extreme the pressure dissipates.
      next.intensityDrift = 0;
    }

    return next;
  },

  tickPhilosophyDrift(philosophy: TrainingPhilosophy): TrainingPhilosophy {
    const nextPhil = { ...philosophy };

    // 1. Structural Bias Transition
    if (philosophy.transitionProgress !== undefined && philosophy.transitionProgress < 1) {
      const nextProgress = Math.min(1.0, philosophy.transitionProgress + TRANSITION_YEARLY_ADVANCE);
      nextPhil.transitionProgress = nextProgress;

      if (nextProgress >= 1.0) {
        nextPhil.focusBias = philosophy.targetFocusBias || philosophy.focusBias;
        nextPhil.intensityBias = philosophy.targetIntensityBias || philosophy.intensityBias;
        delete nextPhil.targetFocusBias;
        delete nextPhil.targetIntensityBias;
        // State-machine cleanliness: a completed transition leaves no residue,
        // so future regime shifts can initiate (the in-progress guard keys on
        // this field's presence).
        delete nextPhil.transitionProgress;
      }
    }

    // 2. Numeric Style Bias Decay (Cultural Friction)
    // Biases decay by 15% each year if not reinforced.
    nextPhil.powerBias = (nextPhil.powerBias || 0) * DRIFT_YEARLY_DECAY;
    nextPhil.speedBias = (nextPhil.speedBias || 0) * DRIFT_YEARLY_DECAY;
    nextPhil.techniqueBias = (nextPhil.techniqueBias || 0) * DRIFT_YEARLY_DECAY;
    // Intensity-culture drift decays the same way — unreinforced eras fade.
    nextPhil.intensityDrift = (nextPhil.intensityDrift || 0) * DRIFT_YEARLY_DECAY;

    // Hard cap at +/- 0.3 (30% impact)
    const CAP = 0.3;
    nextPhil.powerBias = Math.max(-CAP, Math.min(CAP, nextPhil.powerBias));
    nextPhil.speedBias = Math.max(-CAP, Math.min(CAP, nextPhil.speedBias));
    nextPhil.techniqueBias = Math.max(-CAP, Math.min(CAP, nextPhil.techniqueBias));

    return nextPhil;
  },

  /**
   * Applies a single-dimension nudge based on overall stable performance.
   * Called yearly if no succession happened.
   * E.g., losing streaks increase 'grueling' intensity as the Oyakata panics.
   */
  applyPerformanceNudge(
    current: TrainingPhilosophy,
    consecutiveLosses: number
  ): TrainingPhilosophy {
    if (consecutiveLosses >= 3) {
      return { ...current, intensityBias: "grueling" };
    }
    return current;
  },

  /**
   * Human-readable label for the philosophy dimensions.
   */
  describe(philosophy: TrainingPhilosophy): string {
    const focus = {
      power: "Power-first",
      technique: "Technique-first",
      speed: "Speed-first",
      balanced: "Balanced",
    }[philosophy.focusBias];
    const intensity = { grueling: "grueling", moderate: "measured", scientific: "scientific" }[
      philosophy.intensityBias
    ];
    const recruit = {
      domestic: "domestic talent",
      international: "international stars",
      prodigy_seeker: "generational talents",
    }[philosophy.recruitmentBias];
    return `${focus}, ${intensity} training focused on ${recruit}.`;
  },
};
