import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import RegionalHubPage from "@/pages/RegionalHubPage";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

let mockWorld: WorldState;
let playerHeya: ReturnType<typeof MockFactory.createHeya>;
const mockSendCommand = vi.fn();

vi.mock("@/state/game/useGame", () => ({
  useGame: () => ({
    state: { world: mockWorld },
  }),
}));

vi.mock("@/state/stores/gameStore", () => ({
  useGameStore: <T,>(selector: (state: { sendCommand: typeof mockSendCommand }) => T) => selector({ sendCommand: mockSendCommand }),
}));

vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children?: React.ReactNode }) => <div data-testid="app-layout">{children}</div>,
}));

vi.mock("@/components/layout/page-shell/index", () => ({
  PageHeader: ({ title }: { title?: React.ReactNode }) => <div>{title}</div>,
}));

describe("RegionalHubPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    playerHeya = mockHeya("heya_player", { name: "Player Heya" });
    const world = makeMockWorld({
      playerHeyaId: "heya_player",
      heyas: new Map([["heya_player", playerHeya]]),
    });
    mockWorld = world;
  });

  afterEach(() => {
    cleanup();
  });

  it("renders World Circuit Hub header and components", () => {
    render(<RegionalHubPage />);
    expect(screen.queryByText("World Circuit Hub")).not.toBeNull();
  });

  it("renders East_Asia with a user-facing spaced label", () => {
    playerHeya.regionalPresence = { East_Asia: 50 };
    render(<RegionalHubPage />);
    expect(screen.getAllByText("East Asia").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("East_Asia")).toBeNull();
  });

  it("renders pending exhibition invitations when present", () => {
    mockWorld.competition.pendingExhibitions = [
      {
        id: "inv_1",
        heyaId: "heya_player",
        region: "Mongolia",
        prestige: 75,
        expiresAtWeek: 8,
        requiresRank: "juryo",
      },
    ];

    render(<RegionalHubPage />);
    expect(screen.getAllByText("Mongolia").length).toBeGreaterThanOrEqual(1);
  });

  // V22-19 — end-to-end through the real projection: a pending invitation
  // keyed East_Asia must reach the panel as display copy, never the enum key.
  it("renders East_Asia invitations with the spaced label end-to-end", () => {
    mockWorld.competition.pendingExhibitions = [
      {
        id: "inv_ea",
        heyaId: "heya_player",
        region: "East_Asia",
        prestige: 75,
        expiresAtWeek: 8,
        requiresRank: "juryo",
      },
    ];

    render(<RegionalHubPage />);
    expect(screen.getAllByText("East Asia").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("East_Asia")).toBeNull();
  });
});
