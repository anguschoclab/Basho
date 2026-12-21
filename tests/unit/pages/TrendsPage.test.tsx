import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import * as GameContext from "@/state/game/useGame";
import TrendsPage from "@/pages/TrendsPage";
import { mockGameContext } from "@tests/helpers/utils/mockGameContext";
import { mockBashoResult } from "@tests/unit/engine/utils";
import { createWorldFixture as makeMockWorld, type MockWorldOverrides } from "@tests/helpers/utils/factoryCore";

vi.mock("@/state/game/useGame");

vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
}));

vi.mock("@/components/layout/page-shell/index", () => ({
  PageHeader: ({ title }: { title?: React.ReactNode }) => React.createElement("div", null, title),
}));

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="responsive-container">{children}</div>
  ),
  AreaChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Area: () => <div />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  CartesianGrid: () => <div />,
  Tooltip: () => <div />,
  Legend: () => <div />,
}));

let mockTrends: unknown[] = [];

vi.mock("@/presenters/format", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  formatMetaTrends: () => mockTrends,
}));

vi.mock("@/presenters/reads", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  getAllHeyas: () => [],
  getAllRikishi: () => [],
  getRikishi: () => undefined,
}));

function mockUseGame(overrides: MockWorldOverrides | null) {
  const world = overrides ? makeMockWorld(overrides) : null;
  vi.mocked(GameContext.useGame).mockReturnValue(mockGameContext({ state: { world } }));
}

const freshWorld: MockWorldOverrides = { history: [] };

describe("TrendsPage", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    mockTrends = [];
  });

  it("shows an empty state instead of a blank chart before the first completed basho", () => {
    mockTrends = [];
    mockUseGame(freshWorld);
    render(<TrendsPage />);
    expect(screen.getByText("No tournaments recorded yet")).toBeTruthy();
    expect(screen.queryByTestId("responsive-container")).toBeNull();
  });

  it("renders the meta chart once basho history exists", () => {
    mockTrends = [
      { basho: "Hatsu 26", tone: "classic", oshi: 33, yotsu: 34, hybrid: 33, topDrift: [] },
    ];
    mockUseGame({ history: [mockBashoResult({ bashoName: "hatsu", year: 2026 })] });
    render(<TrendsPage />);
    expect(screen.queryByText("No tournaments recorded yet")).toBeNull();
    expect(screen.getByTestId("responsive-container")).toBeTruthy();
  });
});
