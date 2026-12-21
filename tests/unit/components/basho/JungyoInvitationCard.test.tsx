import { describe, it, expect, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { JungyoInvitationCard } from "@/components/basho/JungyoInvitationCard";
import type { ExhibitionInvitationDTO } from "@/presenters/projections/exhibitionProjections";

function makeInvitation(overrides: Partial<ExhibitionInvitationDTO> = {}): ExhibitionInvitationDTO {
  return {
    id: "ex-1",
    region: "Mongolia",
    prestige: 70,
    expiresAtWeek: 4,
    // weeksRemaining deliberately differs from expiresAtWeek so a test can
    // tell which field the card actually renders (V22-16).
    weeksRemaining: 2,
    prestigeLabel: "Notable",
    ...overrides,
  };
}

describe("JungyoInvitationCard", () => {
  afterEach(() => cleanup());

  it("renders invitation with region and prestige", () => {
    render(
      <JungyoInvitationCard invitation={makeInvitation()} onAccept={vi.fn()} onDecline={vi.fn()} />
    );
    const card = screen.getByTestId("jungyo-card-ex-1");
    expect(card.textContent).toContain("Mongolia");
    expect(card.textContent).toContain("70");
  });

  it("renders accept and decline buttons", () => {
    render(
      <JungyoInvitationCard invitation={makeInvitation()} onAccept={vi.fn()} onDecline={vi.fn()} />
    );
    expect((screen.getByTestId("accept-jungyo-ex-1") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId("decline-jungyo-ex-1") as HTMLButtonElement).disabled).toBe(false);
  });

  it("calls onAccept when accept button is clicked", () => {
    const onAccept = vi.fn();
    render(
      <JungyoInvitationCard invitation={makeInvitation()} onAccept={onAccept} onDecline={vi.fn()} />
    );
    fireEvent.click(screen.getByTestId("accept-jungyo-ex-1"));
    expect(onAccept).toHaveBeenCalledWith("ex-1");
  });

  it("calls onDecline when decline button is clicked", () => {
    const onDecline = vi.fn();
    render(
      <JungyoInvitationCard
        invitation={makeInvitation()}
        onAccept={vi.fn()}
        onDecline={onDecline}
      />
    );
    fireEvent.click(screen.getByTestId("decline-jungyo-ex-1"));
    expect(onDecline).toHaveBeenCalledWith("ex-1");
  });

  it("shows requires rank when provided", () => {
    render(
      <JungyoInvitationCard
        invitation={makeInvitation({ requiresRank: "Sekiwake" })}
        onAccept={vi.fn()}
        onDecline={vi.fn()}
      />
    );
    expect(screen.getByTestId("jungyo-card-ex-1").textContent).toContain("Sekiwake");
  });

  // V22-16 — expiresAtWeek is an absolute world-week index, never a countdown.
  // The card must render the projected weeksRemaining, not the raw index.
  it("renders a true countdown in weeks (V22-16)", () => {
    render(
      <JungyoInvitationCard
        invitation={makeInvitation({ weeksRemaining: 5, expiresAtWeek: 48 })}
        onAccept={vi.fn()}
        onDecline={vi.fn()}
      />
    );
    expect(screen.getByTestId("jungyo-card-ex-1").textContent).toContain("Expires in 5 weeks");
    expect(screen.queryByText(/48/)).toBeNull();
  });

  it("uses the singular for one week remaining", () => {
    render(
      <JungyoInvitationCard
        invitation={makeInvitation({ weeksRemaining: 1 })}
        onAccept={vi.fn()}
        onDecline={vi.fn()}
      />
    );
    expect(screen.getByTestId("jungyo-card-ex-1").textContent).toContain("Expires in 1 week");
  });

  it("says 'Expires this week' when the expiry week is the current week", () => {
    render(
      <JungyoInvitationCard
        invitation={makeInvitation({ weeksRemaining: 0 })}
        onAccept={vi.fn()}
        onDecline={vi.fn()}
      />
    );
    expect(screen.getByTestId("jungyo-card-ex-1").textContent).toContain("Expires this week");
  });
});
