import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { GlobalCupWidget } from "@/components/dashboard/GlobalCupWidget";
import { TooltipProvider } from "@/components/ui/tooltip";
import * as GameContext from "@/state/game/useGame";
import { mockGameContext } from "@tests/helpers/utils/mockGameContext";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import type { WorldState } from "@/engine/types/world";
import type { GlobalCupState, GlobalCupPhase } from "@/engine/types/globalCup";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

vi.mock("@/state/game/useGame");

function renderWidget() {
  return render(
    <TooltipProvider>
      <GlobalCupWidget />
    </TooltipProvider>
  );
}

function mockUseGame(world: WorldState) {
  vi.mocked(GameContext.useGame).mockReturnValue(mockGameContext({ state: { world } }));
}

interface CupFixture {
  isActive: boolean;
  phase?: GlobalCupPhase;
  participants?: string[];
  bracket?: Array<{ winnerRikishiId?: string }>;
  championId?: string;
}

/**
 * The tests above express cup state in terms of what the widget reads —
 * winner presence and participant count. The engine types demand complete
 * participant/match objects, so normalize the thin intent into honest
 * GlobalCupState here.
 */
function buildCupState(cup: CupFixture): GlobalCupState {
  return {
    year: 2026,
    phase: cup.phase ?? "registration",
    isActive: cup.isActive,
    participants: (cup.participants ?? []).map((rikishiId, i) => ({
      rikishiId,
      shikona: rikishiId,
      rank: "maegashira",
      nationality: "Japan",
      isChallenger: false,
      seed: i + 1,
    })),
    bracket: (cup.bracket ?? []).map((m, i) => ({
      id: `gc-m${i}`,
      round: "semifinal" as const,
      matchNumber: i + 1,
      eastRikishiId: "r1",
      westRikishiId: "r2",
      day: 1,
      ...(m.winnerRikishiId !== undefined ? { winnerRikishiId: m.winnerRikishiId } : {}),
    })),
    startedAtWeek: 1,
    ...(cup.championId !== undefined ? { championId: cup.championId } : {}),
  };
}

function buildWorldStub(globalCup: CupFixture | undefined) {
  return makeMockWorld({
    competition: globalCup ? { globalCup: buildCupState(globalCup) } : {},
    rikishi: new Map([["r1", MockFactory.createRikishi("r1", { shikona: "Terunofuji" })]]),
  });
}

describe("GlobalCupWidget", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders empty state when no cup exists", () => {
    mockUseGame(buildWorldStub(undefined));
    renderWidget();
    expect(screen.getByText(/next Global Cup begins at the new-year boundary/)).toBeTruthy();
  });

  it("renders empty state when cup is inactive", () => {
    mockUseGame(buildWorldStub({ isActive: false }));
    renderWidget();
    expect(screen.getByText(/next Global Cup begins at the new-year boundary/)).toBeTruthy();
  });

  it("renders active cup with phase, participants, and match progress", () => {
    mockUseGame(
      buildWorldStub({
        isActive: true,
        phase: "semifinals",
        participants: ["r1", "r2", "r3", "r4"],
        bracket: [{ winnerRikishiId: "r1" }, { winnerRikishiId: "r2" }, {}, {}],
      })
    );
    renderWidget();
    expect(screen.getByText("Worlds Exhibition")).toBeTruthy();
    expect(screen.getByText("Semifinals")).toBeTruthy();
    expect(screen.getByText("4 Participants")).toBeTruthy();
    expect(screen.getByText("2/4 Matches")).toBeTruthy();
  });

  it("renders champion banner when a champion is crowned", () => {
    mockUseGame(
      buildWorldStub({
        isActive: true,
        phase: "complete",
        participants: ["r1", "r2"],
        bracket: [{ winnerRikishiId: "r1" }],
        championId: "r1",
      })
    );
    renderWidget();
    expect(screen.getByText("Champion")).toBeTruthy();
    expect(screen.getByText("Terunofuji")).toBeTruthy();
  });

  it("renders an honest em dash for an unresolvable champion", () => {
    mockUseGame(
      buildWorldStub({
        isActive: true,
        phase: "complete",
        participants: [],
        bracket: [],
        championId: "ghost",
      })
    );
    renderWidget();
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });
});
