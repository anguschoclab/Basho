import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { GovernanceDerivedData } from "@/hooks/useGovernanceDerived";

vi.mock("@/components/ui/tabs", () => ({
  TabsContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const mockSpendPoliticalCapital = vi.fn();
const mockSendCommand = vi.fn();

vi.mock("@/state/game/useGame", () => ({
  useGame: () => ({ spendPoliticalCapital: mockSpendPoliticalCapital }),
}));

vi.mock("@/state/stores/gameStore", () => ({
  useGameStore: (selector: (s: { sendCommand: typeof mockSendCommand }) => unknown) =>
    selector({ sendCommand: mockSendCommand }),
}));

import { GovernancePoliticsTab } from "@/components/governance/GovernancePoliticsTab";

const derived: GovernanceDerivedData = {
  status: "good_standing",
  scandal: 0,
  scandalBand: "clean",
  historyRows: [],
  unresolvedRulings: [],
  welfareRows: [],
  mergerRows: [],
  completedMergerRows: [],
  factionRows: [],
  factionList: [],
  reputationStats: [],
  reputationProgress: [],
  welfareStats: [],
  welfareProgress: [],
  councilStats: [],
  recordStats: [],
  pendingRulings: [],
  rikishiCouncil: {
    delegates: [],
    activePolicies: [],
    pendingMotions: [],
    recentHistory: [],
    playerHasSekitori: false,
  },
  jsaBoard: {
    directors: [],
    clanSeats: {},
    externalSeats: 0,
    electedYear: 2026,
    nextElectionYear: 2028,
  },
};

function renderTab(props: Parameters<typeof GovernancePoliticsTab>[0]) {
  return render(
    <TooltipProvider>
      <GovernancePoliticsTab {...props} />
    </TooltipProvider>
  );
}

describe("GovernancePoliticsTab", () => {
  beforeEach(() => vi.clearAllMocks());

  // Bare capital spending was a pure burn with no engine effect — the control
  // was removed; real spends go through POLITICAL_FAVORS sendCommand.
  it("does not offer a bare capital-burn control", () => {
    const world = createWorldFixture();
    const heya = createHeyaFixture("h1", { politicalCapital: 150 });
    renderTab({ world, heya, derived });
    expect(screen.queryByText("Spend 100")).toBeNull();
  });

  it("displays political capital value", () => {
    const world = createWorldFixture();
    const heya = createHeyaFixture("h1", { politicalCapital: 50 });
    renderTab({ world, heya, derived });
    expect(screen.getByText("Political Capital")).toBeTruthy();
  });

  // C11.4 — the influence favor is fully configurable: direction, target,
  // bout count, exact dynamic cost. Parity surface for the NPC channel.
  describe("matchmaking influence favor configuration", () => {
    function worldWithRivalry() {
      const world = createWorldFixture();
      const heya = createHeyaFixture("h1", { politicalCapital: 100 });
      world.heyas.set("h1", heya);
      world.heyas.set("h2", createHeyaFixture("h2", { name: "Rival Stable" }));
      world.narrative.rivalriesState = {
        version: "1.0.0",
        pairs: {},
        heyaRivalryPairs: {
          "h1|h2": { id: "h1|h2", heyaAId: "h1", heyaBId: "h2", heat: 55, aWins: 2, bWins: 1 },
        },
      } as never;
      return { world, heya };
    }

    it("renders direction toggle, target selector, and bout count when a rivalry exists", () => {
      const { world, heya } = worldWithRivalry();
      renderTab({ world, heya, derived });
      expect(screen.getByText("Avoid")).toBeTruthy();
      expect(screen.getByText("Seek")).toBeTruthy();
      expect(screen.getByText("1 bout")).toBeTruthy();
      expect(screen.getByText("2 bouts")).toBeTruthy();
      // Target option carries the rival's display name — never a raw id.
      expect(screen.getByText(/Rival Stable/)).toBeTruthy();
    });

    it("cost scales exactly with bout count and the command carries the full spec", () => {
      const { world, heya } = worldWithRivalry();
      renderTab({ world, heya, derived });
      // Default: 1 bout × 8 = 8 CAP displayed on the influence card.
      expect(screen.getByText("8 CAP")).toBeTruthy();
      fireEvent.click(screen.getByText("2 bouts"));
      expect(screen.getByText("16 CAP")).toBeTruthy();
      fireEvent.click(screen.getByText("Seek"));
      // The Request button on the influence card — there are multiple favors,
      // so click the one closest to the bout selector.
      const requestButtons = screen.getAllByText("Request");
      fireEvent.click(requestButtons[0]);
      expect(mockSendCommand).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "REQUEST_POLITICAL_FAVOR",
          heyaId: "h1",
          favorId: "matchmaking_avoid",
          influenceSpec: {
            direction: "attract",
            targetHeyaId: "h2",
            boutsTotal: 2,
          },
        })
      );
    });

    it("no configuration renders when no rivalry exists — the button explains why", () => {
      const world = createWorldFixture();
      const heya = createHeyaFixture("h1", { politicalCapital: 100 });
      world.heyas.set("h1", heya);
      renderTab({ world, heya, derived });
      expect(screen.queryByText("Seek")).toBeNull();
    });
  });
});
