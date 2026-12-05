import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { RikishiPortrait } from "@/components/hof/InducteeCards";
import { mockUIRikishi } from "@tests/helpers/uiTestHelpers";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

describe("history and ceremony rikishi identity links", () => {
  it("links a Hall of Fame portrait for a real rikishi", () => {
    render(<RikishiPortrait rikishi={mockUIRikishi("r1", "Aobajo")} category="champion" />);

    const link = screen.getByRole("link", { name: "View Aobajo profile" });
    expect(link.getAttribute("href")).toBe("/rikishi/r1");
    expect(link.querySelector("[data-avatar]")).not.toBeNull();
  });

  it("leaves an unresolved Hall of Fame portrait unlinked", () => {
    render(<RikishiPortrait rikishi={null} category="champion" />);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
