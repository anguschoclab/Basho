import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { RikishiDetailDialog } from "@/components/menu/RikishiDetailDialog";
import type { UIRikishi } from "@/presenters/rikishi/types";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children, to, ...props }: { children?: React.ReactNode; to?: string } & Record<string, unknown>) =>
    React.createElement("a", { href: to, ...props }, children),
}));

function makeUIRikishi(id: string, overrides: Partial<UIRikishi> = {}): UIRikishi {
  return {
    id,
    shikona: `Wrestler-${id}`,
    realName: `Wrestler ${id}`,
    heyaId: "h1",
    heyaName: "TestHeya",
    isPlayerOwned: true,
    rank: "maegashira",
    rankLabel: "Maegashira",
    rankLabelJa: "",
    rankNumber: 1,
    division: "makuuchi",
    side: "east",
    age: 25,
    nationality: "Japan",
    origin: "Tokyo",
    height: 180,
    weight: 140,
    record: "8-7",
    careerRecord: "10-5",
    careerWins: 10,
    careerLosses: 5,
    careerAbsences: 0,
    currentBashoWins: 8,
    currentBashoLosses: 7,
    kachiNokori: null,
    isInjured: false,
    condition: 70,
    fatigue: 20,
    powerBand: "average",
    techniqueBand: "average",
    speedBand: "average",
    balanceBand: "average",
    momentum: 0,
    potentialBand: "average",
    consecutiveStrongOzeki: 0,
    consecutiveStrongSekiwake: 0,
    winPercentage: 0.667,
    streak: 3,
    streakLabel: "W3",
    motivation: 60,
    perceivedStats: {
      strength: "B",
      speed: "B",
      technique: "B",
      stamina: "B",
      mental: "B",
      adaptability: "B",
      balance: "B",
      descriptor: "Balanced",
    },
    ...overrides,
  } as UIRikishi;
}

describe("RikishiDetailDialog", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders null when no selectedRikishi", () => {
    const { container } = render(
      <RikishiDetailDialog selectedRikishi={null} onClose={vi.fn()} rosterWithAge={[]} />
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders rikishi shikona and rank", () => {
    const r = makeUIRikishi("r1", { shikona: "TestSumo", rank: "ozeki" });
    render(<RikishiDetailDialog selectedRikishi={r} onClose={vi.fn()} rosterWithAge={[]} />);
    expect(screen.getAllByText("TestSumo").length).toBeGreaterThan(0);
  });

  it("renders sekitori badge for sekitori rank", () => {
    const r = makeUIRikishi("r1", { rank: "ozeki" });
    render(<RikishiDetailDialog selectedRikishi={r} onClose={vi.fn()} rosterWithAge={[]} />);
    expect(screen.getByText("Sekitori")).toBeTruthy();
  });

  it("renders junior badge for non-sekitori rank", () => {
    const r = makeUIRikishi("r1", { rank: "makushita" });
    render(<RikishiDetailDialog selectedRikishi={r} onClose={vi.fn()} rosterWithAge={[]} />);
    expect(screen.getByText("Junior")).toBeTruthy();
  });
});
