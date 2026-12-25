import { describe, it, expect } from "vitest";
import { TrainingPhilosophyService } from "@/engine/legacy/TrainingPhilosophyService";
import type { TrainingPhilosophy } from "@/engine/types/dynasty";
import {
  FEEDBACK_DRIFT_RATE,
  YUSHO_CONFIRMATION_WRITE,
  SANCTION_RECKONING_WRITE,
  REGIME_SHIFT_THRESHOLD,
} from "@/constants/engine/trainingCulture";

/**
 * W6.5 emergence writer pins — training culture drifts from the stable's
 * success/failure history. Attribution: outcome sign × practice direction —
 * winning validates the methods actually used, losing indicts them.
 */

function phil(intensityBias: TrainingPhilosophy["intensityBias"], drift = 0): TrainingPhilosophy {
  return {
    focusBias: "balanced",
    intensityBias,
    recruitmentBias: "domestic",
    intensityDrift: drift,
  };
}

const baseFeedback = {
  practiceIntensity: "intensive" as const,
  wins: 20,
  losses: 10,
  wonDivisionYusho: false,
  enteredSanction: false,
};

describe("training-culture emergence — continuous drift attribution", () => {
  it("winning while training harsh validates harshness — positive drift write", () => {
    const out = TrainingPhilosophyService.accumulateBashoFeedback(phil("moderate"), baseFeedback);
    expect(out.intensityDrift).toBeCloseTo(FEEDBACK_DRIFT_RATE, 5);
  });

  it("losing while training harsh indicts harshness — negative drift write", () => {
    const out = TrainingPhilosophyService.accumulateBashoFeedback(phil("moderate"), {
      ...baseFeedback,
      wins: 8,
      losses: 22,
    });
    expect(out.intensityDrift).toBeCloseTo(-FEEDBACK_DRIFT_RATE, 5);
  });

  it("winning while training mild validates mildness — negative drift write", () => {
    const out = TrainingPhilosophyService.accumulateBashoFeedback(phil("moderate"), {
      ...baseFeedback,
      practiceIntensity: "conservative",
    });
    expect(out.intensityDrift).toBeCloseTo(-FEEDBACK_DRIFT_RATE, 5);
  });

  it("balanced practice gives no directional signal — no drift write", () => {
    const out = TrainingPhilosophyService.accumulateBashoFeedback(phil("moderate"), {
      ...baseFeedback,
      practiceIntensity: "balanced",
    });
    expect(out.intensityDrift ?? 0).toBe(0);
  });

  it("drift accumulates across basho rather than replacing", () => {
    const out = TrainingPhilosophyService.accumulateBashoFeedback(
      phil("moderate", FEEDBACK_DRIFT_RATE),
      baseFeedback
    );
    expect(out.intensityDrift).toBeCloseTo(FEEDBACK_DRIFT_RATE * 2, 5);
  });
});

describe("training-culture emergence — discrete events", () => {
  it("division yusho strongly confirms the direction actually practiced", () => {
    const out = TrainingPhilosophyService.accumulateBashoFeedback(phil("moderate"), {
      ...baseFeedback,
      wonDivisionYusho: true,
    });
    expect(out.intensityDrift).toBeCloseTo(FEEDBACK_DRIFT_RATE + YUSHO_CONFIRMATION_WRITE, 5);
  });

  it("yusho won on mild practice confirms the mild direction", () => {
    const out = TrainingPhilosophyService.accumulateBashoFeedback(phil("grueling"), {
      ...baseFeedback,
      practiceIntensity: "conservative",
      wonDivisionYusho: true,
    });
    expect(out.intensityDrift).toBeCloseTo(-(FEEDBACK_DRIFT_RATE + YUSHO_CONFIRMATION_WRITE), 5);
  });

  it("sanction entry forces a reckoning toward milder regardless of results", () => {
    const out = TrainingPhilosophyService.accumulateBashoFeedback(phil("grueling"), {
      ...baseFeedback,
      enteredSanction: true,
    });
    // The reckoning write (−0.5) overwhelms the positive outcome write and
    // crosses the regime threshold on its own — a sanctioned grueling house
    // is forced into a regime shift toward milder, drift consumed. That IS
    // the design: scandal forces institutional change, not just drift.
    expect(out.targetIntensityBias).toBe("moderate");
    expect(out.transitionProgress).toBe(0);
    expect(out.intensityDrift).toBe(0);
  });

  it("sanction reckoning in a moderate house pushes all the way toward scientific", () => {
    const out = TrainingPhilosophyService.accumulateBashoFeedback(phil("moderate"), {
      ...baseFeedback,
      practiceIntensity: "balanced", // no outcome write — pure reckoning
      enteredSanction: true,
    });
    expect(out.targetIntensityBias).toBe("scientific");
    expect(out.intensityDrift).toBe(0);
  });
});

