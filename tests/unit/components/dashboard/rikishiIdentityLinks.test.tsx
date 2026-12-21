import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { DashboardTrainingColumn } from "@/components/dashboard/DashboardColumns";
import { useDashboardDerived } from "@/hooks/useDashboardDerived";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import type { DashboardDerived } from "@/hooks/useDashboardDerived";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

vi.mock("@/components/dashboard/TrendsWidget", () => ({
  TrendsWidget: () => null,
}));

function trainingWithRosterStatus(): DashboardDerived["training"] {
  return {
    intensity: "balanced",
    focus: "technique",
    recovery: "normal",
    injuryRiskHighCount: 0,
    rosterStatuses: [
      {
        id: "r1",
        shikona: "Aobajo",
        avatar: undefined,
        fatigue: 72,
        fatigueLabel: "Exhausted",
      },
    ],
  } as DashboardDerived["training"];
}

describe("dashboard rikishi identity links", () => {
  it("links fatigue-row avatar and shikona together to the rikishi profile", () => {
    render(<DashboardTrainingColumn training={trainingWithRosterStatus()} />);

    const link = screen.getByRole("link", { name: /Aobajo/ });
    expect(link.getAttribute("href")).toBe("/rikishi/r1");
    expect(link.querySelector("[data-avatar]")).not.toBeNull();
    expect(link.textContent).toContain("Aobajo");
  });

  it("builds active-roster row labels as rikishi profile links", () => {
    const rikishi = mockRikishi("r1", { shikona: "Aobajo", heyaId: "h1" });
    const heya = mockHeya("h1", { rikishiIds: ["r1"] });
    const world = MockFactory.createWorld({
      playerHeyaId: "h1",
      rikishi: new Map([["r1", rikishi]]),
      heyas: new Map([["h1", heya]]),
    });

    function Harness() {
      const derived = useDashboardDerived(world);
      return <>{derived.rosterData.rows.map((row) => <div key={row.id}>{row.label}</div>)}</>;
    }

    render(<Harness />);
    expect(screen.getByRole("link", { name: "Aobajo" }).getAttribute("href")).toBe("/rikishi/r1");
  });
});
