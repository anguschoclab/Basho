import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PreviewRoster } from "@/components/menu/HeyaPreviewSections";
import { DossierHeader } from "@/components/menu/RikishiDetailDialogSections";
import { mockUIRikishi } from "@tests/helpers/uiTestHelpers";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

describe("pre-game dossier rikishi identity links", () => {
  it("PreviewRoster links identity to the profile while a separate control opens the dossier", () => {
    const rikishi = mockUIRikishi("r1", "Aobajo", {
      rank: "maegashira",
      rankNumber: 3,
      side: "east",
      origin: "Tokyo",
      ageDescriptor: "prime",
    });
    const onSelect = vi.fn();
    const { container } = render(
      <PreviewRoster roster={[{ rikishi, age: 28 }]} onSelect={onSelect} />
    );

    // The regex /Aobajo/ matches both the avatar link ("View Aobajo profile")
    // and the shikona link — the avatar link is the one carrying [data-avatar].
    const link = screen.getByRole("link", { name: "View Aobajo profile" });
    expect(link.getAttribute("href")).toBe("/rikishi/r1");
    expect(link.querySelector("[data-avatar]")).not.toBeNull();
    fireEvent.click(link);
    expect(onSelect).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /View Aobajo dossier/i }));
    expect(onSelect).toHaveBeenCalledWith(rikishi);
    expect(container.querySelector("button a")).toBeNull();
  });

  it("DossierHeader links the structured avatar and shikona", () => {
    const rikishi = mockUIRikishi("r1", "Aobajo");
    render(<DossierHeader rikishi={rikishi} />);

    // The regex /Aobajo/ matches both the avatar link ("View Aobajo profile")
    // and the shikona link — the avatar link is the one carrying [data-avatar].
    const link = screen.getByRole("link", { name: "View Aobajo profile" });
    expect(link.getAttribute("href")).toBe("/rikishi/r1");
    expect(link.querySelector("[data-avatar]")).not.toBeNull();
  });
});
