import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { EventLogPanel } from "@/components/layout/EventLogPanel";
import { useEventReadStore } from "@/state/stores/eventReadStore";
import type { EngineEvent } from "@/engine/types/events";

const dialogProps = vi.hoisted(() => ({
  current: null as null | { isOpen?: boolean; event?: { title?: string } | null },
}));
vi.mock("@/components/shared/EventDetailDialog", () => ({
  EventDetailDialog: (props: { isOpen: boolean; event: { title: string } | null }) => {
    dialogProps.current = props;
    return props.isOpen ? <div data-testid="event-detail-dialog" /> : null;
  },
}));

function makeEvent(category: EngineEvent["category"], title: string, summary: string): EngineEvent {
  return {
    id: "e1",
    type: "MANAGEMENT_DECISION",
    category,
    phase: "weekly",
    importance: "notable",
    scope: "heya",
    title,
    summary,
    year: 2025,
    week: 1,
    day: 1,
    data: { reasoning: "AI selected recruitment blitz" },
    heyaId: "h1",
  };
}

describe("EventLogPanel AI events", () => {
  beforeEach(() => {
    localStorage.clear();
    useEventReadStore.setState({ readIds: new Set() });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders AI decision events with the correct category badge", () => {
    const event = makeEvent(
      "ai_decision",
      "AI Management Decision",
      "Recruitment blitz authorized."
    );
    render(
      <EventLogPanel
        eventLogData={{
          events: [event],
          getRikishi: () => null,
          getHeya: () => undefined,
          playerHeyaId: "h1",
        }}
      />
    );
    const row = screen.getByLabelText("AI Management Decision");
    expect(row.textContent).toContain("AI Management Decision");
    expect(row.textContent).toContain("AI Decision");
  });

  it("renders AI plan change events", () => {
    const event = makeEvent(
      "ai_plan_change",
      "Strategic Plan Shift",
      "Switching to financial consolidation."
    );
    render(
      <EventLogPanel
        eventLogData={{
          events: [event],
          getRikishi: () => null,
          getHeya: () => undefined,
          playerHeyaId: "h1",
        }}
      />
    );
    const row = screen.getByLabelText("Strategic Plan Shift");
    expect(row.textContent).toContain("Strategic Plan Shift");
    expect(row.textContent).toContain("AI Plan");
  });

  it("opens the event detail dialog on Enter keydown of a row", () => {
    const event = makeEvent("ai_decision", "AI Management Decision", "Details here.");
    render(
      <EventLogPanel
        eventLogData={{
          events: [event],
          getRikishi: () => null,
          getHeya: () => undefined,
          playerHeyaId: "h1",
        }}
      />
    );
    fireEvent.keyDown(screen.getByLabelText("AI Management Decision"), { key: "Enter" });
    expect(dialogProps.current?.isOpen).toBe(true);
    expect(dialogProps.current?.event?.title).toBe("AI Management Decision");
  });

  it("groups multiple same-week events under one week header", () => {
    const e1 = { ...makeEvent("ai_decision", "First", "a"), id: "e1" };
    const e2 = { ...makeEvent("ai_decision", "Second", "b"), id: "e2" };
    render(
      <EventLogPanel
        eventLogData={{
          events: [e1, e2],
          getRikishi: () => null,
          getHeya: () => undefined,
          playerHeyaId: "h1",
        }}
      />
    );
    expect(screen.getByLabelText("First").textContent).toContain("First");
    expect(screen.getByLabelText("Second").textContent).toContain("Second");
    // One shared week label rather than two headers.
    expect(screen.getAllByText(/Week 1/)).toHaveLength(1);
  });

  it("renders all filter options and toggles aria-pressed", () => {
    const event = makeEvent("ai_decision", "AI Management Decision", "Details here.");
    render(
      <EventLogPanel
        eventLogData={{
          events: [event],
          getRikishi: () => null,
          getHeya: () => undefined,
          playerHeyaId: "h1",
        }}
      />
    );
    for (const label of ["All", "My Stable", "World", "Tournament", "Rivals"]) {
      expect(screen.getByLabelText(`Filter by ${label}`).getAttribute("aria-pressed")).not.toBeNull();
    }
    expect(screen.getByLabelText("Filter by All").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByLabelText("Filter by Tournament"));
    expect(screen.getByLabelText("Filter by Tournament").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByLabelText("Filter by All").getAttribute("aria-pressed")).toBe("false");
  });

  it("shows unread events with a marker and marks them read on click", () => {
    const event = {
      ...makeEvent("ai_decision", "AI Management Decision", "Details here."),
      id: "unread-1",
    };
    render(
      <EventLogPanel
        eventLogData={{
          events: [event],
          getRikishi: () => null,
          getHeya: () => undefined,
          playerHeyaId: "h1",
        }}
      />
    );
    expect(screen.queryByLabelText("Unread event")).not.toBeNull();
    fireEvent.click(screen.getByLabelText("AI Management Decision"));
    expect(screen.queryByLabelText("Unread event")).toBeNull();
  });
});
