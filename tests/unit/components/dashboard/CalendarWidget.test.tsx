import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { CalendarWidget } from "@/components/dashboard/CalendarWidget";
import { TooltipProvider } from "@/components/ui/tooltip";
import * as GameContext from "@/state/game/useGame";
import { useGameStore } from "@/state/stores/gameStore";
import type { WorldState } from "@/engine/types/world";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import { makeMockWorld as baseMakeMockWorld } from "@tests/unit/engine/utils";
import { createBashoFixture as makeMockBasho } from "@tests/helpers/utils/factoryCore";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children, to, ...props }: { children?: React.ReactNode; to?: string } & Record<string, unknown>) =>
    React.createElement("a", { href: to, ...props }, children),
}));

vi.mock("@/state/game/useGame");

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

function makeWorld(overrides: Parameters<typeof baseMakeMockWorld>[0] = {}): WorldState {
  return baseMakeMockWorld({
    year: 2026,
    week: 5,
    cyclePhase: "interim",
    currentBashoName: "hatsu",
    calendar: { currentWeek: 5 },
    ...overrides,
  });
}

function mockUseGame(world: WorldState | null) {
  // React hook seam: useGame returns the full GameContext; the widget only
  // consumes the state channel plus these day-advance actions.
  vi.mocked(GameContext.useGame).mockReturnValue(
    malformedInput<ReturnType<typeof GameContext.useGame>>(
      {
        state: { world: world },
        advanceInterim: vi.fn(),
        advanceOneDay: vi.fn(),
        simulateAllBouts: vi.fn(),
        endDay: vi.fn(),
        advanceDay: vi.fn(),
        simFullBasho: vi.fn(),
      },
      "widget test mocks only the state + advance-action channels of GameContext"
    )
  );
}

describe("CalendarWidget", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  function renderWidget() {
    return render(
      <TooltipProvider>
        <CalendarWidget />
      </TooltipProvider>
    );
  }

  it("renders date and week", () => {
    mockUseGame(makeWorld());
    renderWidget();
    expect(screen.getByText(/Hatsu 2026/)).toBeTruthy();
    expect(screen.getByText(/Week 5/)).toBeTruthy();
  });

  it("renders phase label for interim", () => {
    mockUseGame(makeWorld({ cyclePhase: "interim" }));
    renderWidget();
    expect(screen.getByText("Off-Season")).toBeTruthy();
  });

  it("renders phase label for active_basho", () => {
    mockUseGame(
      makeWorld({
        cyclePhase: "active_basho",
        currentBasho: makeMockBasho({ day: 3 }),
      })
    );
    renderWidget();
    expect(screen.getByText("Tournament")).toBeTruthy();
  });

  it("renders null when no world", () => {
    mockUseGame(null);
    const { container } = renderWidget();
    expect(container.firstChild).toBeNull();
  });

  it("shows Day and Week buttons in interim", () => {
    mockUseGame(makeWorld({ cyclePhase: "interim" }));
    renderWidget();
    expect(screen.getByText("Day")).toBeTruthy();
    expect(screen.getByText("Week")).toBeTruthy();
  });

  it("shows Sim Day and Sim All buttons in active_basho", () => {
    mockUseGame(
      makeWorld({
        cyclePhase: "active_basho",
        currentBasho: makeMockBasho({ day: 3 }),
      })
    );
    renderWidget();
    expect(screen.getByText("Sim Day")).toBeTruthy();
    expect(screen.getByText("Sim All")).toBeTruthy();
  });

  function setWorkerBusy(busy: boolean) {
    useGameStore.setState({
      worldSync: { ...useGameStore.getState().worldSync, workerBusy: busy },
    });
  }

  it("disables Sim Day and Sim All while a worker tick is in flight", () => {
    // Both handlers fire drop-guarded mutations — an enabled button lets the
    // click race a multi-day tick and the command is silently eaten while the
    // UI toasts success (year-of-bashos soak stall: Sim All dropped after the
    // final advanceToBasho week-tick, world frozen mid-basho).
    mockUseGame(
      makeWorld({
        cyclePhase: "active_basho",
        currentBasho: makeMockBasho({ day: 3 }),
      })
    );
    setWorkerBusy(true);
    try {
      renderWidget();
      const simDay = screen.getByRole("button", { name: /simulate all bouts for the current tournament day/i });
      const simAll = screen.getByRole("button", { name: /automatically simulate the remainder/i });
      expect((simDay as HTMLButtonElement).disabled).toBe(true);
      expect((simAll as HTMLButtonElement).disabled).toBe(true);
    } finally {
      setWorkerBusy(false);
    }
  });

  it("enables Sim Day and Sim All when no tick is in flight", () => {
    mockUseGame(
      makeWorld({
        cyclePhase: "active_basho",
        currentBasho: makeMockBasho({ day: 3 }),
      })
    );
    setWorkerBusy(false);
    renderWidget();
    const simDay = screen.getByRole("button", { name: /simulate all bouts for the current tournament day/i });
    const simAll = screen.getByRole("button", { name: /automatically simulate the remainder/i });
    expect((simDay as HTMLButtonElement).disabled).toBe(false);
    expect((simAll as HTMLButtonElement).disabled).toBe(false);
  });
});
