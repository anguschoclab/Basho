/**
 * RecapPage.kihaku.test.tsx — tests top-5 kihaku performers section renders.
 * Plan Feature 2 Test-First Protocol item 3.
 */
import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
}));

vi.mock("@/hooks/useRequireWorld", () => ({
  useRequireWorld: () => true,
}));

vi.mock("@/state/game/useGame", () => ({
  useGame: () => ({
    state: {
      world: {
        seed: "test",
        year: 2026,
        week: 1,
        playerHeyaId: "h1",
        heyas: new Map([["h1", { id: "h1", name: "Test Heya" }]]),
        rikishi: new Map([
          [
            "r1",
            { id: "r1", shikona: "Hakuho", heyaId: "h1", isRetired: false, kihakuIsenScore: 85 },
          ],
          [
            "r2",
            { id: "r2", shikona: "Kakuryu", heyaId: "h1", isRetired: false, kihakuIsenScore: 70 },
          ],
        ]),
        activeRikishiIds: ["r1", "r2"],
        narrative: { events: { version: "1.0.0" as const, log: [], dedupe: {} } },
      },
    },
  }),
}));

vi.mock("@/state/stores/gameStore", () => ({
  useGameStore: () => vi.fn(),
}));

vi.mock("@/presenters/projections/recapProjections", () => ({
  selectKeyBouts: () => [],
}));

vi.mock("@/presenters/projections/recapKihakuProjections", () => ({
  selectTopKihakuPerformers: () => [
    {
      rikishiId: "r1",
      shikona: "Hakuho",
      heyaId: "h1",
      heyaName: "Test Heya",
      kihakuIsenScore: 85,
      label: "Blazing Spirit",
    },
    {
      rikishiId: "r2",
      shikona: "Kakuryu",
      heyaId: "h1",
      heyaName: "Test Heya",
      kihakuIsenScore: 70,
      label: "Fierce Determination",
    },
  ],
}));

vi.mock("@/presenters/projections/recapKachiNokoriProjections", () => ({
  selectKachiNokoriLeaders: () => [],
}));

vi.mock("@/presenters/projections/recapExhibitionProjections", () => ({
  selectExhibitionResults: () => [],
}));

vi.mock("@/presenters/format", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  formatRankPosition: vi.fn(),
}));

vi.mock("@/presenters/constants", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  RANK_HIERARCHY: {},
}));

vi.mock("@/presenters/utils", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  EntityCollection: vi.fn(),
}));

vi.mock("@/presenters/selectors", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  selectRetiredRikishi: () => [],
}));

vi.mock("@/presenters/reads", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  compareBanzuke: vi.fn(),
  makeBashoKey: vi.fn(),
  getPlayerHeya: () => ({ id: "h1", name: "Test Heya" }),
  getHeya: () => ({ id: "h1", name: "Test Heya" }),
  getRikishi: () => null,
  getRikishiAnywhere: () => null,
  getHistory: () => [],
  getRikishiMap: () => new Map(),
}));

vi.mock("@/presenters/uiDigest", () => ({
  projectPressConferenceData: () => null,
  projectGovernanceSummary: () => ({
    governanceLog: [],
    unresolvedRulings: [],
    pendingRulings: [],
    summary: { status: "good_standing" },
  }),
  projectBashoResults: () => null,
}));

vi.mock("@/presenters/rikishi", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  projectRikishi: () => null,
}));

vi.mock("@/components/basho/KeyBoutsSection", () => ({
  KeyBoutsSection: () => null,
}));

vi.mock("@/components/media/PressConference", () => ({
  PressConference: () => null,
}));

vi.mock("@/components/ceremony/YokozunaDeliberation", () => ({
  YokozunaDeliberation: () => null,
}));

vi.mock("@/components/ceremony/HoFInductionCeremony", () => ({
  HoFInductionCeremony: () => null,
}));

vi.mock("@/components/ceremony/IntaiCeremony", () => ({
  IntaiCeremony: () => null,
}));

vi.mock("@/components/basho/PlayoffBracket", () => ({
  PlayoffBracket: () => null,
}));

vi.mock("@/components/banzuke/BanzukeReveal", () => ({
  BanzukeReveal: () => null,
}));

vi.mock("@/components/recap/TournamentCeremony", () => ({
  TournamentCeremony: () => null,
}));

vi.mock("@/components/recap/NarrativeSummary", () => ({
  NarrativeSummary: () => null,
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({ children, ...props }: { children?: React.ReactNode } & Record<string, unknown>) => React.createElement("button", props, children),
}));

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

import RecapPage from "@/pages/RecapPage";

describe("RecapPage kihaku performers section", () => {
  afterEach(() => cleanup());

  it("renders kihaku performers section with top-5 performers", () => {
    render(<RecapPage />);
    expect(screen.queryByTestId("kihaku-performers-section")).not.toBeNull();
    expect(screen.queryByTestId("kihaku-performer-0")).not.toBeNull();
    expect(screen.queryByTestId("kihaku-performer-1")).not.toBeNull();
  });

  it("displays performer shikona and score", () => {
    render(<RecapPage />);
    // Score pinned inside the correct performer's row — a rendering that
    // mismatched scores to rikishi would fail here.
    const row = screen.getByTestId("kihaku-performer-0");
    expect(row.textContent).toContain("Hakuho");
    expect(row.textContent).toContain("85");
  });
});
