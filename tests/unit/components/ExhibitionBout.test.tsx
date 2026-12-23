import { mockBoutResult } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ExhibitionBout } from "@/components/onboarding/ExhibitionBout";
import { resolveBout } from "@/engine/bout/boutResolver";
import { createEmptyImpact } from "@/engine/core/StateImpact";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

// Mock GameContext
const mockUseGame = vi.fn();
vi.mock("@/state/game/useGame", () => ({
  useGame: () => mockUseGame(),
}));

// Mock boutResolver — use vi.fn() so we can change behavior per-test
vi.mock("@/engine/bout/boutResolver", () => ({
  resolveBout: vi.fn(() => ({
    result: {
      boutId: "exhibition-bout-001",
      winner: "east",
      winnerRikishiId: "r-1",
      loserRikishiId: "r-2",
      kimarite: "yorikiri",
      kimariteName: "Yorikiri",
      stance: "push-dominant",
      tachiaiWinner: "east",
      duration: 10,
      upset: false,
      kenshoEnvelopes: 0,
      momentumScore: 0,
      inBoutInjury: null,
      isTimeout: false,
      log: [],
      pbpLines: [
        { id: "l1", phase: "tachiai", text: "The bout begins." },
        { id: "l2", phase: "finish", text: "East wins!" },
      ],
    },
  })),
}));

// Mock PbpLineText
vi.mock("@/components/basho/PbpLineText", () => ({
  PbpLineText: ({ text }: { text: string }) => <span>{text}</span>,
}));

// Mock KimariteTag
vi.mock("@/components/ui/KimariteTag", () => ({
  KimariteTag: ({ kimariteName }: { kimariteId: string; kimariteName?: string }) => (
    <span data-testid="kimarite-tag">{kimariteName}</span>
  ),
}));

// Mock MentorOverlay
vi.mock("@/components/onboarding/MentorOverlay", () => ({
  MentorOverlay: () => null,
}));

// Mock getKimarite for KimariteTag (in case it's not mocked above)
vi.mock("@/presenters/uiDigest", () => ({
  getKimarite: (id: string) => {
    if (id === "yorikiri") {
      return {
        id: "yorikiri",
        name: "Yorikiri",
        nameJa: "寄り切り",
        description: "Frontal force-out.",
        rarity: "common",
      };
    }
    return undefined;
  },
  formatStance: () => "Push",
}));

function renderWithProvider(ui: React.ReactElement) {
  return render(<TooltipProvider>{ui}</TooltipProvider>);
}

const mockRikishi = (id: string, shikona: string) => ({
  id,
  shikona,
  name: shikona,
  rank: "Yokozuna",
  division: "makuuchi",
});

const mockWorld = {
  year: 2025,
  rikishi: new Map([
    ["r-1", mockRikishi("r-1", "East Wrestler")],
    ["r-2", mockRikishi("r-2", "West Wrestler")],
  ]),
  history: { ledger: [], globalKimariteStats: {} },
};

const mockGameApi = {
  state: { world: mockWorld },
  setTutorialFlag: vi.fn(),
  finishExhibition: vi.fn(),
};

