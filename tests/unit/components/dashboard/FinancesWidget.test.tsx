import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { FinancesWidget } from "@/components/dashboard/FinancesWidget";
import { TooltipProvider } from "@/components/ui/tooltip";
import * as GameContext from "@/state/game/useGame";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children, to, ...props }: { children?: React.ReactNode; to?: string } & Record<string, unknown>) =>
    React.createElement("a", { href: to, ...props }, children),
}));

vi.mock("@/state/game/useGame");

vi.mock("@/hooks/usePlayerHeya", () => ({
  usePlayerHeya: vi.fn(),
}));

import { usePlayerHeya } from "@/hooks/usePlayerHeya";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import { makeMockWorld as baseMakeMockWorld, makeMockHeya } from "@tests/unit/engine/utils";

function makeWorld(): WorldState {
  return baseMakeMockWorld({ year: 2026, week: 5 });
}

function mockUseGame(world: WorldState | null) {
  // React hook seam: the widget only consumes state.world from GameContext.
  vi.mocked(GameContext.useGame).mockReturnValue(
    malformedInput<ReturnType<typeof GameContext.useGame>>(
      { state: { world } },
      "widget test mocks only the state.world channel of GameContext"
    )
  );
}

function mockPlayerHeya(heya: Heya | null) {
  // React hook seam: the widget only consumes the heya channel.
  vi.mocked(usePlayerHeya).mockReturnValue(
    malformedInput<ReturnType<typeof usePlayerHeya>>(
      { heya },
      "widget test mocks only the heya channel of usePlayerHeya"
    )
  );
}

describe("FinancesWidget", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  function renderWidget() {
    return render(
      <TooltipProvider>
        <FinancesWidget />
      </TooltipProvider>
    );
  }

  it("renders null when no heya", () => {
    mockUseGame(makeWorld());
    mockPlayerHeya(null);
    const { container } = renderWidget();
    expect(container.firstChild).toBeNull();
  });

  it("renders status and balance when heya exists", () => {
    mockUseGame(makeWorld());
    mockPlayerHeya(makeMockHeya("h1", { name: "TestHeya", funds: 500000, runwayBand: "comfortable" }));

    renderWidget();
    expect(screen.getByText("Comfortable")).toBeTruthy();
    expect(screen.getByText("¥500,000")).toBeTruthy();
  });

  it("shows risk indicator when financial risk present", () => {
    mockUseGame(makeWorld());
    mockPlayerHeya(makeMockHeya("h1", { name: "TestHeya", funds: 1000, runwayBand: "desperate", riskIndicators: { financial: true, governance: false, rivalry: false } }));

    renderWidget();
    expect(screen.getByText(/INSOLVENCY RISK/)).toBeTruthy();
  });
});
