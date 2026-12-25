import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { StableCultureCard } from "@/components/training/StableCultureCard";
import type { TrainingPhilosophy } from "@/engine/types/dynasty";

/**
 * W6.5 player-visibility pins — the player must SEE what their practice is
 * building. The house tradition is not hidden NPC machinery; it is the
 * player's own institutional legacy, shaped by their actual decisions.
 */

function phil(overrides: Partial<TrainingPhilosophy> = {}): TrainingPhilosophy {
  return {
    focusBias: "balanced",
    intensityBias: "moderate",
    recruitmentBias: "domestic",
    intensityDrift: 0,
    ...overrides,
  };
}

describe("StableCultureCard", () => {
  it("names the current house tradition", () => {
    render(<StableCultureCard philosophy={phil({ intensityBias: "grueling" })} />);
    expect(screen.getByText(/grueling/i)).toBeTruthy();
  });

  it("shows drift direction when results are pushing the culture", () => {
    render(<StableCultureCard philosophy={phil({ intensityDrift: 0.2 })} />);
    expect(screen.getByText(/harsher/i)).toBeTruthy();
  });

  it("shows mildward drift when results indict harsh practice", () => {
    render(<StableCultureCard philosophy={phil({ intensityDrift: -0.2 })} />);
    expect(screen.getByText(/milder/i)).toBeTruthy();
  });

  it("shows transition state when a regime shift is in progress", () => {
    render(
      <StableCultureCard
        philosophy={phil({ intensityBias: "moderate", targetIntensityBias: "grueling", transitionProgress: 0.5 })}
      />
    );
    expect(screen.getByText(/transition/i)).toBeTruthy();
    expect(screen.getAllByText(/grueling/i).length).toBeGreaterThan(0);
  });

  it("explains that the player's own practice writes the tradition", () => {
    render(<StableCultureCard philosophy={phil()} />);
    expect(screen.getByText(/practice/i)).toBeTruthy();
  });

  it("quiet state — no drift, no transition — reads as stable", () => {
    render(<StableCultureCard philosophy={phil()} />);
    expect(screen.queryByText(/transition/i)).toBeNull();
    expect(screen.getByText(/— stable/i)).toBeTruthy();
  });
});
