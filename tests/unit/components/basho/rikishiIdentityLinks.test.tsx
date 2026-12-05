import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ReplayHeader } from "@/components/basho/boutReplay/ReplayChrome";
import { RikishiCell } from "@/components/banzuke/RikishiCell";
import { mockUIRikishi } from "@tests/helpers/uiTestHelpers";
import type { UIRosterEntry } from "@/presenters/rikishi/types";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

describe("basho and banzuke rikishi identity links", () => {
  it("links both replay header identities", () => {
    render(
      <ReplayHeader
        eastRikishi={mockUIRikishi("east1", "Eastuma")}
        westRikishi={mockUIRikishi("west1", "Westama")}
      />
    );

    for (const [id, shikona] of [
      ["east1", "Eastuma"],
      ["west1", "Westama"],
    ] as const) {
      const links = screen.getAllByRole("link", { name: new RegExp(shikona) });
      expect(links.length).toBeGreaterThan(0);
      expect(links.some((link) => link.getAttribute("href") === `/rikishi/${id}`)).toBe(true);
      expect(links.some((link) => link.querySelector("[data-avatar]"))).toBe(true);
    }
  });

  it("links the banzuke cell avatar as well as the shikona", () => {
    const entry = {
      ...mockUIRikishi("r1", "Aobajo"),
      record: "5-2",
      isPlayerOwned: false,
    } as UIRosterEntry;
    render(
      <table>
        <tbody>
          <tr>
            <RikishiCell
              entry={entry}
              kadobanMap={{}}
              heyaName="Test Heya"
              showChanges={false}
              searchQuery=""
              side="east"
            />
          </tr>
        </tbody>
      </table>
    );

    const avatarLink = screen.getByRole("link", { name: "View Aobajo profile" });
    expect(avatarLink.getAttribute("href")).toBe("/rikishi/r1");
    expect(avatarLink.querySelector("[data-avatar]")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Aobajo" }).getAttribute("href")).toBe("/rikishi/r1");
  });
});
