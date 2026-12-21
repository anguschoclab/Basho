import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { RosterWidget } from "@/components/dashboard/RosterWidget";
import { TooltipProvider } from "@/components/ui/tooltip";
import * as GameContext from "@/state/game/useGame";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";
import { mockGameContext } from "@tests/helpers/utils/mockGameContext";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

vi.mock("@/state/game/useGame");

function makeRikishi(id: string, overrides: Partial<Rikishi> = {}): Rikishi {
  return {
    id,
    shikona: `Wrestler-${id}`,
    heyaId: "h1",
    rank: "maegashira",
    rankNumber: 1,
    division: "makuuchi",
    side: "east",
    style: "oshi",
    stats: {
      power: 50,
      speed: 50,
      technique: 50,
      balance: 50,
      weight: 140,
      stamina: 50,
      mental: 50,
      adaptability: 50,
      experience: 50,
      aggression: 50,
    },
    fatigue: 30,
    injured: false,
    isRetired: false,
    isKyujo: false,
    careerWins: 10,
    careerLosses: 5,
    currentBashoWins: 0,
    currentBashoLosses: 0,
    ...overrides,
  } as Rikishi;
}

function makeWorld(rikishiList: Rikishi[]): WorldState {
  const rikishi = new Map<string, Rikishi>();
  for (const r of rikishiList) rikishi.set(r.id, r);
  return makeMockWorld({
    rikishi,
    activeRikishiIds: new Set(rikishiList.map((r) => r.id)),
    heyas: new Map([
      ["h1", makeMockHeya("h1", { name: "TestHeya", rikishiIds: rikishiList.map((r) => r.id) })],
    ]),
    playerHeyaId: "h1",
  });
}

function mockUseGame(world: WorldState | null) {
  vi.mocked(GameContext.useGame).mockReturnValue(mockGameContext({ state: { world }, updateWorld: vi.fn() }));
}

describe("RosterWidget selection", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("highlights selected rikishi", () => {
    const rikishiList = Array.from({ length: 5 }, (_, i) => makeRikishi(`r${i + 1}`));
    mockUseGame(makeWorld(rikishiList));

    render(
      <TooltipProvider>
        <RosterWidget />
      </TooltipProvider>
    );

    const row1 = screen.getByText("Wrestler-r1").closest("div");
    fireEvent.click(row1!);

    const row2 = screen.getByText("Wrestler-r2").closest("div");
    fireEvent.click(row2!);

    expect(row1!.className).toContain("bg-primary/10");
    expect(row2!.className).toContain("bg-primary/10");
  });

  it("toggles selection on click (deselects on second click)", () => {
    const rikishiList = Array.from({ length: 3 }, (_, i) => makeRikishi(`r${i + 1}`));
    mockUseGame(makeWorld(rikishiList));

    render(
      <TooltipProvider>
        <RosterWidget />
      </TooltipProvider>
    );

    const row1 = screen.getByText("Wrestler-r1").closest("div");
    fireEvent.click(row1!);
    expect(row1!.className).toContain("bg-primary/10");

    fireEvent.click(row1!);
    expect(row1!.className).not.toContain("bg-primary/10");
  });

  it("limits selection to 2 rikishi (drops oldest)", () => {
    const rikishiList = Array.from({ length: 5 }, (_, i) => makeRikishi(`r${i + 1}`));
    mockUseGame(makeWorld(rikishiList));

    render(
      <TooltipProvider>
        <RosterWidget />
      </TooltipProvider>
    );

    const row1 = screen.getByText("Wrestler-r1").closest("div");
    fireEvent.click(row1!);

    const row2 = screen.getByText("Wrestler-r2").closest("div");
    fireEvent.click(row2!);

    const row3 = screen.getByText("Wrestler-r3").closest("div");
    fireEvent.click(row3!);

    expect(row1!.className).not.toContain("bg-primary/10");
    expect(row2!.className).toContain("bg-primary/10");
    expect(row3!.className).toContain("bg-primary/10");
  });
});

describe("RosterWidget a11y", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("exposes per-row fatigue bars and the team overview bar as progressbars", () => {
    const rikishiList = Array.from({ length: 3 }, (_, i) => makeRikishi(`r${i + 1}`));
    mockUseGame(makeWorld(rikishiList));

    render(
      <TooltipProvider>
        <RosterWidget />
      </TooltipProvider>
    );

    expect(screen.getAllByLabelText("Fatigue")).toHaveLength(3);
    const overview = screen.getByLabelText("Team fatigue overview");
    expect(overview.getAttribute("role")).toBe("progressbar");
    expect(overview.getAttribute("aria-valuemin")).toBe("0");
    expect(overview.getAttribute("aria-valuemax")).toBe("100");
    expect(Number(overview.getAttribute("aria-valuenow"))).toBeGreaterThanOrEqual(0);
  });
});

describe("RosterWidget rikishi identity navigation", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("keeps avatar and shikona in a rikishi profile link inside the selectable row", () => {
    mockUseGame(makeWorld([makeRikishi("r1")]));
    render(
      <TooltipProvider>
        <RosterWidget />
      </TooltipProvider>
    );

    const link = screen.getByRole("link", { name: /Wrestler-r1/ });
    expect(link.getAttribute("href")).toBe("/rikishi/r1");
    expect(link.querySelector("[data-avatar]")).not.toBeNull();
  });

  it("clicking identity does not select the row, while neutral row space still selects", () => {
    mockUseGame(makeWorld([makeRikishi("r1")]));
    render(
      <TooltipProvider>
        <RosterWidget />
      </TooltipProvider>
    );

    const link = screen.getByRole("link", { name: /Wrestler-r1/ });
    fireEvent.click(link);
    const row = screen.getByRole("button", { name: "Select Wrestler-r1" });
    expect(row.className).not.toContain("bg-primary/10");

    fireEvent.click(screen.getByText("maegashira"));
    expect(row.className).toContain("bg-primary/10");
  });
});
