import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import * as GameContext from "@/state/game/useGame";
import RivalriesPage from "@/pages/RivalriesPage";
import { mockGameContext } from "@tests/helpers/utils/mockGameContext";
import type { WorldState } from "@/engine/types/world";
import { mockRikishi } from "@tests/unit/engine/utils";
import { createWorldFixture as makeMockWorld, type MockWorldOverrides } from "@tests/helpers/utils/factoryCore";
import type { RivalryPairState } from "@/constants/engine/rivalry";
import type { FixtureOverrides } from "@tests/helpers/utils/fixtureOverrides";
import type { Rikishi } from "@/engine/types/rikishi";

vi.mock("@/state/game/useGame");

vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
}));

vi.mock("@/components/layout/page-shell/index", () => ({
  PageHeader: ({ title }: { title?: React.ReactNode }) => React.createElement("div", null, title),
}));

vi.mock("@/components/rivalries/RivalriesHeader", () => ({
  RivalriesHeader: () => React.createElement("div", null, "Header"),
}));

vi.mock("@/components/rivalries/RivalryCard", () => ({
  // Mirrors the real card's data flow: names resolve from the world's
  // rikishi map and the card null-renders when either side is missing.
  RivalryCard: ({ pair, world }: { pair: { aId: string; bId: string; heat?: number }; world: { rikishi: Map<string, { shikona: string }> } }) => {
    const a = world.rikishi.get(pair.aId);
    const b = world.rikishi.get(pair.bId);
    if (!a || !b) return null;
    return React.createElement(
      "div",
      { "data-testid": "rivalry-card", "data-heat": pair.heat },
      `${a.shikona} vs ${b.shikona}`
    );
  },
}));

vi.mock("@/components/rivalries/RivalriesEmptyState", () => ({
  RivalriesEmptyState: () => React.createElement("div", null, "Empty"),
}));

vi.mock("@/components/rivalries/HeatLegend", () => ({
  HeatLegend: () => React.createElement("div", null, "Legend"),
}));

vi.mock("@/engine/narrative/rivalry/rivalriesState", () => ({
  createDefaultRivalriesState: () => ({ pairs: {} }),
}));

vi.mock("@/engine/core/queries", () => ({
  getPlayerHeya: () => ({ id: "h1", name: "TestHeya", rikishiIds: ["r1"] }),
}));

vi.mock("@/presenters/projections/rivalriesProjections", () => ({
  projectRivalriesPage: () => ({ stableRivalries: [] }),
}));

vi.mock("@/engine/narrative/descriptorBands", () => ({
  toRivalryHeatBand: (v: number) => (v >= 80 ? "inferno" : v >= 55 ? "hot" : "cool"),
}));

vi.mock("@/constants/ui/labels", () => ({
  RIVALRY_HEAT_LABELS: { inferno: "Inferno", hot: "Hot", cool: "Cool" },
}));

const STORAGE_KEY = "basho_sort_rivalries";

function makePair(key: string, overrides: FixtureOverrides<RivalryPairState> = {}): RivalryPairState {
  return {
    key,
    aId: `a_${key}`,
    bId: `b_${key}`,
    heat: 50,
    meetings: 5,
    lastMetWeek: 1,
    aWins: 3,
    bWins: 2,
    closeness: 50,
    spite: 10,
    triggers: {},
    tone: "respect",
    sameHeya: false,
    ...overrides,
  };
}

function mockUseGame(overrides: MockWorldOverrides | null) {
  const world = overrides ? makeMockWorld(overrides) : null;
  vi.mocked(GameContext.useGame).mockReturnValue(mockGameContext({ state: { world, playerHeyaId: "h1" } }));
}

function rivalryRikishi(): Map<string, Rikishi> {
  // p1: Charlie/Delta, p2: Alpha/Beta, p3: Echo/Foxtrot — names the tests assert on
  const names: Record<string, string> = {
    a_p1: "Charlie", b_p1: "Delta",
    a_p2: "Alpha", b_p2: "Beta",
    a_p3: "Echo", b_p3: "Foxtrot",
  };
  return new Map(Object.entries(names).map(([id, shikona]) => [id, mockRikishi(id, { shikona })]));
}

function getCardTexts(): string[] {
  const cards = document.querySelectorAll("[data-testid='rivalry-card']");
  return Array.from(cards).map((el) => el.textContent ?? "");
}

describe("RivalriesPage sorting", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("renders a SortMenu control", () => {
    const pairs: Record<string, RivalryPairState> = {
      p1: makePair("p1", { heat: 60 }),
    };
    mockUseGame({
      narrative: {
        events: { version: "1.0.0" as const, log: [], dedupe: {} },
        rivalriesState: { version: "1.0.0", pairs },
      },
      rikishi: new Map([
        ["a_p1", mockRikishi("a_p1", { shikona: "Alpha" })],
        ["b_p1", mockRikishi("b_p1", { shikona: "Beta" })],
      ]),
    });
    render(<RivalriesPage />);
    expect(screen.getByRole("combobox")).toBeTruthy();
  });

  it("sorting by heat ascending reorders correctly", () => {
    const pairs: Record<string, RivalryPairState> = {
      p1: makePair("p1", { heat: 50 }),
      p2: makePair("p2", { heat: 10 }),
      p3: makePair("p3", { heat: 30 }),
    };
    mockUseGame({
      narrative: {
        events: { version: "1.0.0" as const, log: [], dedupe: {} },
        rivalriesState: { version: "1.0.0", pairs },
      },
      rikishi: rivalryRikishi(),
    });
    render(<RivalriesPage />);
    const order = getCardTexts();
    // asc heat: 10, 30, 50 → Alpha vs Beta, Echo vs Foxtrot, Charlie vs Delta
    expect(order).toEqual(["Alpha vs Beta", "Echo vs Foxtrot", "Charlie vs Delta"]);
  });

  it("persists sort state to localStorage", () => {
    const pairs: Record<string, RivalryPairState> = {
      p1: makePair("p1", { heat: 60 }),
    };
    mockUseGame({
      narrative: {
        events: { version: "1.0.0" as const, log: [], dedupe: {} },
        rivalriesState: { version: "1.0.0", pairs },
      },
      rikishi: rivalryRikishi(),
    });
    render(<RivalriesPage />);
    const trigger = screen.getByRole("combobox");
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter", charCode: 13 });
    const elements = screen.getAllByText("Wins");
    fireEvent.click(elements[elements.length - 1]);
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.key).toBe("wins");
    expect(stored.order).toBe("asc");
  });

  it("restores sort state from localStorage on init", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ key: "heat", order: "desc" }));
    const pairs: Record<string, RivalryPairState> = {
      p1: makePair("p1", { heat: 70 }),
      p2: makePair("p2", { heat: 30 }),
      p3: makePair("p3", { heat: 50 }),
    };
    mockUseGame({
      narrative: {
        events: { version: "1.0.0" as const, log: [], dedupe: {} },
        rivalriesState: { version: "1.0.0", pairs },
      },
      rikishi: rivalryRikishi(),
    });
    render(<RivalriesPage />);
    const order = getCardTexts();
    // desc heat: 70, 50, 30 → Charlie vs Delta, Echo vs Foxtrot, Alpha vs Beta
    expect(order).toEqual(["Charlie vs Delta", "Echo vs Foxtrot", "Alpha vs Beta"]);
  });
});
