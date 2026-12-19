import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { BoutPreMatchOverlay } from "@/components/basho/BoutPreMatchOverlay";
import { useGameStore } from "@/state/stores/gameStore";
import type { BoutPreviewUI } from "@/presenters/projections/boutPreviewUI";
import { makeUIRikishi } from "@tests/helpers/utils/makeUIRikishi";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

function makeRikishi(id: string, shikona: string) {
  return makeUIRikishi({
    id,
    shikona,
    rankLabel: "Maegashira 1",
    currentBashoWins: 3,
    currentBashoLosses: 2,
    favoredKimariteDisplay: "yorikiri",
    avatar: undefined,
  });
}

function makePreview(): BoutPreviewUI {
  return {
    boutId: "bout-1",
    day: 5,
    eastRikishi: makeRikishi("r1", "Eastone"),
    westRikishi: makeRikishi("r2", "Westone"),
    h2hReport: { aWins: 1, bWins: 1, totalMeetings: 2, recentMeetings: [] },
    rivalryHeat: 0,
  } as unknown as BoutPreviewUI;
}

function setWorkerBusy(busy: boolean) {
  useGameStore.setState({
    worldSync: { ...useGameStore.getState().worldSync, workerBusy: busy },
  });
}

describe("BoutPreMatchOverlay", () => {
  afterEach(() => {
    cleanup();
    setWorkerBusy(false);
  });

  it("enables Begin Bout when no tick is in flight", () => {
    setWorkerBusy(false);
    render(
      <BoutPreMatchOverlay preview={makePreview()} onDismiss={vi.fn()} onBegin={vi.fn()} />
    );
    const begin = screen.getByRole("button", { name: /begin bout/i });
    expect((begin as HTMLButtonElement).disabled).toBe(false);
  });

  it("disables Begin Bout while a worker tick is in flight", () => {
    // The SIMULATE_BOUT dispatch is drop-guarded on worldSync.workerBusy —
    // an enabled button would let the click race a multi-day tick and the
    // overlay-closing dead end returns (interactive-bout e2e flake).
    setWorkerBusy(true);
    render(
      <BoutPreMatchOverlay preview={makePreview()} onDismiss={vi.fn()} onBegin={vi.fn()} />
    );
    const begin = screen.getByRole("button", { name: /begin bout/i });
    expect((begin as HTMLButtonElement).disabled).toBe(true);
  });
});
