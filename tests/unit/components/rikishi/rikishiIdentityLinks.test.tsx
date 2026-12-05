import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { RikishiCardHeader } from "@/components/rikishi/RikishiCardSections";
import { mockUIRikishi } from "@tests/helpers/uiTestHelpers";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

vi.mock("@/components/bookmark/BookmarkButton", () => ({
  BookmarkButton: () => null,
}));

describe("reusable rikishi card identity links", () => {
  it("links the card header avatar as well as the shikona", () => {
    render(<RikishiCardHeader rikishi={mockUIRikishi("r1", "Aobajo")} />);

    const nameLink = screen.getByRole("link", { name: "Aobajo" });
    expect(nameLink.getAttribute("href")).toBe("/rikishi/r1");
    const avatarLink = screen.getByRole("link", { name: "View Aobajo profile" });
    expect(avatarLink.getAttribute("href")).toBe("/rikishi/r1");
    expect(avatarLink.querySelector("[data-avatar]")).not.toBeNull();
  });
});
