/**
 */
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PreBashoAssessmentPanel } from "@/components/dashboard/PreBashoAssessment";

vi.mock("@/state/game/useGame", () => ({
  useGame: vi.fn(),
}));

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

vi.mock("@/components/shared/ClickableName", () => ({
  RikishiName: ({ name }: { name: string }) => <span>{name}</span>,
}));

import { useGame } from "@/state/game/useGame";
import { mockGameContext } from "@tests/helpers/utils/mockGameContext";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

function mockState(worldOverrides: Partial<WorldState>) {
  vi.mocked(useGame).mockReturnValue(
    mockGameContext({ state: { world: { ...makeMockWorld(), ...worldOverrides } } })
  );
}

function renderWithProvider(ui: React.ReactElement) {
  return render(<TooltipProvider>{ui}</TooltipProvider>);
}

describe("PreBashoAssessment", () => {
  it("renders withdrawal button when withdrawalsThisAssessment > 0", () => {
    mockState({
      cyclePhase: "pre_basho",
      runtime: {
        preBashoAssessment: {
          assessedAtWeek: 4,
          withdrawalsThisAssessment: 2,
          overallHealthScore: 60,
          rikishiAssessments: new Map(),
        },
        interimDaysRemaining: 5,
      },
      rikishi: new Map(),
    });
    renderWithProvider(<PreBashoAssessmentPanel />);
    expect(screen.getByText("View Roster for Withdrawals")).toBeTruthy();
  });

  it("hides withdrawal button when withdrawalsThisAssessment === 0", () => {
    mockState({
      cyclePhase: "pre_basho",
      runtime: {
        preBashoAssessment: {
          assessedAtWeek: 4,
          withdrawalsThisAssessment: 0,
          overallHealthScore: 90,
          rikishiAssessments: new Map(),
        },
        interimDaysRemaining: 5,
      },
      rikishi: new Map(),
    });
    renderWithProvider(<PreBashoAssessmentPanel />);
    expect(screen.queryByText("View Roster for Withdrawals")).toBeNull();
  });

  it("returns null when no assessment exists", () => {
    mockState({
      cyclePhase: "pre_basho",
      runtime: { preBashoAssessment: undefined },
      rikishi: new Map(),
    });
    const { container } = renderWithProvider(<PreBashoAssessmentPanel />);
    expect(container.firstChild).toBeNull();
  });

  it("returns null when not in pre_basho phase", () => {
    mockState({
      cyclePhase: "active_basho",
      runtime: {
        preBashoAssessment: {
          assessedAtWeek: 4,
          withdrawalsThisAssessment: 1,
          overallHealthScore: 50,
          rikishiAssessments: new Map(),
        },
      },
      rikishi: new Map(),
    });
    const { container } = renderWithProvider(<PreBashoAssessmentPanel />);
    expect(container.firstChild).toBeNull();
  });

  it("renders health score badge when assessment has rikishi assessments", () => {
    const assessments = new Map();
    assessments.set("r1", {
      rikishiId: "r1",
      injuryRisk: "low",
      withdrawalRecommended: false,
      recommendedFocus: "normal",
      healthScore: 80,
    });
    mockState({
      cyclePhase: "pre_basho",
      runtime: {
        preBashoAssessment: {
          assessedAtWeek: 4,
          withdrawalsThisAssessment: 0,
          overallHealthScore: 75,
          rikishiAssessments: assessments,
        },
        interimDaysRemaining: 3,
      },
      rikishi: new Map([["r1", mockRikishi("r1", { shikona: "TestRikishi" })]]),
    });
    renderWithProvider(<PreBashoAssessmentPanel />);
    expect(screen.getByText("75%")).toBeTruthy();
  });

  it("renders days remaining in header content", () => {
    mockState({
      cyclePhase: "pre_basho",
      runtime: {
        preBashoAssessment: {
          assessedAtWeek: 4,
          withdrawalsThisAssessment: 0,
          overallHealthScore: 80,
          rikishiAssessments: new Map(),
        },
        interimDaysRemaining: 7,
      },
      rikishi: new Map(),
    });
    renderWithProvider(<PreBashoAssessmentPanel />);
    expect(screen.getByText(/7 days left/)).toBeTruthy();
  });
});
