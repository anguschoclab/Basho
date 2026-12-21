/**
 * GlobalCupPage.test.tsx
 *
 * V22-21 — page-level branch: a completed cup must render the tournament
 * sections, not the "next cup" empty state.
 *
 * The object of test is the page's own viewability branch. Layout chrome and
 * the design-heavy child sections are mocked to markers; their internal copy
 * is covered by the world-circuit-surface source pins.
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import GlobalCupPage from "@/pages/GlobalCupPage";
import * as GameContext from "@/state/game/useGame";
import { mockGameContext } from "@tests/helpers/utils/mockGameContext";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { GlobalCupState, GlobalCupPhase } from "@/engine/types/globalCup";

vi.mock("@/state/game/useGame");

vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children?: React.ReactNode }) => (
    <div data-testid="app-layout">{children}</div>
  ),
}));

vi.mock("@/components/economy/GlobalCupSections", () => ({
  CupHero: () => <div data-testid="cup-hero" />,
  CupStatsBar: () => <div data-testid="cup-stats-bar" />,
  CupStatsSection: () => <div data-testid="cup-stats-section" />,
  CupParticipantsGrid: () => <div data-testid="cup-participants-grid" />,
  CupEventFeed: () => <div data-testid="cup-event-feed" />,
  CupBracketSection: () => <div data-testid="cup-bracket-section" />,
  CupChampionBanner: () => <div data-testid="cup-champion-banner" />,
}));

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

function cupState(overrides: Partial<GlobalCupState> = {}): GlobalCupState {
  return {
    year: 2026,
    phase: "quarterfinals",
    isActive: true,
    participants: [
      {
        rikishiId: "r1",
        shikona: "Terunofuji",
        rank: "yokozuna",
        heyaId: "h1",
        nationality: "Mongolia",
        isChallenger: false,
        seed: 1,
      },
    ],
    bracket: [],
    startedAtWeek: 1,
    ...overrides,
  };
}

function worldWithCup(cup: GlobalCupState | undefined): WorldState {
  return MockFactory.createWorld({
    ...(cup ? { globalCup: cup } : {}),
    rikishi: new Map([
      ["r1", mockRikishi("r1", { shikona: "Terunofuji", heyaId: "h1" })],
    ]),
    heyas: new Map([["h1", mockHeya("h1", { name: "Isegahama" })]]),
  });
}

function renderPage(world: WorldState) {
  vi.mocked(GameContext.useGame).mockReturnValue(mockGameContext({ state: { world } }));
  return render(<GlobalCupPage />);
}

describe("GlobalCupPage — viewability branch (V22-21)", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders the empty state when no cup exists", () => {
    renderPage(worldWithCup(undefined));
    expect(screen.queryByTestId("cup-hero")).toBeNull();
    expect(screen.getByText(/next Global Cup begins at the new-year boundary/i)).toBeTruthy();
  });

  it("renders the empty state for an inactive non-completed shell", () => {
    renderPage(worldWithCup(cupState({ phase: "registration" as GlobalCupPhase, isActive: false })));
    expect(screen.queryByTestId("cup-hero")).toBeNull();
    expect(screen.getByText(/next Global Cup begins at the new-year boundary/i)).toBeTruthy();
  });

  it("renders tournament sections for an active cup", () => {
    renderPage(worldWithCup(cupState({ phase: "semifinals", isActive: true })));
    expect(screen.getByTestId("cup-hero")).toBeTruthy();
    expect(screen.getByTestId("cup-stats-bar")).toBeTruthy();
    expect(screen.getByTestId("cup-bracket-section")).toBeTruthy();
  });

  it("renders tournament sections for a completed inactive cup — not the empty state", () => {
    renderPage(
      worldWithCup(
        cupState({ phase: "complete", isActive: false, championId: "r1", completedAtWeek: 6 })
      )
    );
    expect(screen.getByTestId("cup-hero")).toBeTruthy();
    expect(screen.getByTestId("cup-champion-banner")).toBeTruthy();
    expect(screen.queryByText(/next Global Cup begins at the new-year boundary/i)).toBeNull();
  });
});
