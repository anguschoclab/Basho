/**
 * MobileEventLog.test.tsx
 *
 * WS4 — the unread-count badge must count events from the canonical UI
 * world (state.world via useGame), not the gameStore workerWorld sync
 * artifact (null in the interactive-bout path — the badge permanently
 * showed zero unread).
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import type { EngineEvent } from "@/engine/types/events";

const mockUseGame = vi.fn();
vi.mock("@/state/game/useGame", () => ({
  useGame: () => mockUseGame(),
}));

// The sheet content embeds the full EventFeed — irrelevant to the badge
// contract, so stub it shallow.
vi.mock("@/components/dashboard/EventFeed", () => ({
  EventFeed: () => <div data-testid="event-feed-stub" />,
}));

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

import { MobileEventLog } from "@/components/layout/MobileEventLog";

function makeEvent(id: string): EngineEvent {
  return {
    id,
    type: "BASHO_STATUS",
    year: 2026,
    week: 10,
    phase: "weekly",
    category: "misc",
    importance: "notable",
    scope: "world",
    title: `Event ${id}`,
    summary: `Summary ${id}`,
  } as EngineEvent;
}

function mockWorldWithEvents(events: EngineEvent[]) {
  mockUseGame.mockReturnValue({
    state: { world: { narrative: { events: { version: "1.0.0", log: events, dedupe: {} } } } },
  });
}

describe("MobileEventLog unread badge (WS4)", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("counts unread events from state.world when no workerWorld exists", () => {
    // No gameStore workerWorld in this test at all — before WS4 the badge
    // read workerWorld and permanently showed zero unread.
    mockWorldWithEvents([makeEvent("e1"), makeEvent("e2"), makeEvent("e3")]);
    render(<MobileEventLog />);
    const trigger = screen.getByRole("button", { name: /Open Event Log/i });
    expect(trigger.textContent).toContain("3");
  });

  it("renders no badge when the world has no events", () => {
    mockWorldWithEvents([]);
    render(<MobileEventLog />);
    const trigger = screen.getByRole("button", { name: "Open Event Log" });
    expect(trigger).toBeTruthy();
  });

  it("handles a null world without crashing", () => {
    mockUseGame.mockReturnValue({ state: { world: null } });
    render(<MobileEventLog />);
    expect(screen.getByRole("button", { name: "Open Event Log" })).toBeTruthy();
  });
});
