import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { CompareRikishiHeader } from "@/components/scouting/CompareModePanelSections";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

describe("scouting comparison rikishi identity links", () => {
  it("links a real rikishi comparison header", () => {
    render(
      <CompareRikishiHeader
        rikishi={{ id: "r1", shikona: "Aobajo", rankLabel: "Maegashira 1" }}
        highlight={false}
      />
    );

    const link = screen.getByRole("link", { name: /Aobajo/ });
    expect(link.getAttribute("href")).toBe("/rikishi/r1");
    expect(link.querySelector("[data-avatar]")).not.toBeNull();
  });

  it("does not route talent candidates into the rikishi profile namespace", () => {
    render(
      <CompareRikishiHeader
        rikishi={{ candidateId: "cand1", name: "Prospect Taro", rankLabel: "Candidate" }}
        highlight={false}
      />
    );

    expect(screen.getByText("Prospect Taro")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    expect(document.body.innerHTML).not.toContain("/rikishi/");
  });
});
