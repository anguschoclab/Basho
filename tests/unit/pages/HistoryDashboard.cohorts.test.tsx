/**
 * HistoryDashboard.cohorts.test.tsx — tests cohort view renders.
 * Plan Feature 5 Test-First Protocol item 3.
 */
import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import type { WorldState } from "@/engine/types/world";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
}));

vi.mock("@/state/game/useGame", () => ({
  useGame: () => ({
    state: {
      world: {
        seed: "test",
        year: 2026,
        playerHeyaId: "h1",
        heyas: new Map(),
        rikishi: new Map(),
        activeRikishiIds: [],
        history: { ledger: [], records: {} },
      },
    },
  }),
}));

vi.mock("@/presenters/selectors", () => ({
  selectRetiredRikishi: () => [],
  selectWorldRecords: (world: WorldState) => world.history?.records,
}));

vi.mock("@/presenters/reads", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  getAllHeyas: () => [],
}));

vi.mock("@/presenters/projections/historyCohortProjections", () => ({
  selectCohortSummaries: () => [
    {
      cohortId: "2025-hatsu",
      totalMembers: 3,
      activeMembers: 2,
      retiredMembers: 1,
      sekitoriCount: 1,
      totalYusho: 0,
      topProspects: [{ rikishiId: "r1", shikona: "TopRiki", rank: "makuuchi", isRetired: false }],
    },
  ],
}));

vi.mock("@/components/ui/EmptyState", () => ({
  EmptyState: () => React.createElement("div", null, "Empty"),
}));

vi.mock("@/components/ui/card", () => ({
  Card: ({ children, ...props }: { children?: React.ReactNode } & Record<string, unknown>) => React.createElement("div", props, children),
  CardContent: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
  CardHeader: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
  CardTitle: ({ children, ...props }: { children?: React.ReactNode } & Record<string, unknown>) => React.createElement("div", props, children),
}));

vi.mock("@/components/ui/badge", () => ({
  Badge: ({ children, ...props }: { children?: React.ReactNode } & Record<string, unknown>) => React.createElement("span", props, children),
}));

vi.mock("@/components/ui/tabs", () => ({
  Tabs: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
  TabsContent: ({ children, value }: { children?: React.ReactNode; value?: unknown }) =>
    value === "cohorts"
      ? React.createElement("div", { "data-testid": `tab-${value}` }, children)
      : null,
  TabsList: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
  TabsTrigger: ({ children, value }: { children?: React.ReactNode; value?: unknown }) =>
    React.createElement("button", { "data-testid": `trigger-${String(value)}` }, children),
}));

vi.mock("@/components/ui/SortMenu", () => ({
  SortMenu: () => null,
}));

vi.mock("@/components/layout/page-shell/index", () => ({
  PageHeader: () => null,
  StatCard: () => null,
  ListCard: () => null,
  SectionHeader: () => null,
}));

import { HistoryDashboard } from "@/pages/HistoryDashboard";

describe("HistoryDashboard cohorts tab", () => {
  afterEach(() => cleanup());

  it("renders cohorts tab with cohort data", () => {
    render(<HistoryDashboard />);
    expect(screen.queryByTestId("cohorts-tab")).not.toBeNull();
    expect(screen.queryByTestId("cohort-2025-hatsu")).not.toBeNull();
  });

  it("displays cohort member counts", () => {
    render(<HistoryDashboard />);
    expect(screen.getByTestId("cohort-2025-hatsu").textContent).toContain("3");
  });

  it("renders top prospects", () => {
    render(<HistoryDashboard />);
    expect(screen.getByTestId("cohort-2025-hatsu").textContent).toContain("TopRiki");
  });
});
