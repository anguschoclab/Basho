import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children?: React.ReactNode }) =>
    React.createElement("div", { "data-testid": "app-layout" }, children),
}));

vi.mock("@/components/ui/scroll-area", () => ({
  ScrollArea: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
}));

vi.mock("@/components/governance/RivalOyakataCard", () => ({
  RivalOyakataCard: ({ heyaId, heyaName }: { heyaId?: string; heyaName?: string }) =>
    React.createElement("div", { "data-testid": `rival-oyakata-card-${heyaId}` }, heyaName),
}));

vi.mock("@/components/npc/NPCAgentFeed", () => ({
  NPCAgentFeed: () => React.createElement("div", { "data-testid": "npc-agent-feed" }),
}));

vi.mock("@/components/governance/OyakataProfileDrawer", () => ({
  OyakataProfileDrawer: ({ open }: { open?: boolean }) =>
    open ? React.createElement("div", { "data-testid": "rival-profile-drawer" }) : null,
}));

vi.mock("@/presenters/projections/npcAgentProjections", () => ({
  projectNPCAgentActivity: () => ({ decisions: [], decisionsByHeya: {} }),
}));

vi.mock("@/presenters/projections/rivalStablesProjections", () => ({
  projectRivalStables: (_w: unknown, _d: unknown, _h: unknown) => ({
    rivals: [
      {
        heyaId: "rival-1",
        heyaName: "Rival Heya 1",
        ichimon: "Tatsunami",
        legacyTier: "dynasty",
        decisionCount: 0,
        recentDecisions: [],
      },
      {
        heyaId: "rival-2",
        heyaName: "Rival Heya 2",
        ichimon: undefined,
        legacyTier: undefined,
        decisionCount: 0,
        recentDecisions: [],
      },
    ],
    hasRivals: true,
  }),
}));

const mockUseGame = vi.fn();
vi.mock("@/state/game/useGame", () => ({
  useGame: () => mockUseGame(),
}));

import RivalStablesPage from "@/pages/RivalStablesPage";

describe("RivalStablesPage", () => {
  afterEach(() => cleanup());

  it("renders no game loaded message when world is null", () => {
    mockUseGame.mockReturnValue({ state: { world: null } });
    render(<RivalStablesPage />);
    expect(screen.queryByText("Loading Rival Stables")).not.toBeNull();
  });

  it("renders rival stables page with rival count", () => {
    mockUseGame.mockReturnValue({ state: { world: { seed: "test", heyas: new Map() } } });
    render(<RivalStablesPage />);
    expect(screen.queryByTestId("rival-stables-page")).not.toBeNull();
    expect(screen.getByTestId("rival-stables-page").textContent).toContain("Rival Oyakata (2)");
  });

  it("renders rival oyakata cards for each rival", () => {
    mockUseGame.mockReturnValue({ state: { world: { seed: "test", heyas: new Map() } } });
    render(<RivalStablesPage />);
    expect(screen.getByTestId("rival-oyakata-card-rival-1").textContent).toContain("Rival Heya 1");
    expect(screen.getByTestId("rival-oyakata-card-rival-2").textContent).toContain("Rival Heya 2");
  });

  it("pressing Enter on a rival card opens the profile drawer", () => {
    mockUseGame.mockReturnValue({ state: { world: { seed: "test", heyas: new Map() } } });
    const { container } = render(<RivalStablesPage />);
    const card = container.querySelector('[role="button"]')!;
    expect(screen.queryByTestId("rival-profile-drawer")).toBeNull();
    fireEvent.keyDown(card, { key: "Enter" });
    expect(screen.queryByTestId("rival-profile-drawer")).not.toBeNull();
  });

  it("pressing Space on a rival card opens the profile drawer", () => {
    mockUseGame.mockReturnValue({ state: { world: { seed: "test", heyas: new Map() } } });
    const { container } = render(<RivalStablesPage />);
    const card = container.querySelector('[role="button"]')!;
    expect(screen.queryByTestId("rival-profile-drawer")).toBeNull();
    fireEvent.keyDown(card, { key: " " });
    expect(screen.queryByTestId("rival-profile-drawer")).not.toBeNull();
  });
});
