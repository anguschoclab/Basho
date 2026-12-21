import { describe, it, expect } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import {
  createInitialLeagueAttendanceState,
  initializeBashoAttendance,
  computeConcludedLeagueAttendance,
} from "@/engine/attendance/AttendanceService";
import type { BashoAttendanceDay } from "@/engine/types/attendance";

function makeWorldWithStars(marketability: number, interest = 90) {
  const yoko = mockRikishi("y1", {
    rank: "yokozuna",
    division: "makuuchi",
    marketability,
  });
  return makeMockWorld({
    rikishi: new Map([["y1", yoko]]),
    competition: {
      attendanceState: { ...createInitialLeagueAttendanceState(), publicInterest: interest },
    },
  });
}

function dayEntry(day: number, sellThrough: number): BashoAttendanceDay {
  const sold = Math.round(10816 * sellThrough);
  return {
    day,
    ticketsSold: sold,
    turnstileAttendance: Math.round(sold * 0.95),
    ticketedCapacity: 10816,
    spectatorCapacity: 11098,
    paidSellThroughPct: sellThrough * 100,
    occupancyPct: 90,
    averageTicketPrice: 8500,
    gateRevenue: sold * 8500,
    sellout: sellThrough >= 1,
    fullHouse: true,
    demandPct: sellThrough * 100,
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

function completedBasho(world: ReturnType<typeof makeWorldWithStars>, sellThrough: number) {
  const attendance = initializeBashoAttendance(world, "hatsu");
  const days = Array.from({ length: 15 }, (_, i) => dayEntry(i + 1, sellThrough));
  return {
    ...MockFactory.createBasho({ bashoName: "hatsu", day: 15 }),
    attendance: { ...attendance, days },
  };
}

describe("public interest drift", () => {
  it("is clamped within 10-98", () => {
    const world = makeWorldWithStars(100, 98);
    const basho = completedBasho(world, 1);
    const next = computeConcludedLeagueAttendance(world, basho);
    expect(next.publicInterest).toBeLessThanOrEqual(98);
    expect(next.publicInterest).toBeGreaterThanOrEqual(10);
  });

  it("starless scandal-heavy leagues drift interest downward", () => {
    const world = makeMockWorld({
      rikishi: new Map(),
      competition: {
        attendanceState: { ...createInitialLeagueAttendanceState(), publicInterest: 50 },
      },
    });
    const heya = mockHeya("h1", { scandalScore: 95 });
    world.heyas.set("h1", heya);
    const basho = completedBasho(world as ReturnType<typeof makeWorldWithStars>, 0.4);
    const next = computeConcludedLeagueAttendance(world, basho);
    expect(next.publicInterest).toBeLessThan(50);
  });

  it("strong sell-through with marketable stars sustains or raises moderate interest", () => {
    const world = makeWorldWithStars(95, 55);
    const basho = completedBasho(world, 0.98);
    const next = computeConcludedLeagueAttendance(world, basho);
    expect(next.publicInterest).toBeGreaterThan(55);
  });

  it("applies at most once per basho via lastInterestUpdateKey", () => {
    const world = makeWorldWithStars(95, 55);
    const basho = completedBasho(world, 0.98);
    const once = computeConcludedLeagueAttendance(world, basho);
    expect(once.lastInterestUpdateKey).toBe(`${world.year}-hatsu`);

    // Second application with the key already set must be a no-op for interest.
    const worldAfter = {
      ...world,
      competition: { attendanceState: once },
    };
    const twice = computeConcludedLeagueAttendance(worldAfter, basho);
    expect(twice.publicInterest).toBe(once.publicInterest);
  });

  it("uses seeded drift — identical inputs produce identical interest movement", () => {
    const world = makeWorldWithStars(80, 60);
    const basho = completedBasho(world, 0.9);
    const a = computeConcludedLeagueAttendance(world, basho);
    const b = computeConcludedLeagueAttendance(world, basho);
    expect(a.publicInterest).toBe(b.publicInterest);
  });
});
