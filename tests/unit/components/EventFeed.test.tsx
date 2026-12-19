import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { EventFeed, GlobalCupEventFeed } from "@/components/dashboard/EventFeed";
import type { EngineEvent } from "@/engine/types/events";

/**
 * WS4 — EventFeed must read the canonical UI world (`state.world` via
 * useGame), NOT the gameStore `workerWorld` sync artifact. In the
 * interactive-bout path the main thread mutates state.world and syncs back
 * via LOAD_WORLD (answered by WORLD_SYNCED — never WORLD_UPDATED), so
 * workerWorld stays null while state.world is fully populated. Reading
 * workerWorld rendered the feed permanently empty ("No recent events")
 * despite thousands of logged events.
 */

function makeEvent(
  id: string,
  type: EngineEvent["type"],
  importance: EngineEvent["importance"],
  year: number,
  week: number,
  overrides?: { title?: string; summary?: string }
): EngineEvent {
  return {
    id,
    type,
    year,
    week,
    phase: "weekly",
    category: "misc",
    importance,
    scope: "world",
    title: overrides?.title ?? `Event ${id}`,
    summary: overrides?.summary ?? `Summary ${id}`,
  } as EngineEvent;
}

const mockUseGame = vi.fn();
vi.mock("@/state/game/useGame", () => ({
  useGame: () => mockUseGame(),
}));

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

vi.mock("@/components/shared/EventDetailDialog", () => ({
  EventDetailDialog: ({ event, isOpen, onClose }: { event: { title?: React.ReactNode }; isOpen?: boolean; onClose?: () => void }) => {
    if (!isOpen || !event) return null;
    return (
      <div data-testid="event-detail-dialog">
        <span>{event.title}</span>
        <button onClick={onClose} data-testid="dialog-close">
          Close
        </button>
      </div>
    );
  },
}));

function worldWithEvents(log: EngineEvent[]) {
  return { narrative: { events: { version: "1.0.0", log, dedupe: {} } } };
}

function mockWorld(world: ReturnType<typeof worldWithEvents> | null) {
  mockUseGame.mockReturnValue({ state: { world } });
}

describe("EventFeed filtering", () => {
  const mockEvents: EngineEvent[] = [
    makeEvent("e1", "GLOBAL_CUP", "major", 2026, 10),
    makeEvent("e2", "BASHO_STATUS", "minor", 2026, 9),
    makeEvent("e3", "FINANCIAL_ALERT", "headline", 2026, 8),
    makeEvent("e4", "GLOBAL_CUP", "notable", 2026, 7),
  ];

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  function renderFeed(ui: React.ReactElement) {
    mockWorld(worldWithEvents(mockEvents));
    return render(ui);
  }

  it("filters events by filterTypes", () => {
    renderFeed(<EventFeed filterTypes={["GLOBAL_CUP"]} maxEvents={10} />);
    expect(screen.queryByText("Event e1")).toBeTruthy();
    expect(screen.queryByText("Event e4")).toBeTruthy();
    expect(screen.queryByText("Event e2")).toBeNull();
    expect(screen.queryByText("Event e3")).toBeNull();
  });

  it("shows all events when filterTypes is undefined", () => {
    renderFeed(<EventFeed maxEvents={10} />);
    expect(screen.queryByText("Event e1")).toBeTruthy();
    expect(screen.queryByText("Event e2")).toBeTruthy();
    expect(screen.queryByText("Event e3")).toBeTruthy();
    expect(screen.queryByText("Event e4")).toBeTruthy();
  });

  it("filters by minImportance", () => {
    renderFeed(<EventFeed minImportance="major" maxEvents={10} />);
    expect(screen.queryByText("Event e1")).toBeTruthy();
    expect(screen.queryByText("Event e3")).toBeTruthy();
    expect(screen.queryByText("Event e2")).toBeNull();
    expect(screen.queryByText("Event e4")).toBeNull();
  });

  it("sorts by most recent first", () => {
    renderFeed(<EventFeed maxEvents={10} />);
    const items = screen.getAllByText(/Event e/);
    expect(items[0].textContent).toContain("e1");
    expect(items[1].textContent).toContain("e2");
    expect(items[2].textContent).toContain("e3");
    expect(items[3].textContent).toContain("e4");
  });

  it("respects maxEvents limit", () => {
    renderFeed(<EventFeed maxEvents={2} />);
    const items = screen.getAllByText(/Event e/);
    expect(items).toHaveLength(2);
  });

  it("shows no events message when empty", () => {
    mockWorld(worldWithEvents([]));
    render(<EventFeed maxEvents={10} />);
    expect(screen.queryByText("No recent events")).toBeTruthy();
  });

  it("GlobalCupEventFeed renders only GLOBAL_CUP events", () => {
    renderFeed(<GlobalCupEventFeed />);
    expect(screen.queryByText("Event e1")).toBeTruthy();
    expect(screen.queryByText("Event e4")).toBeTruthy();
    expect(screen.queryByText("Event e2")).toBeNull();
    expect(screen.queryByText("Event e3")).toBeNull();
  });
});

