import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { RecapAttendanceSection } from "@/components/recap/RecapAttendanceSection";
import type { BashoAttendanceSummary } from "@/engine/types/attendance";

function summary(overrides: Partial<BashoAttendanceSummary> = {}): BashoAttendanceSummary {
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
    days: Array.from({ length: 15 }, (_, i) => ({
      day: i + 1,
      ticketsSold: 10333,
      turnstileAttendance: 9816,
      ticketedCapacity: 10816,
      spectatorCapacity: 11098,
      paidSellThroughPct: 95.6,
      occupancyPct: 88.5,
      averageTicketPrice: 8500,
      gateRevenue: 87830500,
      sellout: i >= 4,
      fullHouse: true,
      demandPct: 100,
      drivers: {
        baseDemandPct: 95,
        dayShapePct: 0,
        raceBonusPct: 0,
        cardBonusPct: 0,
        withdrawalPenaltyPct: 0,
        noisePct: 0,
      },
      selloutStreakAfter: 180 + i,
      fullHouseStreakAfter: 265 + i,
    })),
    ...overrides,
  };
}

describe("RecapAttendanceSection", () => {
  afterEach(() => cleanup());

  it("renders totals from the persisted summary exactly", () => {
    render(<RecapAttendanceSection attendance={summary()} />);
    expect(screen.getByText(/147,250/)).toBeTruthy();
    expect(screen.getByText(/11.*15|11 of 15|11\/15/)).toBeTruthy();
  });

  it("labels gate revenue as gross modeled ticket sales, not JSA profit", () => {
    render(<RecapAttendanceSection attendance={summary()} />);
    expect(screen.getByText(/gate/i)).toBeTruthy();
    expect(screen.queryByText(/profit/i)).toBeNull();
  });

  it("renders all 15 day entries in the day strip", () => {
    render(<RecapAttendanceSection attendance={summary()} />);
    const strip = screen.getByTestId("attendance-day-strip");
    expect(strip.children).toHaveLength(15);
  });

  it("renders final streak positions", () => {
    render(<RecapAttendanceSection attendance={summary()} />);
    expect(screen.getByText(/193/)).toBeTruthy();
    expect(screen.getByText(/278/)).toBeTruthy();
  });

  it("renders nothing when attendance is absent", () => {
    const { container } = render(<RecapAttendanceSection attendance={undefined} />);
    expect(container.firstChild).toBeNull();
  });
});
