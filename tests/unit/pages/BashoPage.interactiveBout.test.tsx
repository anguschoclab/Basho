/**
 * Vertical regression coverage for the interactive player-bout path.
 *
 * This intentionally uses the real provider/reducer/page/hook/viewer/overlay
 * chain and fakes only the worker boundary plus unrelated shell/chart/modal
 * rendering. The card order is deliberately NPC-first/player-second so a fix
 * that merely simulates the next unplayed bout resolves the wrong bout.
 */
import React, { useEffect, useRef } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import BashoPage from "@/pages/BashoPage";
import { GameProvider } from "@/state/game/GameContext";
import { useGame } from "@/state/game/useGame";
import { useGameStore } from "@/state/stores/gameStore";
import { createWorldSyncState, toWorldSyncSnapshot } from "@/state/game/worldSyncMachine";
import { simulateBoutForToday } from "@/engine/core/world";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { MatchSchedule } from "@/engine/types/basho";
import type { SponsorPool } from "@/engine/types/sponsors";
import type { WorldState } from "@/engine/types/world";
import { mockWorker } from "@tests/helpers/utils/mockWorker";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: "/basho" }),
  Link: ({ children }: { children?: React.ReactNode }) =>
    React.createElement("a", { href: "#" }, children),
}));

vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children?: React.ReactNode }) =>
    React.createElement("div", { "data-testid": "app-layout" }, children),
}));

vi.mock("@/components/basho/BashoStandingsEvolution", () => ({
  BashoStandingsEvolution: () => null,
}));

vi.mock("@/components/basho/BoutNarrativeModal", () => ({
  BoutNarrativeModal: ({
    open,
    result,
  }: {
    open: boolean;
    result?: { boutId?: string };
  }) =>
    open
      ? React.createElement(
          "div",
          { "data-testid": "bout-narrative-modal" },
          result?.boutId ?? "missing-bout-id"
        )
      : null,
}));

const { worker: fakeWorker, postMessage: workerPostMessage } = mockWorker();

function resetWorkerStore() {
  useGameStore.setState({
    worker: fakeWorker,
    worldSync: toWorldSyncSnapshot(createWorldSyncState()),
    commandRejected: null,
    error: null,
    digest: null,
    digestRevision: 0,
    workerWorld: null,
    worldVersion: 0,
    isSimulating: false,
    progress: null,
    onWorldUpdated: null,
  });
}

function interactiveBashoWorld({ includeNpcFirst }: { includeNpcFirst: boolean }): WorldState {
  const npcEast = mockRikishi("npc-east", {
    shikona: "NpcEast",
    heyaId: "h-npc",
    side: "east",
    rankNumber: 3,
  });
  const npcWest = mockRikishi("npc-west", {
    shikona: "NpcWest",
    heyaId: "h-npc",
    side: "west",
    rankNumber: 4,
  });
  const playerEast = mockRikishi("player-east", {
    shikona: "Playeruma",
    heyaId: "h-player",
    side: "east",
    rankNumber: 1,
  });
  const playerWest = mockRikishi("player-west", {
    shikona: "Rivalwest",
    heyaId: "h-npc",
    side: "west",
    rankNumber: 2,
  });

  const playerMatch: MatchSchedule = {
    boutId: "player-bout",
    day: 1,
    eastRikishiId: "player-east",
    westRikishiId: "player-west",
  };
  const matches: MatchSchedule[] = includeNpcFirst
    ? [
        {
          boutId: "npc-first",
          day: 1,
          eastRikishiId: "npc-east",
          westRikishiId: "npc-west",
        },
        playerMatch,
      ]
    : [playerMatch];

  return makeMockWorld({
    playerHeyaId: "h-player",
    cyclePhase: "active_basho",
    currentBashoName: "hatsu",
    rikishi: new Map([
      ["npc-east", npcEast],
      ["npc-west", npcWest],
      ["player-east", playerEast],
      ["player-west", playerWest],
    ]),
    heyas: new Map([
      ["h-player", mockHeya("h-player", { rikishiIds: ["player-east"] })],
      [
        "h-npc",
        mockHeya("h-npc", {
          rikishiIds: ["npc-east", "npc-west", "player-west"],
        }),
      ],
    ]),
    currentBasho: MockFactory.createBasho({
      day: 1,
      matches,
      standings: new Map([
        ["npc-east", { wins: 0, losses: 0 }],
        ["npc-west", { wins: 0, losses: 0 }],
        ["player-east", { wins: 0, losses: 0 }],
        ["player-west", { wins: 0, losses: 0 }],
      ]),
    }),
    economy: {
      sponsorPool: {
        sponsors: new Map(),
        koenkais: new Map(),
      },
    },
    rivalriesState: { pairs: {}, version: "1.0.0" },
  });
}

interface WorldProbe {
  current: WorldState | null;
}

function HarnessBridge({
  world,
  onWorld,
  children,
}: {
  world: WorldState;
  onWorld: (world: WorldState | null) => void;
  children: React.ReactNode;
}) {
  const game = useGame();
  const seededRef = useRef(false);

  useEffect(() => {
    if (seededRef.current) return;
    seededRef.current = true;
    game.updateWorld(world);
    game.setPhase("day_preview");
  }, [game, world]);

  useEffect(() => {
    onWorld(game.state.world);
  }, [game.state.world, onWorld]);

  return <>{children}</>;
}

function renderBashoPage(world: WorldState) {
  const probe: WorldProbe = { current: null };
  const recordWorld = (nextWorld: WorldState | null) => {
    probe.current = nextWorld;
  };
  render(
    <TooltipProvider>
      <GameProvider>
        <HarnessBridge world={world} onWorld={recordWorld}>
          <BashoPage />
        </HarnessBridge>
      </GameProvider>
    </TooltipProvider>
  );
  return { probe };
}

describe("BashoPage interactive player bout", () => {
  beforeEach(() => {
    localStorage.setItem("basho_autosave_enabled", "false");
    workerPostMessage.mockClear();
    resetWorkerStore();
  });

  afterEach(() => {
    useGameStore.setState({
      onWorldUpdated: null,
      worldSync: toWorldSyncSnapshot(createWorldSyncState()),
    });
  });

  it("Begin Bout resolves the clicked player bout, not the first pending bout", async () => {
    const { probe } = renderBashoPage(interactiveBashoWorld({ includeNpcFirst: true }));

    await screen.findByText("0/2");
    fireEvent.click(screen.getByText(/Confirm & Sim Bout/));
    fireEvent.click(await screen.findByRole("button", { name: /begin bout/i }));

    await waitFor(() => {
      expect(
        probe.current?.competition.basho?.matches.find((m) => m.boutId === "player-bout")?.result
          ?.winner
      ).toMatch(/^(east|west)$/);
    });

    expect(
      probe.current?.competition.basho?.matches.find((m) => m.boutId === "npc-first")?.result
    ).toBeUndefined();
    expect(screen.queryByText("1/2")).not.toBeNull();
    expect(screen.getByTestId("bout-narrative-modal").textContent).toContain("player-bout");
  });

  it("clicking an already completed bout still opens its narrative detail", async () => {
    const pendingWorld = interactiveBashoWorld({ includeNpcFirst: false });
    const resolved = simulateBoutForToday(pendingWorld, 0);
    expect(resolved.result?.boutId).toBe("player-bout");

    renderBashoPage(resolved.world);

    const completedCard = await screen.findByRole("button", {
      name: /view bout detail: playeruma vs rivalwest/i,
    });
    fireEvent.click(completedCard);

    expect((await screen.findByTestId("bout-narrative-modal")).textContent).toContain(
      "player-bout"
    );
  });
});
