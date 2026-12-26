/**
 * v7 consolidation — UI behavior pins (strict test-first gate).
 *
 * Each pin asserts the POST-MERGE contract for a UI PR. Tests are RED on
 * pre-merge main and must turn GREEN when the corresponding PR lands.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import type { WorldState } from "@/engine/types/world";

const mockNavigate = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mockNavigate,
  useParams: () => ({}),
  Navigate: () => null,
  Link: ({ children, to, ...props }: { children?: React.ReactNode; to?: string }) =>
    React.createElement("a", { href: to, ...props }, children),
}));

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  AreaChart: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  Area: () => <div />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  Tooltip: () => <div />,
}));

vi.mock("@/state/game/useGame");
vi.mock("@/state/stores/gameStore", () => ({ useGameStore: vi.fn() }));
vi.mock("@/hooks/useRequireWorld", () => ({ useRequireWorld: () => true }));
vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/layout/page-shell/index", () => ({
  PageHeader: ({ title }: { title?: string }) => <div>{title}</div>,
}));

import * as GameContext from "@/state/game/useGame";
import { useGameStore } from "@/state/stores/gameStore";
import { TooltipProvider } from "@/components/ui/tooltip";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import { createHeyaFixture, createWorldFixture, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { assertDefined } from "@tests/helpers/assertions";

const withProviders = (ui: React.ReactElement) => render(<TooltipProvider>{ui}</TooltipProvider>);

function mockUseGame(world: Partial<WorldState> | null) {
  vi.mocked(GameContext.useGame).mockReturnValue({
    state: { world: { runtime: {}, recruitment: {}, economy: {}, ...(world ?? {}) } },
  } as ReturnType<typeof GameContext.useGame>);
}

function mockStore(world: Partial<WorldState> | null) {
  // SEAM: partial selector-driven implementation → full `typeof useGameStore`.
  // BOUNDARY: zustand — the real store is a curried create() hybrid with
  // overloads (selector form, no-arg form) plus statics (getState/setState/
  // subscribe). MISSING SURFACE: everything except the single-selector call
  // shape these components exercise. vi.mocked replaces the module binding
  // entirely, so no statics are reachable in this file by design.
  vi.mocked(useGameStore).mockImplementation(((sel: (s: unknown) => unknown) =>
    sel({
      workerWorld: malformedInput<WorldState | null>(world, "vestigial store slice — components read the canonical UI world via useGame post-WS4"),
      sendCommand: vi.fn(),
    })) as unknown as typeof useGameStore);
  // WS4: presentation components read the canonical UI world via useGame,
  // not the workerWorld sync artifact.
  vi.mocked(GameContext.useGame).mockReturnValue({
    state: { world: { runtime: {}, recruitment: {}, economy: {}, ...(world ?? {}) } },
  } as ReturnType<typeof GameContext.useGame>);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// #975: TrendsWidget — Meta Bias label must reflect world.meta.tone, not a
// hardcoded "Oshi-Strong".
// ---------------------------------------------------------------------------
describe("v7 pin — #975 TrendsWidget dynamic era tone", () => {
  it("renders the real era tone label", async () => {
    const { TrendsWidget } = await import("@/components/dashboard/TrendsWidget");
    mockUseGame({
      history: { ledger: [{ bashoName: "hatsu", year: 2026 }], globalKimariteStats: {} },
      meta: { tone: "explosive", drift: {} },
    } as Partial<WorldState>);
    withProviders(<TrendsWidget />);
    expect(screen.getByText(/Meta Bias:/).textContent).toContain("Explosive");
    expect(screen.getByText(/Meta Bias:/).textContent).not.toContain("Oshi-Strong");
  });
});

// ---------------------------------------------------------------------------
// #995: EventFeed — list must render inside a Radix ScrollArea viewport.
// ---------------------------------------------------------------------------
describe("v7 pin — #995 EventFeed uses ScrollArea", () => {
  it("wraps events in a radix scroll viewport", async () => {
    const { EventFeed } = await import("@/components/dashboard/EventFeed");
    mockStore({
      narrative: {
        events: {
          log: [
            {
              id: "e1",
              type: "BASHO_STATUS",
              year: 2026,
              week: 1,
              phase: "weekly",
              category: "basho",
              importance: "minor",
              scope: "world",
              title: "T1",
              summary: "S1",
            },
          ],
        },
      },
    } as Partial<WorldState>);
    const { container } = render(<EventFeed />);
    expect(container.querySelector("[data-radix-scroll-area-viewport]")).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// #978: RosterList — empty state must use the shared EmptyState component
// (renders title as an h3 heading, not a bespoke <p>).
// ---------------------------------------------------------------------------
describe("v7 pin — #978 RosterList shared EmptyState", () => {
  it("renders 'Dohyo Empty' as a heading via EmptyState", async () => {
    const { RosterList } = await import("@/components/rikishi/RosterList");
    withProviders(<RosterList rikishiList={[]} onRikishiClick={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Dohyo Empty" })).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// #966: StaffPage — empty staff list shows an EmptyState with recruit action.
// ---------------------------------------------------------------------------
describe("v7 pin — #966 StaffPage empty state", () => {
  it("shows 'No Staff Members' empty state when the heya has no staff", async () => {
    const { default: StaffPage } = await import("@/pages/StaffPage");
    const world = createWorldFixture({
      staff: new Map(),
      heyas: new Map([["h1", createHeyaFixture("h1", { name: "Test Heya", staffIds: [] })]]),
      oyakata: new Map(),
      playerHeyaId: "h1",
    });
    mockUseGame(world);
    mockStore(world);
    withProviders(<StaffPage />);
    expect(screen.getByText("No Staff Members")).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// #987: Oyakata directory — cards must be keyboard-activatable; Enter now
// deep-links to the dedicated /oyakata/$id profile route.
// ---------------------------------------------------------------------------
describe("v7 pin — #987 oyakata directory keyboard a11y", () => {
  it("Enter key on an oyakata card navigates to its profile", async () => {
    const { OyakataDirectoryPage } = await import("@/pages/OyakataProfilePage");
    const oyakata = createOyakataFixture("o1", {
      name: "Master One",
      heyaId: "h1",
      archetype: "traditionalist",
      age: 55,
      yearsInCharge: 10,
      traits: { riskTolerance: 0.5, patience: 0.5, pipelineBias: 0.5, starBias: 0.5, recoveryBias: 0.5, identityRigidity: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5, welfareSensitivity: 0.5 },
    });
    const world = createWorldFixture({
      oyakata: new Map([["o1", oyakata]]),
      heyas: new Map([["h1", createHeyaFixture("h1", { name: "Test Heya", oyakataId: "o1" })]]),
      rikishi: new Map(),
      playerHeyaId: "h1",
      year: 2026,
    });
    mockUseGame(world);
    mockStore(world);
    render(<OyakataDirectoryPage />);
    const card = screen.getAllByRole("button").find((el) => el.textContent?.includes("Master One"));
    fireEvent.keyDown(assertDefined(card), { key: "Enter" });
    expect(mockNavigate).toHaveBeenCalledWith({
      to: "/oyakata/$oyakataId",
      params: { oyakataId: "o1" },
    });
  });
});

// ---------------------------------------------------------------------------
// #976: aria-hidden must not cloak live content.
// ---------------------------------------------------------------------------
describe("v7 pin — #976 aria-hidden removed from live content", () => {
  it("DebtSection payoff progress bar is not aria-hidden", async () => {
    const { DebtSection } = await import("@/components/economy/DebtSection");
    const loan = {
      id: "l1",
      type: "bank",
      providerName: "Sumo Bank",
      amount: 1000,
      interestRate: 5,
      dueWeek: 20,
      remainingBalance: 500,
      principal: 1000,
      monthlyPayment: 100,
    };
    const { container } = render(<DebtSection activeLoans={[loan]} />);
    const bar = container.querySelector(".bg-success");
    expect(bar).not.toBeNull();
    expect(bar!.getAttribute("aria-hidden")).not.toBe("true");
  });
});

// ---------------------------------------------------------------------------
// V7-B01: PREPAY_LOAN must be reachable — DebtSection renders a prepay control
// per active loan that invokes the onPrepay callback with the loan id (wired by
// EconomyPage to sendCommand({ type: "PREPAY_LOAN", ... })).
// ---------------------------------------------------------------------------
describe("v7 pin — V7-B01 PREPAY_LOAN reachable", () => {
  it("DebtSection exposes a prepay control per active loan", async () => {
    const { DebtSection } = await import("@/components/economy/DebtSection");
    const loan = {
      id: "l1",
      type: "bank",
      providerName: "Sumo Bank",
      amount: 1000,
      interestRate: 5,
      dueWeek: 20,
      remainingBalance: 500,
      principal: 1000,
      monthlyPayment: 100,
    };
    const onPrepay = vi.fn();
    render(<DebtSection activeLoans={[loan]} onPrepay={onPrepay} />);
    const btn = screen.getByRole("button", { name: /prepay/i });
    fireEvent.click(btn);
    expect(onPrepay).toHaveBeenCalledWith("l1");
  });
});
