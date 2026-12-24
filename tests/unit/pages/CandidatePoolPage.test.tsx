import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import * as GameContext from "@/state/game/useGame";
import CandidatePoolPage from "@/pages/CandidatePoolPage";
import { mockGameContext } from "@tests/helpers/utils/mockGameContext";
import { createWorldFixture, type MockWorldOverrides, createCandidate, createTalentPoolFixture } from "@tests/helpers/utils/factoryCore";
import type { TalentCandidate } from "@/engine/types/talent";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: "/candidates" }),
  Link: ({ children, to, ...props }: { children?: React.ReactNode; to?: string } & Record<string, unknown>) =>
    React.createElement("a", { href: to, ...props }, children),
}));

vi.mock("@/state/game/useGame");

vi.mock("@/state/stores/gameStore", () => ({
  useGameStore: () => ({ sendCommand: vi.fn() }),
}));

vi.mock("@/hooks/use-toast", () => ({
  toast: vi.fn(),
}));

vi.mock("@/engine/generation/CandidatePoolService", () => ({
  listNPCWatchedCandidates: () => mockCandidates,
  getTopSuitor: (_world: unknown, candidateId: string) => {
    const c = mockCandidates.find((cand) => cand.candidateId === candidateId);
    if (!c || c.competingSuitors.length === 0) return undefined;
    const interestOrder = { low: 1, medium: 2, high: 3, all_in: 4 } as const;
    const top = [...c.competingSuitors].sort((x, y) => interestOrder[y.interestBand] - interestOrder[x.interestBand])[0];
    return { heyaId: top.heyaId, interestBand: top.interestBand };
  },
}));

vi.mock("@/engine/core/queries", () => ({
  getPlayerHeya: () => ({ id: "h1", name: "TestHeya", reputation: 50 }),
  getHeya: () => ({ id: "h2", name: "RivalHeya" }),
}));

vi.mock("@/engine/recruitment/perceivedTalent", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  perceivedTalentSeed: (_world: unknown, _heyaId: unknown, c: TalentCandidate) => c.talentSeed,
}));

vi.mock("@/engine/generation/TalentPoolService", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  getCandidateScoutingLevel: (_world: unknown, candidateId: string) => {
    return mockScoutLevels.get(candidateId) ?? 0;
  },
}));

vi.mock("@/presenters/uiDigest", () => ({
  projectEventLogData: () => null,
}));

vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
}));

vi.mock("@/components/layout/page-shell/index", () => ({
  PageHeader: ({ title }: { title?: React.ReactNode }) => React.createElement("div", null, title),
}));

const STORAGE_KEY = "basho_sort_candidate_pool";

let mockCandidates: TalentCandidate[] = [];
const mockScoutLevels = new Map<string, number>();

function makeCandidate(id: string, overrides: Partial<TalentCandidate> & { scoutLevel?: number } = {}): TalentCandidate {
  const { scoutLevel, ...candidateOverrides } = overrides;
  mockScoutLevels.set(id, scoutLevel ?? 50);
  return createCandidate(id, candidateOverrides);
}

function mockUseGame(overrides: MockWorldOverrides | null) {
  // Real worlds carry a candidate pool channel — the page guards on its
  // presence before deriving the watched-candidate list.
  const world = overrides
    ? createWorldFixture({ recruitment: { candidatePool: createTalentPoolFixture() }, ...overrides })
    : null;
  vi.mocked(GameContext.useGame).mockReturnValue(mockGameContext({ state: { world } }));
}

function getRowNames(): string[] {
  const rows = document.querySelectorAll(".flex.items-center.gap-3.py-2");
  return Array.from(rows).map((el) => el.querySelector(".font-medium")?.textContent ?? "");
}

describe("CandidatePoolPage sorting", () => {
  beforeEach(() => {
    localStorage.clear();
    mockCandidates = [
      makeCandidate("c1", {
        name: "Alpha",
        birthYear: 2008,
        talentSeed: 40,
        scoutLevel: 30,
        availabilityState: "available",
        competingSuitors: [{ heyaId: "h2", interestBand: "low", offerType: "standard", deadlineWeek: 10 }],
      }),
      makeCandidate("c2", {
        name: "Bravo",
        birthYear: 2004,
        talentSeed: 85,
        scoutLevel: 80,
        availabilityState: "in_talks",
        competingSuitors: [{ heyaId: "h2", interestBand: "all_in", offerType: "standard", deadlineWeek: 10 }],
      }),
      makeCandidate("c3", {
        name: "Charlie",
        birthYear: 2006,
        talentSeed: 60,
        scoutLevel: 50,
        availabilityState: "available",
        competingSuitors: [{ heyaId: "h2", interestBand: "medium", offerType: "standard", deadlineWeek: 10 }],
      }),
    ];
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("renders a SortMenu control", () => {
    mockUseGame({ playerHeyaId: "h1", year: 2024 });
    render(<CandidatePoolPage />);
    expect(screen.getByRole("combobox")).toBeTruthy();
  });

  it("sorting by name ascending reorders alphabetically", () => {
    mockUseGame({ playerHeyaId: "h1", year: 2024 });
    render(<CandidatePoolPage />);
    const trigger = screen.getByRole("combobox");
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter", charCode: 13 });
    const nameElements = screen.getAllByText("Name");
    fireEvent.click(nameElements[nameElements.length - 1]);
    const order = getRowNames();
    expect(order).toEqual(["Alpha", "Bravo", "Charlie"]);
  });

  it("sorting by age ascending", () => {
    mockUseGame({ playerHeyaId: "h1", year: 2024 });
    render(<CandidatePoolPage />);
    const trigger = screen.getByRole("combobox");
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter", charCode: 13 });
    const elements = screen.getAllByText("Age");
    fireEvent.click(elements[elements.length - 1]);
    const order = getRowNames();
    // asc: 16 (2008), 18 (2006), 20 (2004) → Alpha, Charlie, Bravo
    expect(order).toEqual(["Alpha", "Charlie", "Bravo"]);
  });

  it("sorting by potential ascending", () => {
    mockUseGame({ playerHeyaId: "h1", year: 2024 });
    render(<CandidatePoolPage />);
    const trigger = screen.getByRole("combobox");
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter", charCode: 13 });
    const elements = screen.getAllByText("Potential");
    fireEvent.click(elements[elements.length - 1]);
    const order = getRowNames();
    // asc: 40, 60, 85 → Alpha, Charlie, Bravo
    expect(order).toEqual(["Alpha", "Charlie", "Bravo"]);
  });

  it("persists sort state to localStorage", () => {
    mockUseGame({ playerHeyaId: "h1", year: 2024 });
    render(<CandidatePoolPage />);
    const trigger = screen.getByRole("combobox");
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter", charCode: 13 });
    const elements = screen.getAllByText("Age");
    fireEvent.click(elements[elements.length - 1]);
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.key).toBe("age");
    expect(stored.order).toBe("asc");
  });

  it("restores sort state from localStorage on init", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ key: "age", order: "desc" }));
    mockUseGame({ playerHeyaId: "h1", year: 2024 });
    render(<CandidatePoolPage />);
    const order = getRowNames();
    // desc age: 20, 18, 16 → Bravo, Charlie, Alpha
    expect(order).toEqual(["Bravo", "Charlie", "Alpha"]);
  });
});
