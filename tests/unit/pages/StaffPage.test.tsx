import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import * as GameContext from "@/state/game/useGame";
import StaffPage from "@/pages/StaffPage";
import { mockGameContext } from "@tests/helpers/utils/mockGameContext";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createWorldFixture as makeMockWorld, type MockWorldOverrides } from "@tests/helpers/utils/factoryCore";
import type { Staff } from "@/engine/types/staff";

vi.mock("@/state/game/useGame");

const mockSendCommand = vi.fn();
vi.mock("@/state/stores/gameStore", () => ({
  useGameStore: (sel: (s: { sendCommand: typeof mockSendCommand }) => unknown) =>
    sel({ sendCommand: mockSendCommand }),
}));

vi.mock("@/hooks/useRequireWorld", () => ({
  useRequireWorld: () => true,
}));

vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
}));

vi.mock("@/components/layout/page-shell/index", () => ({
  PageHeader: ({ title }: { title?: React.ReactNode }) => React.createElement("div", null, title),
}));

vi.mock("@/components/ui/tooltip-wrap", () => ({
  TooltipWrap: ({ children, ...rest }: { children?: React.ReactNode } & Record<string, unknown>) => React.createElement("div", rest, children),
}));

vi.mock("@/components/ui/alert-dialog", () => ({
  AlertDialog: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
  AlertDialogTrigger: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
  AlertDialogContent: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
  AlertDialogHeader: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
  AlertDialogFooter: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
  AlertDialogTitle: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
  AlertDialogDescription: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
  AlertDialogAction: ({ children, onClick }: { children?: React.ReactNode; onClick?: (...args: unknown[]) => void }) =>
    React.createElement("button", { onClick }, children),
  AlertDialogCancel: ({ children }: { children?: React.ReactNode }) => React.createElement("button", null, children),
}));

vi.mock("@/components/ui/dialog", async () => {
  const React = await import("react");
  const DialogCtx = React.createContext<{
    open: boolean;
    onOpenChange?: (open: boolean) => void;
  }>({ open: false });
  return {
    Dialog: ({ children, open, onOpenChange }: { children?: React.ReactNode; open?: boolean; onOpenChange?: (...args: unknown[]) => void }) =>
      React.createElement(DialogCtx.Provider, { value: { open: !!open, onOpenChange } }, children),
    DialogTrigger: ({ children }: { children?: React.ReactNode }) => {
      const ctx = React.useContext(DialogCtx);
      return React.isValidElement(children)
        ? React.cloneElement(children as React.ReactElement<{ onClick?: () => void }>, {
            onClick: () => ctx.onOpenChange?.(true),
          })
        : React.createElement("div", null, children);
    },
    DialogContent: ({ children }: { children?: React.ReactNode }) => {
      const ctx = React.useContext(DialogCtx);
      return ctx.open ? React.createElement("div", null, children) : null;
    },
    DialogHeader: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
    DialogFooter: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
    DialogTitle: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
    DialogDescription: ({ children }: { children?: React.ReactNode }) => React.createElement("div", null, children),
  };
});

const mockToast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => mockToast.success(...args),
    error: (...args: unknown[]) => mockToast.error(...args),
    info: (...args: unknown[]) => mockToast.info(...args),
  },
}));

vi.mock("@/presenters/reads", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  getStaffMember: (_world: unknown, id: string) => mockStaff.find((s) => s.id === id),
}));

const mockGetPlayerHeya = vi.fn(() => ({
  id: "h1",
  name: "TestHeya",
  staffIds: mockStaff.map((s) => s.id) as string[],
  funds: 10_000_000,
}));

vi.mock("@/engine/core/queries", () => ({
  getPlayerHeya: () => mockGetPlayerHeya(),
}));

vi.mock("@/engine/narrative/descriptorBands", () => ({
  toFatigueBand: (v: number) => (v > 75 ? "exhausted" : "fresh"),
  toScandalBand: (v: number) => (v > 50 ? "elevated" : "clean"),
}));

vi.mock("@/constants/ui/labels", () => ({
  FATIGUE_LABELS: { fresh: "Fresh", exhausted: "Exhausted" },
  SCANDAL_LABELS: { clean: "Clean", elevated: "Elevated" },
}));

const STORAGE_KEY = "basho_sort_staff";

let mockStaff: Staff[] = [];

function makeStaff(id: string, overrides: Partial<Staff> = {}): Staff {
  return MockFactory.createStaff(id, {
    role: "assistant_oyakata",
    competenceBands: { primary: "strong" },
    reputationBand: "respected",
    loyaltyBand: "devoted",
    yearsAtBeya: 5,
    fatigue: 20,
    scandalExposure: 10,
    ...overrides,
  });
}

