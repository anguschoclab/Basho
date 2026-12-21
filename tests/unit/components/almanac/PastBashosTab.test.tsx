import { describe, it, expect, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { PastBashosTab } from "@/components/almanac/AlmanacTabs";
import type { BashoResult } from "@/engine/types/basho";
import type { BashoAttendanceSummary } from "@/engine/types/attendance";
import type { WorldState } from "@/engine/types/world";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { retiredSummary } from "@tests/helpers/retiredSummary";

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

function makeBashoResult(overrides: Partial<BashoResult> = {}): BashoResult {
  return {
    id: "br-1",
    year: 2026,
    bashoNumber: 1,
    bashoName: "hatsu",
    yusho: "r-winner",
    junYusho: [],
    prizes: { yushoAmount: 10_000_000, specialPrizes: 0 },
    ...overrides,
  } as BashoResult;
}

function makeAttendanceSummary(
  overrides: Partial<BashoAttendanceSummary> = {}
): BashoAttendanceSummary {
  return {
    spectatorCapacity: 11098,
    ticketedCapacity: 10816,
    totalTicketsSold: 155000,
    totalAttendance: 147250,
    averageDailyAttendance: 9816.7,
    averagePaidSellThroughPct: 95.6,
    averageOccupancyPct: 88.5,
    selloutDays: 11,
    fullHouseDays: 14,
    totalGateRevenue: 1317500000,
    selloutStreakAtEnd: 193,
    fullHouseStreakAtEnd: 278,
    selloutBashoStreakAtEnd: 12,
    days: [],
    ...overrides,
  };
}

function worldWith(history: BashoResult[]): WorldState {
  return makeMockWorld({ history });
}

describe("PastBashosTab — conditional attendance honesty", () => {
  afterEach(() => cleanup());

  it("renders no attendance UI when the result carries no attendance data", () => {
    render(<PastBashosTab world={worldWith([makeBashoResult()])} />);
    expect(screen.queryByText(/Attendance/i)).toBeNull();
    expect(screen.queryByText(/Full House/i)).toBeNull();
    expect(screen.queryByText(/Sellout/i)).toBeNull();
  });

  it("renders exact recorded attendance facts when persisted attendance exists", () => {
    render(
      <PastBashosTab
        world={worldWith([makeBashoResult({ attendance: makeAttendanceSummary() })])}
      />
    );
    expect(screen.queryByText(/Attendance/i)).not.toBeNull();
    // 147,250 total attendees — exact recorded figure, not a derived fudge.
    expect(screen.queryByText(/147,250/)).not.toBeNull();
  });

  it("still renders the real recorded facts (basho name, year, yūshō winner)", () => {
    render(<PastBashosTab world={worldWith([makeBashoResult()])} />);
    expect(screen.queryByText(/hatsu 2026/i)).not.toBeNull();
    expect(screen.queryByText(/Yūshō Winner/i)).not.toBeNull();
  });

  it("renders the empty state when no bashos are recorded", () => {
    render(<PastBashosTab world={worldWith([])} />);
    expect(screen.queryByText(/No tournaments have been completed yet/i)).not.toBeNull();
  });
});

describe("PastBashosTab — rikishi identity navigation", () => {
  afterEach(() => cleanup());

  it("links a retired yūshō winner through active+historical lookup", () => {
    const world = worldWith([makeBashoResult({ yusho: "retired-r1" })]);
    world.historicalRikishi.set(
      "retired-r1",
      retiredSummary("retired-r1", { shikona: "Aobajo" })
    );

    render(<PastBashosTab world={world} />);
    const link = screen.getByRole("link", { name: /Aobajo/ });
    expect(link.getAttribute("href")).toBe("/rikishi/retired-r1");
    expect(link.querySelector("[data-avatar]")).not.toBeNull();
  });
});