describe("training-culture emergence — regime shifts", () => {
  it("drift at the threshold initiates a one-step transition toward grueling and consumes the drift", () => {
    const out = TrainingPhilosophyService.accumulateBashoFeedback(
      phil("moderate", REGIME_SHIFT_THRESHOLD - FEEDBACK_DRIFT_RATE),
      baseFeedback
    );
    expect(out.targetIntensityBias).toBe("grueling");
    expect(out.transitionProgress).toBe(0);
    expect(out.intensityDrift).toBe(0);
    expect(out.intensityBias).toBe("moderate"); // transition in progress, not instant
  });

  it("negative drift at threshold steps toward scientific", () => {
    const out = TrainingPhilosophyService.accumulateBashoFeedback(
      phil("moderate", -(REGIME_SHIFT_THRESHOLD - FEEDBACK_DRIFT_RATE)),
      { ...baseFeedback, wins: 8, losses: 22 }
    );
    expect(out.targetIntensityBias).toBe("scientific");
    expect(out.intensityDrift).toBe(0);
  });

  it("already at the harsh extreme — positive drift dissipates without a phantom target", () => {
    const out = TrainingPhilosophyService.accumulateBashoFeedback(
      phil("grueling", REGIME_SHIFT_THRESHOLD - FEEDBACK_DRIFT_RATE),
      baseFeedback
    );
    expect(out.targetIntensityBias).toBeUndefined();
    expect(out.intensityBias).toBe("grueling");
    expect(out.intensityDrift).toBe(0);
  });

  it("below threshold — no transition, drift persists", () => {
    const out = TrainingPhilosophyService.accumulateBashoFeedback(
      phil("moderate", FEEDBACK_DRIFT_RATE),
      baseFeedback
    );
    expect(out.targetIntensityBias).toBeUndefined();
    expect(out.intensityDrift).toBeCloseTo(FEEDBACK_DRIFT_RATE * 2, 5);
  });
});

describe("training-culture emergence — shift lifecycle", () => {
  it("a completed transition does not block future regime shifts — state machine cleans up", () => {
    // Simulate: transition completed (progress hit 1.0 through yearly ticks,
    // targets consumed). Drift pressure must be able to initiate the NEXT shift.
    const settled: TrainingPhilosophy = {
      focusBias: "balanced",
      intensityBias: "moderate",
      recruitmentBias: "domestic",
      intensityDrift: 0.38,
      // residue of a completed transition as currently written by the yearly tick
      transitionProgress: 1.0,
    };
    const out = TrainingPhilosophyService.accumulateBashoFeedback(settled, {
      practiceIntensity: "punishing",
      wins: 20,
      losses: 8,
      wonDivisionYusho: false,
      enteredSanction: false,
    });
    expect(out.targetIntensityBias).toBe("grueling");
    expect(out.transitionProgress).toBe(0);
  });

  it("yearly tick deletes transitionProgress when the transition completes", () => {
    const mid: TrainingPhilosophy = {
      focusBias: "balanced",
      intensityBias: "moderate",
      recruitmentBias: "domestic",
      targetIntensityBias: "grueling",
      transitionProgress: 0.75,
    };
    const out = TrainingPhilosophyService.tickPhilosophyDrift(mid);
    expect(out.intensityBias).toBe("grueling");
    expect(out.transitionProgress).toBeUndefined();
    expect(out.targetIntensityBias).toBeUndefined();
  });
});