function mockUseGame(overrides: MockWorldOverrides | null) {
  const world = overrides ? makeMockWorld(overrides) : null;
  vi.mocked(GameContext.useGame).mockReturnValue(mockGameContext({ state: { world } }));
}

function getCardNames(): string[] {
  const titles = document.querySelectorAll(".text-lg");
  return Array.from(titles)
    .map((el) => el.textContent ?? "")
    .filter((t) => t === "Alpha" || t === "Bravo" || t === "Charlie");
}

describe("StaffPage sorting", () => {
  beforeEach(() => {
    localStorage.clear();
    mockStaff = [
      makeStaff("s1", {
        name: "Charlie",
        role: "scout",
        competenceBands: { primary: "feeble" },
        yearsAtBeya: 2,
      }),
      makeStaff("s2", {
        name: "Alpha",
        role: "medical_staff",
        competenceBands: { primary: "dominant" },
        yearsAtBeya: 10,
      }),
      makeStaff("s3", {
        name: "Bravo",
        role: "technique_coach",
        competenceBands: { primary: "great" },
        yearsAtBeya: 5,
      }),
    ];
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("renders a SortMenu control", () => {
    mockUseGame({ playerHeyaId: "h1" });
    render(<StaffPage />);
    expect(screen.getByRole("combobox")).toBeTruthy();
  });

  it("sorting by name ascending reorders alphabetically", () => {
    mockUseGame({ playerHeyaId: "h1" });
    render(<StaffPage />);
    const trigger = screen.getByRole("combobox");
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter", charCode: 13 });
    const elements = screen.getAllByText("Name");
    fireEvent.click(elements[elements.length - 1]);
    const order = getCardNames();
    expect(order).toEqual(["Alpha", "Bravo", "Charlie"]);
  });

  it("sorting by tenure ascending", () => {
    mockUseGame({ playerHeyaId: "h1" });
    render(<StaffPage />);
    const trigger = screen.getByRole("combobox");
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter", charCode: 13 });
    const elements = screen.getAllByText("Tenure");
    fireEvent.click(elements[elements.length - 1]);
    const order = getCardNames();
    // asc: 2, 5, 10 → Charlie, Bravo, Alpha
    expect(order).toEqual(["Charlie", "Bravo", "Alpha"]);
  });

  it("persists sort state to localStorage", () => {
    mockUseGame({ playerHeyaId: "h1" });
    render(<StaffPage />);
    const trigger = screen.getByRole("combobox");
    fireEvent.keyDown(trigger, { key: "Enter", code: "Enter", charCode: 13 });
    const elements = screen.getAllByText("Tenure");
    act(() => {
      fireEvent.click(elements[elements.length - 1]);
    });
    const raw = localStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    const stored = JSON.parse(raw!);
    expect(stored.key).toBe("tenure");
    expect(stored.order).toBe("asc");
  });

  it("restores sort state from localStorage on init", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ key: "name", order: "desc" }));
    mockUseGame({ playerHeyaId: "h1" });
    render(<StaffPage />);
    const order = getCardNames();
    // desc name: Charlie, Bravo, Alpha
    expect(order).toEqual(["Charlie", "Bravo", "Alpha"]);
  });
});

// ── V17-F17 — hire must be gated on STAFF_HIRE_COST affordability ────────────
describe("StaffPage hire affordability", () => {
  beforeEach(() => {
    mockStaff = [makeStaff("s1", { name: "Existing" })];
    mockGetPlayerHeya.mockReturnValue({
      id: "h1",
      name: "TestHeya",
      staffIds: ["s1"],
      funds: 0,
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    mockStaff = [];
  });

  it("blocks hire and warns when funds < STAFF_HIRE_COST", async () => {
    const { STAFF_HIRE_COST } = await import("@/constants/engine/economy");
    expect(STAFF_HIRE_COST).toBeGreaterThan(0);
    mockUseGame({ playerHeyaId: "h1" });
    render(<StaffPage />);

    // Open the recruit dialog via its always-visible trigger.
    fireEvent.click(screen.getByLabelText("Recruit Specialist"));
    const hireButton = await screen.findByText(/Confirm Hire/);
    fireEvent.click(hireButton);

    // The page must not dispatch the command nor claim success — the worker
    // would reject the hire anyway, but the UI must not lie about it.
    expect(mockSendCommand).not.toHaveBeenCalled();
    expect(mockToast.success).not.toHaveBeenCalled();
    expect(mockToast.error).toHaveBeenCalledTimes(1);
  });
});
