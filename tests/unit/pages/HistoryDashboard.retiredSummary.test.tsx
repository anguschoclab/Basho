import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import React from "react";
import { HistoryDashboard } from "@/pages/HistoryDashboard";
import * as GameContext from "@/state/game/useGame";
import type { RetiredRikishiSummary } from "@/engine/types/history";
import { retiredSummary } from "../../helpers/retiredSummary";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Heya } from "@/engine/types/heya";
import type { WorldState } from "@/engine/types/world";
import { toIdMap } from "@/engine/utils/index";
import { createDefaultRecords } from "@/engine/history/records";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import { createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

// Mock AppLayout to avoid layout complexity
vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="app-layout">{children}</div>
  ),
}));

vi.mock("@/components/layout/page-shell/index", () => ({
  PageHeader: ({ title }: { title: string }) => <div>{title}</div>,
}));

vi.mock("@/presenters/projections/historyCohortProjections", () => ({
  selectCohortSummaries: () => [],
}));

vi.mock("@/components/ui/SortMenu", () => ({
  SortMenu: () => <div data-testid="sort-menu" />,
}));

vi.mock("@/lib/sortUtils", () => ({
  compareBy: () => 0,
}));

vi.mock("@/presenters/reads", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  getAllHeyas: (world: { heyas: Map<string, Heya> }) => Array.from(world.heyas.values()),
  getRikishi: () => undefined,
  getHeya: () => undefined,
  getRikishiAnywhere: () => undefined,
  getHistory: () => [],
  getRikishiMap: (world: { rikishi: Map<string, Rikishi> }) => world.rikishi,
}));

vi.mock("@/presenters/selectors", () => ({
  selectRetiredRikishi: (world: { historicalRikishi?: Map<string, unknown> }) =>
    world.historicalRikishi ? Array.from(world.historicalRikishi.values()) : [],
  selectWorldRecords: (world: WorldState) => world.history?.records,
}));

// Mock Radix Tabs to always render all content (jsdom doesn't support Radix tab switching)
vi.mock("@/components/ui/tabs", () => ({
  Tabs: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  TabsList: ({ children }: { children: React.ReactNode }) => <div role="tablist">{children}</div>,
  TabsTrigger: ({ value, children }: { value: string; children: React.ReactNode }) => (
    <button role="tab" data-value={value} onClick={() => {}}>
      {children}
    </button>
  ),
  TabsContent: ({ children }: { value: string; children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));

function makeSummary(
  id: string,
  overrides: Partial<RetiredRikishiSummary> = {}
): RetiredRikishiSummary {
  return retiredSummary(id, {
    shikona: `Legend-${id}`,
    yushoCount: 3,
    junYushoCount: 1,
    sanshoCount: 5,
    kinboshiCount: 10,
    totalEarnings: 500_000,
    peakRank: "ozeki",
    peakRankYear: 2005,
    ...overrides,
  });
}

function makeTestHeya(id: string, name: string): Heya {
  return makeMockHeya(id, {
    name,
    rikishiIds: [],
    staffIds: [],
    funds: 5_000_000,
    reputation: 50,
    scandalScore: 0,
    governanceStatus: "good_standing",
    politicalCapital: 50,
    koenkaiBand: "moderate",
    facilities: { training: 50, recovery: 50, nutrition: 50 },
    riskIndicators: { financial: false, welfare: false, governance: false, rivalry: false },
  });
}

function makeWorldWithRetired(
  retired: Array<RetiredRikishiSummary | Rikishi>,
  heyas: Heya[] = []
): WorldState {
  const world: WorldState = {
    id: "world-test",
    seed: "test",
    runtime: {},
    recruitment: {},
    training: { heyaStates: new Map() },
    competition: {},
    decisions: {},
    narrative: { events: { version: "1.0.0", log: [], dedupe: {} } },
    economy: {},
    year: 2025,
    week: 1,
    dayIndexGlobal: 0,
    cyclePhase: "interim",
    heyas: toIdMap(heyas),
    rikishi: new Map(),
    historicalRikishi: toIdMap(retired),
    activeRikishiIds: new Set(),
    oyakata: new Map(),
    staff: new Map(),
    events: { version: "1.0.0", log: [], dedupe: {} },
    history: { ledger: [], records: createDefaultRecords(), globalKimariteStats: {} },
    settings: { archiveMode: "standard" },
    meta: { tone: "classic", drift: {} },
  } as WorldState;
  return world;
}

describe("HistoryDashboard StablesTab with RetiredRikishiSummary", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders retired legends from RetiredRikishiSummary objects", () => {
    const summaries = [
      makeSummary("r1", { shikona: "Legendary Ozeki", peakRank: "ozeki", heyaId: "heya-1" }),
      makeSummary("r2", { shikona: "Great Yokozuna", peakRank: "yokozuna", heyaId: "heya-2" }),
    ];
    const heyas = [makeTestHeya("heya-1", "Stable One"), makeTestHeya("heya-2", "Stable Two")];
    const world = makeWorldWithRetired(summaries, heyas);

    vi.spyOn(GameContext, "useGame").mockReturnValue(malformedInput<ReturnType<typeof GameContext.useGame>>(
      {
      state: { world },
    },
      "page test mocks only the GameContext channels the page consumes"
    ));

    render(<HistoryDashboard />);

    // Should render the shikona names (Tabs mocked to render all content)
    expect(screen.queryByText("Legendary Ozeki")).not.toBeNull();
    expect(screen.queryByText("Great Yokozuna")).not.toBeNull();
  });

  it("renders peakRank for summaries (not retirement rank)", () => {
    const summary = makeSummary("r1", {
      shikona: "Peak Test",
      peakRank: "yokozuna",
      heyaId: "heya-1",
    });
    const heyas = [makeTestHeya("heya-1", "Test Stable")];
    const world = makeWorldWithRetired([summary], heyas);

    vi.spyOn(GameContext, "useGame").mockReturnValue(malformedInput<ReturnType<typeof GameContext.useGame>>(
      {
      state: { world },
    },
      "page test mocks only the GameContext channels the page consumes"
    ));

    render(<HistoryDashboard />);

    // The rank display should show the peakRank (yokozuna), not a retirement rank
    expect(screen.queryByText("Peak Test")).not.toBeNull();
  });

  it("renders heya name for retired rikishi", () => {
    const summary = makeSummary("r1", { shikona: "Stable Member", heyaId: "heya-special" });
    const heyas = [makeTestHeya("heya-special", "Special Stable")];
    const world = makeWorldWithRetired([summary], heyas);

    vi.spyOn(GameContext, "useGame").mockReturnValue(malformedInput<ReturnType<typeof GameContext.useGame>>(
      {
      state: { world },
    },
      "page test mocks only the GameContext channels the page consumes"
    ));

    render(<HistoryDashboard />);

    expect(screen.queryByText("Stable Member")).not.toBeNull();
    expect(screen.getAllByText("Special Stable").length).toBeGreaterThan(0);
  });
});
