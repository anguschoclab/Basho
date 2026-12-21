import { describe, it, expect } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import {
  createInitialLeagueAttendanceState,
  initializeBashoAttendance,
  buildAttendanceSummary,
  fillMissingAttendanceDays,
} from "@/engine/attendance/AttendanceService";
import { OPENING_SELLOUT_BASHO_STREAK } from "@/constants/engine/attendance";
import type { BashoAttendanceDay } from "@/engine/types/attendance";

function worldWithYokozuna() {
  const yoko = mockRikishi("y1", {
    rank: "yokozuna",
    division: "makuuchi",
    marketability: 85,
  });
  return makeMockWorld({
    rikishi: new Map([["y1", yoko]]),
    competition: { attendanceState: createInitialLeagueAttendanceState() },
  });
}

function dayEntry(day: number, sold: number): BashoAttendanceDay {
  return {
    day,
    ticketsSold: sold,
    turnstileAttendance: Math.round(sold * 0.95),
    ticketedCapacity: 10816,
    spectatorCapacity: 11098,
    paidSellThroughPct: (sold / 10816) * 100,
    occupancyPct: 90,
    averageTicketPrice: 8500,
    gateRevenue: sold * 8500,
    sellout: sold >= 10816,
    fullHouse: true,
    demandPct: 95,
    drivers: {
      baseDemandPct: 90,
      dayShapePct: 0,
      raceBonusPct: 0,
      cardBonusPct: 0,
      withdrawalPenaltyPct: 0,
      noisePct: 0,
    },
    selloutStreakAfter: 180 + day,
    fullHouseStreakAfter: 265 + day,
  };
}

describe("basho attendance summary aggregation", () => {
  it("totals exactly equal the sum of the 15 persisted day entries", () => {
    const world = worldWithYokozuna();
    const attendance = initializeBashoAttendance(world, "hatsu");
    const sales = Array.from({ length: 15 }, (_, i) => 9000 + i * 100);
    const days = sales.map((sold, i) => dayEntry(i + 1, sold));
    const basho = {
      ...MockFactory.createBasho({ bashoName: "hatsu", day: 15 }),
      attendance: { ...attendance, days },
    };
    const summary = buildAttendanceSummary(basho, OPENING_SELLOUT_BASHO_STREAK)!;
    expect(summary.totalTicketsSold).toBe(sales.reduce((a, b) => a + b, 0));
    expect(summary.totalAttendance).toBe(days.reduce((a, d) => a + d.turnstileAttendance, 0));
    expect(summary.totalGateRevenue).toBe(days.reduce((a, d) => a + d.gateRevenue, 0));
    expect(summary.days).toHaveLength(15);
    expect(summary.selloutDays).toBe(days.filter((d) => d.sellout).length);
    expect(summary.fullHouseDays).toBe(days.filter((d) => d.fullHouse).length);
  });

  it("computes averages from totals, not independent rules", () => {
    const world = worldWithYokozuna();
    const attendance = initializeBashoAttendance(world, "hatsu");
    const days = Array.from({ length: 15 }, (_, i) => dayEntry(i + 1, 10000));
    const basho = {
      ...MockFactory.createBasho({ bashoName: "hatsu", day: 15 }),
      attendance: { ...attendance, days },
    };
    const summary = buildAttendanceSummary(basho, OPENING_SELLOUT_BASHO_STREAK)!;
    expect(summary.averageDailyAttendance).toBeCloseTo(summary.totalAttendance / 15, 5);
  });

  it("returns undefined when the basho carries no attendance", () => {
    const basho = MockFactory.createBasho({ bashoName: "hatsu", day: 15 });
    expect(buildAttendanceSummary(basho, 0)).toBeUndefined();
  });
});

describe("defensive completion", () => {
  it("fills missing days 1-15 before aggregation without duplicating existing entries", () => {
    const world = worldWithYokozuna();
    const attendance = initializeBashoAttendance(world, "hatsu");
    const partial = {
      ...MockFactory.createBasho({ bashoName: "hatsu", day: 15 }),
      attendance: { ...attendance, days: [dayEntry(1, 10816), dayEntry(2, 10816)] },
    };
    const filled = fillMissingAttendanceDays(world, partial);
    expect(filled.attendance!.days).toHaveLength(15);
    expect(filled.attendance!.days[0].ticketsSold).toBe(10816);
    expect(filled.attendance!.days[1].ticketsSold).toBe(10816);
    const days = filled.attendance!.days.map((d) => d.day);
    expect(days).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
  });

  it("is a no-op for a complete basho", () => {
    const world = worldWithYokozuna();
    const attendance = initializeBashoAttendance(world, "hatsu");
    const days = Array.from({ length: 15 }, (_, i) => dayEntry(i + 1, 10000));
    const basho = {
      ...MockFactory.createBasho({ bashoName: "hatsu", day: 15 }),
      attendance: { ...attendance, days },
    };
    const filled = fillMissingAttendanceDays(world, basho);
    expect(JSON.stringify(filled.attendance)).toBe(JSON.stringify(basho.attendance));
  });
});
