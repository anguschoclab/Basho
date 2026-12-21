import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, cleanup, screen } from "@testing-library/react";
import { StableWidget } from "@/components/dashboard/StableWidget";
import { TooltipProvider } from "@/components/ui/tooltip";
import * as GameContext from "@/state/game/useGame";
import type { WorldState } from "@/engine/types/world";
import { mockGameContext } from "@tests/helpers/utils/mockGameContext";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children, to, ...props }: { children?: React.ReactNode; to?: string } & Record<string, unknown>) =>
    React.createElement("a", { href: to, ...props }, children),
}));

vi.mock("@/state/game/useGame");

vi.mock("@/presenters/uiDigest", () => ({
  getCachedPerception: vi.fn(() => ({
    statureBand: "strong",
    moraleBand: "content",
    welfareBand: "safe",
    welfareRiskBand: "safe",
    depthBand: "competitive",
    rosterStrengthBand: "competitive",
    financeBand: "comfortable",
    koenkaiBand: "moderate",
    trainingBand: "balanced",
    recruitingBand: "neutral",
    rivalryBand: "neutral",
    mediaBand: "neutral",
  })),
}));

function makeWorld(overrides: Partial<WorldState> = {}): WorldState {
  return makeMockWorld({
    year: 2026,
    week: 5,
    playerHeyaId: "h1",
    heyas: new Map([
      [
        "h1",
        makeMockHeya("h1", {
          name: "Test Heya",
          reputation: 60,
          governanceStatus: "good_standing",
          scandalScore: 0,
          facilities: { training: 50, recovery: 50, nutrition: 50 },
        }),
      ],
    ]),
    rikishi: new Map(),
    activeRikishiIds: new Set(),
    ...overrides,
    economy: {},
  });
}

function mockUseGame(world: WorldState | null) {
  vi.mocked(GameContext.useGame).mockReturnValue(mockGameContext({ state: { world } }));
}

describe("StableWidget", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders without crashing when world is available", () => {
    const world = makeWorld();
    mockUseGame(world);
    const { container, getByText } = render(
      <TooltipProvider>
        <StableWidget />
      </TooltipProvider>
    );
    expect(container.childNodes.length).toBeGreaterThan(0);
    expect(screen.queryByText(/Morale/i)).not.toBeNull();
  });

  it("does not throw when world is null", () => {
    mockUseGame(null);
    expect(() =>
      render(
        <TooltipProvider>
          <StableWidget />
        </TooltipProvider>
      )
    ).not.toThrow();
  });
});