describe("EventFeed world-source regression (WS4)", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders events from state.world — the exact live defect: workerWorld is null in interactive play while state.world is populated", () => {
    // No gameStore workerWorld exists in this test at all — the component
    // must not depend on it. Before WS4 this rendered "No recent events".
    const events = [makeEvent("e1", "BASHO_STATUS", "notable", 2026, 10)];
    mockWorld(worldWithEvents(events));
    render(<EventFeed maxEvents={10} />);
    expect(screen.queryByText("Event e1")).toBeTruthy();
    expect(screen.queryByText("No recent events")).toBeNull();
  });

  it("handles a null world without crashing", () => {
    mockWorld(null);
    render(<EventFeed maxEvents={10} />);
    expect(screen.queryByText("No recent events")).toBeTruthy();
  });
});

describe("EventFeed clickable entities and dialog", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  function renderWithEvents(events: EngineEvent[]) {
    mockWorld(worldWithEvents(events));
    return render(<EventFeed maxEvents={10} />);
  }

  it("renders entity links in event title", () => {
    renderWithEvents([
      makeEvent("e1", "BASHO_STATUS", "notable", 2026, 10, {
        title: "[[rikishi:r-1:Asanoyama]] wins by yorikiri",
      }),
    ]);
    const link = screen.getByTestId("router-link");
    expect(link.getAttribute("href")).toBe("/rikishi/r-1");
    expect(screen.getByText("Asanoyama")).toBeTruthy();
  });

  it("renders entity links in event summary", () => {
    renderWithEvents([
      makeEvent("e1", "BASHO_STATUS", "notable", 2026, 10, {
        summary: "Defeated [[rikishi:r-2:Takakeisho]] in a decisive bout",
      }),
    ]);
    const links = screen.getAllByTestId("router-link");
    const takakeishoLink = links.find((l) => l.getAttribute("href") === "/rikishi/r-2");
    expect(takakeishoLink).toBeTruthy();
    expect(screen.getByText("Takakeisho")).toBeTruthy();
  });

  it("clicking an event opens EventDetailDialog", () => {
    renderWithEvents([makeEvent("e1", "BASHO_STATUS", "notable", 2026, 10)]);
    const items = screen.getAllByRole("button");
    fireEvent.click(items[0]);
    expect(screen.getByTestId("event-detail-dialog")).toBeTruthy();
    const dialog = screen.getByTestId("event-detail-dialog");
    expect(dialog.textContent).toContain("Event e1");
  });

  it("EventDetailDialog close button works", () => {
    renderWithEvents([makeEvent("e1", "BASHO_STATUS", "notable", 2026, 10)]);
    const items = screen.getAllByRole("button");
    fireEvent.click(items[0]);
    expect(screen.getByTestId("event-detail-dialog")).toBeTruthy();
    fireEvent.click(screen.getByTestId("dialog-close"));
    expect(screen.queryByTestId("event-detail-dialog")).toBeNull();
  });

  it("keyboard activation opens dialog", () => {
    renderWithEvents([makeEvent("e1", "BASHO_STATUS", "notable", 2026, 10)]);
    const items = screen.getAllByRole("button");
    fireEvent.keyDown(items[0], { key: "Enter" });
    expect(screen.getByTestId("event-detail-dialog")).toBeTruthy();
  });
});
