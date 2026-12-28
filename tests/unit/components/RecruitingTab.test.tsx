import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import * as GameContext from "@/state/game/useGame";
import { RecruitingTab } from "@/components/scouting/RecruitingTab";
import { TooltipProvider } from "@/components/ui/tooltip";
import { mockGameContext } from "@tests/helpers/utils/mockGameContext";
import { createHeyaFixture, createWorldFixture, type MockWorldOverrides, createCandidate } from "@tests/helpers/utils/factoryCore";
import type { CandidateDigestEntry } from "@/presenters/projections/boutProjections";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children, to, ...props }: { children?: React.ReactNode; to?: string } & Record<string, unknown>) =>
    React.createElement("a", { href: to, ...props }, children),
}));

vi.mock("@/state/game/useGame");

vi.mock("@/state/stores/gameStore", () => ({
  useGameStore: () => ({ sendCommand: vi.fn() }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@/presenters/uiDigest", () => ({
  projectRecruitmentUIDigest: () => ({ candidates: mockCandidates }),
  resolveRegistryLabel: (_registry: string, value: string) => value,
}));

let mockForeignUsage = 0;
vi.mock("@/engine/utils/citizenshipUtils", () => ({
  getHeyaForeignUsage: () => mockForeignUsage,
}));

vi.mock("@/engine/core/queries", () => ({
  getHeyaRoster: () => [],
  getHeya: () => undefined,
}));

vi.mock("@/engine/bout/archetype", () => ({
  getCombatArchetypeDescription: () => "Test archetype",
}));

vi.mock("@/engine/narrative/descriptorBands", () => ({
  toPotentialBand: (seed: number) => (seed >= 80 ? "elite" : seed >= 60 ? "high" : "moderate"),
}));

vi.mock("@/constants/ui/labels", () => ({
  POTENTIAL_LABELS: { elite: "Elite", high: "High", moderate: "Moderate" },
}));

vi.mock("@/components/recruitment/RecruitSigningDialog", () => ({
  RecruitSigningDialog: () => null,
}));

vi.mock("@/components/scouting/CompareModePanel", () => ({
  CompareModePanel: () => null,
}));

vi.mock("@/components/ui/tooltip-wrap", () => ({
  TooltipWrap: ({ children }: { children?: React.ReactNode }) => React.createElement("span", null, children),
}));

const STORAGE_KEY = "basho_sort_recruiting";

let mockCandidates: CandidateDigestEntry[] = [];

function makeCandidate(id: string, overrides: Partial<CandidateDigestEntry> = {}): CandidateDigestEntry {
  return {
    ...createCandidate(id),
    scoutLevel: 0,
    perceivedSeed: 50,
    scoutInfo: { label: "Unknown", color: "gray", narrative: "" },
    poolType: "high_school",
    ...overrides,
  };
}

function mockUseGame(overrides: MockWorldOverrides | null) {
  const world = overrides ? createWorldFixture(overrides) : null;
  vi.mocked(GameContext.useGame).mockReturnValue(mockGameContext({ state: { world } }));
}

function getCardOrder(): string[] {
  const cards = document.querySelectorAll(".paper.cursor-pointer");
  return Array.from(cards).map((el) => el.querySelector(".font-display")?.textContent ?? "");
}

describe("RecruitingTab sorting", () => {
  beforeEach(() => {
    localStorage.clear();
    mockCandidates = [
      makeCandidate("c1", {
        name: "Alpha",
        age: 16,
        talentSeed: 40,
        perceivedSeed: 40,
        scoutLevel: 30,
        archetype: "oshi",
      }),
      makeCandidate("c2", {
        name: "Bravo",
        age: 20,
        talentSeed: 85,
        perceivedSeed: 85,
        scoutLevel: 80,
        archetype: "yotsu",
      }),
      makeCandidate("c3", {
        name: "Charlie",
        age: 18,
        talentSeed: 60,
        perceivedSeed: 60,
        scoutLevel: 50,
        archetype: "hybrid",
      }),
    ];
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("renders a SortMenu control", () => {
    mockUseGame({
      playerHeyaId: "h1",
      year: 2024,
      heyas: new Map([["h1", createHeyaFixture("h1", { name: "TestHeya", rikishiIds: [] })]]),
    });
    render(
      <TooltipProvider>
        <RecruitingTab playerHeyaId="h1" />
      </TooltipProvider>
    );
    expect(screen.getByRole("combobox")).toBeTruthy();
  });

  it("sorting by name ascending reorders alphabetically", () => {
    mockUseGame({
      playerHeyaId: "h1",
      year: 2024,
      heyas: new Map([["h1", createHeyaFixture("h1", { name: "TestHeya", rikishiIds: [] })]]),
    });
    render(
      <TooltipProvider>
        <RecruitingTab playerHeyaId="h1" />
      </TooltipProvider>
    );
    const trigger = screen.getByRole("combobox");
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter", charCode: 13 });
    // "Name" appears both as trigger value and dropdown option; pick the option (last match)
    const nameElements = screen.getAllByText("Name");
    fireEvent.click(nameElements[nameElements.length - 1]);
    const order = getCardOrder();
    expect(order).toEqual(["Alpha", "Bravo", "Charlie"]);
  });

  it("sorting by age ascending", () => {
    mockUseGame({
      playerHeyaId: "h1",
      year: 2024,
      heyas: new Map([["h1", createHeyaFixture("h1", { name: "TestHeya", rikishiIds: [] })]]),
    });
    render(
      <TooltipProvider>
        <RecruitingTab playerHeyaId="h1" />
      </TooltipProvider>
    );
    const trigger = screen.getByRole("combobox");
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter", charCode: 13 });
    const elements = screen.getAllByText("Age");
    fireEvent.click(elements[elements.length - 1]);
    const order = getCardOrder();
    // asc: 16, 18, 20 → Alpha, Charlie, Bravo
    expect(order).toEqual(["Alpha", "Charlie", "Bravo"]);
  });

  it("sorting by potential ascending", () => {
    mockUseGame({
      playerHeyaId: "h1",
      year: 2024,
      heyas: new Map([["h1", createHeyaFixture("h1", { name: "TestHeya", rikishiIds: [] })]]),
    });
    render(
      <TooltipProvider>
        <RecruitingTab playerHeyaId="h1" />
      </TooltipProvider>
    );
    const trigger = screen.getByRole("combobox");
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter", charCode: 13 });
    const elements = screen.getAllByText("Potential");
    fireEvent.click(elements[elements.length - 1]);
    const order = getCardOrder();
    // asc: 40, 60, 85 → Alpha, Charlie, Bravo
    expect(order).toEqual(["Alpha", "Charlie", "Bravo"]);
  });

  it("sorting by scout level ascending", () => {
    mockUseGame({
      playerHeyaId: "h1",
      year: 2024,
      heyas: new Map([["h1", createHeyaFixture("h1", { name: "TestHeya", rikishiIds: [] })]]),
    });
    render(
      <TooltipProvider>
        <RecruitingTab playerHeyaId="h1" />
      </TooltipProvider>
    );
    const trigger = screen.getByRole("combobox");
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter", charCode: 13 });
    const elements = screen.getAllByText("Scout Level");
    fireEvent.click(elements[elements.length - 1]);
    const order = getCardOrder();
    // asc: 30, 50, 80 → Alpha, Charlie, Bravo
    expect(order).toEqual(["Alpha", "Charlie", "Bravo"]);
  });

  it("persists sort state to localStorage", () => {
    mockUseGame({
      playerHeyaId: "h1",
      year: 2024,
      heyas: new Map([["h1", createHeyaFixture("h1", { name: "TestHeya", rikishiIds: [] })]]),
    });
    render(
      <TooltipProvider>
        <RecruitingTab playerHeyaId="h1" />
      </TooltipProvider>
    );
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
    mockUseGame({
      playerHeyaId: "h1",
      year: 2024,
      heyas: new Map([["h1", createHeyaFixture("h1", { name: "TestHeya", rikishiIds: [] })]]),
    });
    render(
      <TooltipProvider>
        <RecruitingTab playerHeyaId="h1" />
      </TooltipProvider>
    );
    const order = getCardOrder();
    // desc age: 20, 18, 16 → Bravo, Charlie, Alpha
    expect(order).toEqual(["Bravo", "Charlie", "Alpha"]);
  });
});

describe("DF2 — foreign-slot trainee queueing UI honesty", () => {
  beforeEach(() => {
    localStorage.clear();
    mockCandidates = [
      makeCandidate("fx", {
        name: "Foreigner",
        nationality: "Mongolia",
        poolType: "foreign",
        availabilityState: "available",
      }),
    ];
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
    mockForeignUsage = 0;
  });

  it("offer button stays enabled for foreign candidates when the slot is occupied (queueing, not blocking)", () => {
    mockForeignUsage = 1;
    mockUseGame({ playerHeyaId: "h1" });
    render(
      <TooltipProvider>
        <RecruitingTab playerHeyaId="h1" />
      </TooltipProvider>
    );
    const offer = screen.getByRole("button", { name: /^offer$/i });
    expect((offer as HTMLButtonElement).disabled).toBe(false);
  });

  it("quota row previews the trainee-queue reality instead of implying a hard block", () => {
    mockForeignUsage = 1;
    mockUseGame({ playerHeyaId: "h1" });
    render(
      <TooltipProvider>
        <RecruitingTab playerHeyaId="h1" />
      </TooltipProvider>
    );
    expect(screen.getByText(/new signings join as trainees/i)).toBeTruthy();
    expect(screen.queryByText(/stable is at its foreign limit/i)).toBeNull();
  });
});
