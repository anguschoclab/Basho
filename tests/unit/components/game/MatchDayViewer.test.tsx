import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MatchDayViewer } from "@/components/basho/MatchDayViewer";
import { buildBoutPreviewUI } from "@/presenters/uiDigest";
import type { WorldState } from "@/engine/types/world";
import type { BoutMatchUI } from "@/presenters/types";
import type { BoutPreviewUI } from "@/presenters/projections/boutPreviewUI";
import { mockUIRikishi } from "@tests/helpers/uiTestHelpers";
import { makeBoutResult } from "@tests/helpers/boutTestHelpers";
import { makeMockWorld } from "@tests/unit/engine/utils";
import type { MockWorldOverrides } from "@tests/helpers/utils/MockFactory";

vi.mock("@/presenters/uiDigest", () => ({
  compareRanks: vi.fn(() => 0),
  buildBoutPreviewUI: vi.fn(() => null),
}));

vi.mock("@/presenters/format", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  toRankPosition: vi.fn((args: { rank: string; side: string; rankNumber?: number }) => ({
    rank: args.rank,
    side: args.side,
    rankNumber: args.rankNumber,
  })),
}));

vi.mock("@/components/basho/BoutPreMatchOverlay", () => ({
  BoutPreMatchOverlay: ({ onBegin, onDismiss }: { onBegin: () => void; onDismiss: () => void }) => (
    <div data-testid="prematch-overlay">
      <button onClick={onBegin}>Begin</button>
      <button onClick={onDismiss}>Dismiss</button>
    </div>
  ),
}));

vi.mock("@/components/avatar/SumoAvatar", () => ({
  SumoAvatar: () => null,
}));

vi.mock("@/components/bookmark/BookmarkButton", () => ({
  BookmarkButton: () => null,
}));

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

function makeWorld(overrides: MockWorldOverrides = {}): WorldState {
  return makeMockWorld({ year: 2026, week: 5, ...overrides });
}

function makeMatch(overrides: Partial<BoutMatchUI> = {}): BoutMatchUI {
  return {
    boutId: "bout-1",
    day: 1,
    eastRikishiId: "r1",
    westRikishiId: "r2",
    eastRikishi: {
      id: "r1",
      shikona: "East Rikishi",
      rank: "maegashira",
      division: "makuuchi",
      condition: 90,
      avatarConfig: { hairstyle: "topknot", bodyType: "heavy" },
    },
    westRikishi: {
      id: "r2",
      shikona: "West Rikishi",
      rank: "maegashira",
      division: "makuuchi",
      condition: 90,
      avatarConfig: { hairstyle: "topknot", bodyType: "heavy" },
    },
    isPlayerBout: false,
    h2h: { wins: 0, losses: 0 },
    rivalry: null,
    heatBand: "cold",
    h2hCommentary: "",
    ...overrides,
  } as BoutMatchUI;
}

const previewFixture: BoutPreviewUI = {
  boutId: "bout-1",
  day: 1,
  eastRikishi: mockUIRikishi("r1", "East Rikishi"),
  westRikishi: mockUIRikishi("r2", "West Rikishi"),
  h2hReport: { aId: "r1", aWins: 0, bId: "r2", bWins: 0, totalMeetings: 0, recentMeetings: [] },
  rivalryHeat: 0,
};