describe("ExhibitionBout", () => {
  it("renders preparing message when no world", () => {
    mockUseGame.mockReturnValue({
      state: { world: null },
      setTutorialFlag: vi.fn(),
      finishExhibition: vi.fn(),
    });
    renderWithProvider(<ExhibitionBout onComplete={vi.fn()} />);
    expect(screen.getByText("Preparing exhibition bout...")).toBeTruthy();
  });

  it("renders Live Bout Preview header with world", () => {
    mockUseGame.mockReturnValue(mockGameApi);
    renderWithProvider(<ExhibitionBout onComplete={vi.fn()} />);
    expect(screen.getByText("Live Bout Preview")).toBeTruthy();
  });

  it("clicking Next increments revealed count", () => {
    mockUseGame.mockReturnValue(mockGameApi);
    renderWithProvider(<ExhibitionBout onComplete={vi.fn()} />);
    expect(screen.getByText("0/2 actions")).toBeTruthy();
    fireEvent.click(screen.getByText("Next"));
    expect(screen.getByText("1/2 actions")).toBeTruthy();
  });

  it("shows Begin My Career button after full reveal", () => {
    mockUseGame.mockReturnValue(mockGameApi);
    renderWithProvider(<ExhibitionBout onComplete={vi.fn()} />);
    // Click Next twice to reveal all lines
    fireEvent.click(screen.getByText("Next"));
    fireEvent.click(screen.getByText("Next"));
    expect(screen.getByText("Begin My Career")).toBeTruthy();
  });

  it("shows Your Role as Oyakata card after full reveal", () => {
    mockUseGame.mockReturnValue(mockGameApi);
    renderWithProvider(<ExhibitionBout onComplete={vi.fn()} />);
    fireEvent.click(screen.getByText("Next"));
    fireEvent.click(screen.getByText("Next"));
    expect(screen.getByText(/Your Role as Oyakata/i)).toBeTruthy();
  });

  it("Begin My Career calls finishExhibition, onComplete fires after world update", () => {
    const onComplete = vi.fn();
    const worldWithTutorial = {
      ...mockWorld,
      tutorialState: { completed: false, currentStep: "EXHIBITION_INTRO", flags: {} },
    };
    let currentWorld = worldWithTutorial;
    const finishExhibitionFn = vi.fn(() => {
      currentWorld = {
        ...currentWorld,
        tutorialState: { ...currentWorld.tutorialState, completed: true, currentStep: "DONE" },
      };
      mockUseGame.mockReturnValue({
        ...mockGameApi,
        state: { world: currentWorld },
        finishExhibition: finishExhibitionFn,
      });
    });
    mockUseGame.mockReturnValue({
      ...mockGameApi,
      state: { world: currentWorld },
      finishExhibition: finishExhibitionFn,
    });
    const { rerender } = renderWithProvider(<ExhibitionBout onComplete={onComplete} />);
    fireEvent.click(screen.getByText("Next"));
    fireEvent.click(screen.getByText("Next"));
    fireEvent.click(screen.getByText("Begin My Career"));
    expect(finishExhibitionFn).toHaveBeenCalledWith("finishedExhibition", "FIRST_BASHO_STARTED");
    // Simulate WORLD_UPDATED re-render with completed=true
    rerender(
      <TooltipProvider>
        <ExhibitionBout onComplete={onComplete} />
      </TooltipProvider>
    );
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("result banner uses KimariteTag", () => {
    mockUseGame.mockReturnValue(mockGameApi);
    renderWithProvider(<ExhibitionBout onComplete={vi.fn()} />);
    fireEvent.click(screen.getByText("Next"));
    fireEvent.click(screen.getByText("Next"));
    expect(screen.getByTestId("kimarite-tag")).toBeTruthy();
  });
});

describe("ExhibitionBout — error paths", () => {
  const mockRikishi = (id: string, shikona: string, division = "makuuchi") => ({
    id,
    shikona,
    name: shikona,
    rank: "Yokozuna",
    division,
  });

  const mockWorld = {
    year: 2025,
    rikishi: new Map([
      ["r-1", mockRikishi("r-1", "East Wrestler")],
      ["r-2", mockRikishi("r-2", "West Wrestler")],
    ]),
  };

  const mockGameApi = {
    state: { world: mockWorld },
    setTutorialFlag: vi.fn(),
    finishExhibition: vi.fn(),
  };

  beforeEach(() => {
    // Reset to default valid implementation
    vi.mocked(resolveBout).mockReturnValue({
      result: mockBoutResult({
        boutId: "exhibition-bout-001",
        winner: "east",
        winnerRikishiId: "r-1",
        loserRikishiId: "r-2",
        kimarite: "yorikiri",
        kimariteName: "Yorikiri",
        stance: "push-dominant",
        tachiaiWinner: "east",
        duration: 10,
        upset: false,
        kenshoEnvelopes: 0,
        momentumScore: 0,
        inBoutInjury: null,
        isTimeout: false,
        log: [],
        pbpLines: [
          { id: "l1", phase: "tachiai", text: "The bout begins." },
          { id: "l2", phase: "finish", text: "East wins!" },
        ],
      }),
      impact: createEmptyImpact({ source: "exhibition-test" }),
    });
  });

  it("resolveBout throws → fallback renders 'Preparing exhibition bout...'", () => {
    vi.mocked(resolveBout).mockImplementation(() => {
      throw new Error("physics failed");
    });
    mockUseGame.mockReturnValue(mockGameApi);
    renderWithProvider(<ExhibitionBout onComplete={vi.fn()} />);
    expect(screen.getByText("Preparing exhibition bout...")).toBeTruthy();
    expect(screen.queryByText("Live Bout Preview")).toBeNull();
  });

  it("resolveBout throws → error surfaces to console for CI diagnosability", () => {
    // The silent catch turned a resolution crash into a permanently stalled
    // wizard with zero diagnostic output — five opaque smoke failures on
    // origin/main. The catch must at least surface the error to the console
    // (Playwright captures console output in traces).
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      vi.mocked(resolveBout).mockImplementation(() => {
        throw new Error("physics failed");
      });
      mockUseGame.mockReturnValue(mockGameApi);
      renderWithProvider(<ExhibitionBout onComplete={vi.fn()} />);
      const surfaced = errorSpy.mock.calls
        .flat()
        .some((a) => typeof a === "string" && a.includes("[exhibition]"));
      expect(surfaced).toBe(true);
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("resolveBout returns { result: null } → fallback renders", () => {
    vi.mocked(resolveBout).mockReturnValue(
      malformedInput<ReturnType<typeof resolveBout>>(
        { result: null },
        "component must fall back gracefully when the resolver yields a null result"
      )
    );
    mockUseGame.mockReturnValue(mockGameApi);
    renderWithProvider(<ExhibitionBout onComplete={vi.fn()} />);
    expect(screen.getByText("Preparing exhibition bout...")).toBeTruthy();
  });

  it("resolveBout returns undefined → fallback renders", () => {
    vi.mocked(resolveBout).mockReturnValue(
      malformedInput<ReturnType<typeof resolveBout>>(undefined, "component must fall back gracefully when the resolver yields nothing")
    );
    mockUseGame.mockReturnValue(mockGameApi);
    renderWithProvider(<ExhibitionBout onComplete={vi.fn()} />);
    expect(screen.getByText("Preparing exhibition bout...")).toBeTruthy();
  });

  it("world with only jonokuchi rikishi → fallback pair used, bout renders", () => {
    const jonokuchiWorld = {
      year: 2025,
      rikishi: new Map([
        ["r-1", mockRikishi("r-1", "East Wrestler", "jonokuchi")],
        ["r-2", mockRikishi("r-2", "West Wrestler", "jonokuchi")],
      ]),
    };
    mockUseGame.mockReturnValue({
      state: { world: jonokuchiWorld },
      setTutorialFlag: vi.fn(),
      finishExhibition: vi.fn(),
    });
    renderWithProvider(<ExhibitionBout onComplete={vi.fn()} />);
    // pickExhibitionPair falls back to any 2 rikishi, so bout should render
    expect(screen.getByText("Live Bout Preview")).toBeTruthy();
  });

  it("world with only 1 rikishi → fallback renders 'Preparing exhibition bout...'", () => {
    const singleRikishiWorld = {
      year: 2025,
      rikishi: new Map([["r-1", mockRikishi("r-1", "Lonely Wrestler")]]),
    };
    mockUseGame.mockReturnValue({
      state: { world: singleRikishiWorld },
      setTutorialFlag: vi.fn(),
      finishExhibition: vi.fn(),
    });
    renderWithProvider(<ExhibitionBout onComplete={vi.fn()} />);
    expect(screen.getByText("Preparing exhibition bout...")).toBeTruthy();
  });

  it("onComplete not called on error path", () => {
    vi.mocked(resolveBout).mockImplementation(() => {
      throw new Error("physics failed");
    });
    const onComplete = vi.fn();
    mockUseGame.mockReturnValue(mockGameApi);
    renderWithProvider(<ExhibitionBout onComplete={onComplete} />);
    // Fallback renders — no buttons to click, onComplete should never fire
    expect(screen.getByText("Preparing exhibition bout...")).toBeTruthy();
    expect(onComplete).not.toHaveBeenCalled();
  });
});
