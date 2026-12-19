/**
 * Characterization pins for BoutCard — authored before the TacticPrepPanel
 * extraction. Pins the player-bout tactic panel surface: rendering, tactic
 * selection callback, confirm action — plus the resolved-bout surface.
 */
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { BoutCard } from "@/components/basho/BoutCard";
import type { MatchRowData } from "@/components/basho/boutCardTypes";
import type { UIRikishi } from "@/presenters/rikishi/types";
import { TACTIC_PROFILES } from "@/presenters/constants";
import { makeUIRikishi } from "@tests/helpers/utils/makeUIRikishi";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

vi.mock("@/components/bookmark/BookmarkButton", () => ({
  BookmarkButton: () => null,
}));

function fakeRikishi(id: string, shikona: string): UIRikishi {
  return makeUIRikishi({ id, shikona, condition: 80, style: "oshi" });
}

function makeMatch(overrides: Partial<MatchRowData> = {}): MatchRowData {
  return {
    boutId: "bout-1",
    eastRikishiId: "east-1",
    westRikishiId: "west-1",
    east: fakeRikishi("east-1", "Eastuma"),
    west: fakeRikishi("west-1", "Westama"),
    h2h: { wins: 3, losses: 2 },
    rivalry: null,
    heatBand: null,
    isPlayerBout: true,
    h2hCommentary: "",
    ...overrides,
  } as MatchRowData;
}

afterEach(() => cleanup());

describe("BoutCard characterization", () => {
  it("pending player bout renders the shikiri-prep tactic panel with all tactic entries", () => {
    render(<BoutCard match={makeMatch()} idx={0} onTacticChange={vi.fn()} />);
    expect(screen.getByText("Shikiri Prep: Set Tactic")).toBeTruthy();
    for (const t of Object.values(TACTIC_PROFILES)) {
      expect(screen.getByText(t.label)).toBeTruthy();
    }
  });

  it("clicking a tactic fires onTacticChange with the bout id and tactic id", () => {
    const onTacticChange = vi.fn();
    render(<BoutCard match={makeMatch()} idx={0} onTacticChange={onTacticChange} />);
    const first = Object.values(TACTIC_PROFILES)[0];
    fireEvent.click(screen.getByText(first.label));
    expect(onTacticChange).toHaveBeenCalledWith("bout-1", first.id);
  });

  it("confirm badge fires onBoutClick with the exact match object", () => {
    const onBoutClick = vi.fn();
    const match = makeMatch();
    render(
      <BoutCard match={match} idx={0} onTacticChange={vi.fn()} onBoutClick={onBoutClick} />
    );
    fireEvent.click(screen.getByText(/Confirm & Sim Bout/));
    expect(onBoutClick).toHaveBeenCalledWith(match);
  });

  it("resolved bout shows the kimarite name and no tactic panel", () => {
    const match = makeMatch({
      result: { winner: "east", kimariteName: "yorikiri", kimarite: "yorikiri" },
    });
    render(<BoutCard match={match} idx={0} onTacticChange={vi.fn()} />);
    expect(screen.queryByText("Shikiri Prep: Set Tactic")).toBeNull();
    expect(screen.getByText("yorikiri")).toBeTruthy();
  });

  it("non-player pending bout renders no tactic panel", () => {
    render(
      <BoutCard match={makeMatch({ isPlayerBout: false })} idx={0} onTacticChange={vi.fn()} />
    );
    expect(screen.queryByText("Shikiri Prep: Set Tactic")).toBeNull();
  });
});

describe("BoutCard rikishi identity navigation", () => {
  it("links east and west names and avatars without opening bout detail", () => {
    const onBoutClick = vi.fn();
    const match = makeMatch({
      result: { winner: "east", kimariteName: "yorikiri", kimarite: "yorikiri" },
    });
    const { container } = render(<BoutCard match={match} idx={0} onBoutClick={onBoutClick} />);

    for (const [id, shikona] of [
      ["east-1", "Eastuma"],
      ["west-1", "Westama"],
    ] as const) {
      const nameLink = screen.getByRole("link", { name: shikona });
      expect(nameLink.getAttribute("href")).toBe(`/rikishi/${id}`);
      const avatarLink = screen.getByRole("link", { name: `View ${shikona} profile` });
      expect(avatarLink.getAttribute("href")).toBe(`/rikishi/${id}`);
      expect(avatarLink.querySelector("[data-avatar]")).not.toBeNull();
      fireEvent.click(nameLink);
      fireEvent.click(avatarLink);
    }

    expect(onBoutClick).not.toHaveBeenCalled();
    expect(container.querySelector("button a")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /View bout detail/ }));
    expect(onBoutClick).toHaveBeenCalledTimes(1);
  });
});