describe("MatchDayViewer", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders without crashing with empty matches", () => {
    const world = makeWorld();
    render(<MatchDayViewer matches={[]} world={world} />);
    expect(screen.getByText(/no matches scheduled/i)).toBeTruthy();
  });

  it("renders match cards when matches are provided", () => {
    const world = makeWorld();
    const match = makeMatch();
    render(<MatchDayViewer matches={[match]} world={world} />);
    expect(screen.getByText("East Rikishi")).toBeTruthy();
    expect(screen.getByText("West Rikishi")).toBeTruthy();
  });

  it("sorts player bouts first, then by rivalry heat, then pending before played", () => {
    const world = makeWorld();
    const namedMatch = (
      boutId: string,
      eastId: string,
      eastName: string,
      westId: string,
      overrides: Partial<BoutMatchUI> = {}
    ) =>
      makeMatch({
        boutId,
        eastRikishiId: eastId,
        westRikishiId: westId,
        eastRikishi: mockUIRikishi(eastId, eastName, {
          rank: "maegashira",
          side: "east",
          rankNumber: 1,
          condition: 90,
        }),
        westRikishi: mockUIRikishi(westId, `${eastName}West`, {
          rank: "maegashira",
          side: "west",
          rankNumber: 1,
          condition: 90,
        }),
        ...overrides,
      });
    const played = namedMatch("played", "played-east", "PlayedEast", "played-west", {
      result: makeBoutResult({ winner: "east" }),
    });
    const plainPending = namedMatch("plain", "plain-east", "PlainPendingEast", "plain-west");
    const heated = namedMatch("heated", "heated-east", "HeatedEast", "heated-west", {
      rivalry: {
      key: "heated-east::heated-west",
      aId: "heated-east",
      bId: "heated-west",
      heat: 80,
      meetings: 5,
      lastMetWeek: 9,
      aWins: 2,
      bWins: 3,
      closeness: 60,
      spite: 40,
      tone: "public_hype",
      triggers: {},
      sameHeya: false,
    },
    });
    const player = namedMatch("player", "player-east", "PlayerEast", "player-west", {
      isPlayerBout: true,
    });

    const { container } = render(
      <MatchDayViewer matches={[played, plainPending, heated, player]} world={world} />
    );

    const cards = Array.from(container.querySelectorAll(".bout-card"));
    expect(cards).toHaveLength(4);
    expect(cards.map((card) => card.textContent)).toEqual([
      expect.stringContaining("PlayerEast"),
      expect.stringContaining("HeatedEast"),
      expect.stringContaining("PlainPendingEast"),
      expect.stringContaining("PlayedEast"),
    ]);
    expect(screen.getByText("1/4")).toBeTruthy();
  });

  it("shows scout hint for player bouts when the opponent is scouted", () => {
    const match = makeMatch({ isPlayerBout: true });
    const world = makeWorld({
      recruitment: {
        playerKnowledge: {
          scouting: {
            r2: {
            rikishiId: "r2",
            publicInfo: {
              id: "r2",
              shikona: "Opponent",
              rank: "maegashira",
              height: 180,
              weight: 140,
              archetype: "pusher",
            },
            isOwned: false,
            timesObserved: 3,
            lastObservedWeek: 1,
            scoutingInvestment: "standard",
            scoutingLevel: 3,
            attributes: { power: 50, speed: 50, balance: 50, technique: 50, aggression: 50, experience: 50 },
          },
        },
        },
      },
      economy: {},
    });
    // West rikishi is the non-player-owned opponent.
    (match.westRikishi as { isPlayerOwned?: boolean }).isPlayerOwned = false;
    render(<MatchDayViewer matches={[match]} world={world} onTacticChange={vi.fn()} />);
    expect(screen.getByText(/Scouting: likely pusher fighter/)).toBeTruthy();
  });

  it("does not show scout hint for non-player bouts", () => {
    const match = makeMatch({ isPlayerBout: false });
    const world = makeWorld({
      recruitment: {
        playerKnowledge: {
          scouting: {
            r2: {
            rikishiId: "r2",
            publicInfo: {
              id: "r2",
              shikona: "Opponent",
              rank: "maegashira",
              height: 180,
              weight: 140,
              archetype: "pusher",
            },
            isOwned: false,
            timesObserved: 3,
            lastObservedWeek: 1,
            scoutingInvestment: "standard",
            scoutingLevel: 3,
            attributes: { power: 50, speed: 50, balance: 50, technique: 50, aggression: 50, experience: 50 },
          },
        },
        },
      },
      economy: {},
    });
    render(<MatchDayViewer matches={[match]} world={world} onTacticChange={vi.fn()} />);
    expect(screen.queryByText(/Scouting:/)).toBeNull();
  });

  it("opens the pre-match overlay when a pending player bout is confirmed", () => {
    vi.mocked(buildBoutPreviewUI).mockReturnValue(previewFixture);
    const match = makeMatch({ isPlayerBout: true });
    const world = makeWorld();
    render(
      <MatchDayViewer
        matches={[match]}
        world={world}
        onTacticChange={vi.fn()}
        onBoutClick={vi.fn()}
      />
    );
    fireEvent.click(screen.getByText(/Confirm & Sim Bout/));
    expect(buildBoutPreviewUI).toHaveBeenCalledWith("bout-1", world);
    expect(screen.getByTestId("prematch-overlay")).toBeTruthy();
  });

  it("dismisses the overlay without starting the bout", () => {
    vi.mocked(buildBoutPreviewUI).mockReturnValue(previewFixture);
    const onBoutClick = vi.fn();
    const match = makeMatch({ isPlayerBout: true });
    render(
      <MatchDayViewer
        matches={[match]}
        world={makeWorld()}
        onTacticChange={vi.fn()}
        onBoutClick={onBoutClick}
      />
    );
    fireEvent.click(screen.getByText(/Confirm & Sim Bout/));
    fireEvent.click(screen.getByText("Dismiss"));
    expect(screen.queryByTestId("prematch-overlay")).toBeNull();
    expect(onBoutClick).not.toHaveBeenCalled();
  });

  it("begin from the overlay calls onBoutClick with the canonical match", () => {
    vi.mocked(buildBoutPreviewUI).mockReturnValue(previewFixture);
    const onBoutClick = vi.fn();
    const match = makeMatch({ isPlayerBout: true });
    render(
      <MatchDayViewer
        matches={[match]}
        world={makeWorld()}
        onTacticChange={vi.fn()}
        onBoutClick={onBoutClick}
      />
    );
    fireEvent.click(screen.getByText(/Confirm & Sim Bout/));
    fireEvent.click(screen.getByText("Begin"));
    expect(onBoutClick).toHaveBeenCalledWith(match);
    expect(screen.queryByTestId("prematch-overlay")).toBeNull();
  });

  it("keeps the overlay open when the bout mutation is dropped mid-tick", () => {
    // dispatchWorldMutation returns false when a worker tick is in flight —
    // closing the overlay anyway strands the user (interactive-bout e2e
    // flake: overlay vanished, bout never resolved). The overlay must stay
    // open so the player can retry once the tick lands.
    vi.mocked(buildBoutPreviewUI).mockReturnValue(previewFixture);
    const onBoutClick = vi.fn().mockReturnValue(false);
    const match = makeMatch({ isPlayerBout: true });
    render(
      <MatchDayViewer
        matches={[match]}
        world={makeWorld()}
        onTacticChange={vi.fn()}
        onBoutClick={onBoutClick}
      />
    );
    fireEvent.click(screen.getByText(/Confirm & Sim Bout/));
    fireEvent.click(screen.getByText("Begin"));
    expect(onBoutClick).toHaveBeenCalledWith(match);
    expect(screen.getByTestId("prematch-overlay")).toBeTruthy();
  });

  it("calls onBoutClick with the canonical BoutMatchUI when a completed bout is clicked", () => {
    const onBoutClick = vi.fn();
    const match = makeMatch({ result: makeBoutResult({ winner: "east" }) });
    render(<MatchDayViewer matches={[match]} world={makeWorld()} onBoutClick={onBoutClick} />);
    fireEvent.click(screen.getByText("East Rikishi").closest(".bout-card")!);
    expect(onBoutClick).toHaveBeenCalledWith(match);
  });

  it("ignores clicks on matches without a resolvable boutId", () => {
    const onBoutClick = vi.fn();
    const match = makeMatch({ boutId: undefined, result: makeBoutResult({ winner: "east" }) });
    render(<MatchDayViewer matches={[match]} world={makeWorld()} onBoutClick={onBoutClick} />);
    fireEvent.click(screen.getByText("East Rikishi").closest(".bout-card")!);
    expect(onBoutClick).not.toHaveBeenCalled();

    // Positive control: the same card layout with a resolvable boutId DOES
    // fire — the negative above is boutId gating, not a dead click seam.
    const resolvable = makeMatch({ result: makeBoutResult({ winner: "east" }) });
    render(<MatchDayViewer matches={[resolvable]} world={makeWorld()} onBoutClick={onBoutClick} />);
    fireEvent.click(screen.getAllByText("East Rikishi")[1].closest(".bout-card")!);
    expect(onBoutClick).toHaveBeenCalledWith(resolvable);
  });
});
