import { describe, it, expect } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import {
  initializeBashoAttendance,
  appendAttendanceDay,
} from "@/engine/attendance/AttendanceService";
import { VENUE_ATTENDANCE_PROFILES } from "@/constants/engine/attendance";
import type { BashoState } from "@/engine/types/basho";

function worldWithElites() {
  const yoko = mockRikishi("yoko1", {
    rank: "yokozuna",
    division: "makuuchi",
    marketability: 80,
  });
  const ozeki = mockRikishi("oz1", {
    rank: "ozeki",
    division: "makuuchi",
    marketability: 60,
  });
  return makeMockWorld({
    rikishi: new Map([
      ["yoko1", yoko],
      ["oz1", ozeki],
    ]),
  });
}

function honbashoWithAttendance(
  world: ReturnType<typeof worldWithElites>,
  bashoName: BashoState["bashoName"] = "hatsu"
): BashoState {
  const basho = MockFactory.createBasho({ bashoName, day: 1 });
  return { ...basho, attendance: initializeBashoAttendance(world, bashoName) };
}

describe("attendance model — determinism and capacity invariants", () => {
  it("produces byte-identical output for the same world/seed/basho/day", () => {
    const world = worldWithElites();
    const bashoA = honbashoWithAttendance(world);
    const bashoB = honbashoWithAttendance(world);

    const nextA = appendAttendanceDay(world, bashoA);
    const nextB = appendAttendanceDay(world, bashoB);

    expect(JSON.stringify(nextA.attendance)).toBe(JSON.stringify(nextB.attendance));
  });

  it("never sells more tickets than ticketed capacity", () => {
    const world = worldWithElites();
    let basho = honbashoWithAttendance(world);
    for (let day = 1; day <= 15; day++) {
      basho = appendAttendanceDay(world, { ...basho, day });
    }
    for (const entry of basho.attendance!.days) {
      expect(entry.ticketsSold).toBeLessThanOrEqual(entry.ticketedCapacity);
      expect(entry.ticketsSold).toBeGreaterThanOrEqual(0);
    }
  });

  it("never exceeds spectator capacity or sold tickets at the turnstile", () => {
    const world = worldWithElites();
    let basho = honbashoWithAttendance(world);
    for (let day = 1; day <= 15; day++) {
      basho = appendAttendanceDay(world, { ...basho, day });
    }
    for (const entry of basho.attendance!.days) {
      expect(entry.turnstileAttendance).toBeLessThanOrEqual(entry.spectatorCapacity);
      expect(entry.turnstileAttendance).toBeLessThanOrEqual(entry.ticketsSold);
      expect(entry.turnstileAttendance).toBeGreaterThanOrEqual(0);
    }
  });

  it("sellout means ticketsSold >= ticketedCapacity exactly", () => {
    const world = worldWithElites();
    let basho = honbashoWithAttendance(world);
    for (let day = 1; day <= 15; day++) {
      basho = appendAttendanceDay(world, { ...basho, day });
    }
    for (const entry of basho.attendance!.days) {
      expect(entry.sellout).toBe(entry.ticketsSold >= entry.ticketedCapacity);
    }
  });

  it("full house means occupancy meets the persisted threshold, independent of sellout", () => {
    const world = worldWithElites();
    let basho = honbashoWithAttendance(world);
    for (let day = 1; day <= 15; day++) {
      basho = appendAttendanceDay(world, { ...basho, day });
    }
    const threshold = basho.attendance!.fullHouseThresholdPct;
    for (const entry of basho.attendance!.days) {
      const occupancyPct = (entry.turnstileAttendance / entry.spectatorCapacity) * 100;
      expect(entry.fullHouse).toBe(occupancyPct >= threshold - 0.051);
    }
  });

  it("stores revenue as ticketsSold × averageTicketPrice", () => {
    const world = worldWithElites();
    const basho = appendAttendanceDay(world, honbashoWithAttendance(world));
    const entry = basho.attendance!.days[0];
    expect(entry.gateRevenue).toBe(entry.ticketsSold * entry.averageTicketPrice);
  });

  it("is idempotent — finalizing the same day twice never duplicates or mutates the entry", () => {
    const world = worldWithElites();
    const once = appendAttendanceDay(world, honbashoWithAttendance(world));
    const twice = appendAttendanceDay(world, once);
    expect(twice.attendance!.days).toHaveLength(1);
    expect(JSON.stringify(twice.attendance!.days[0])).toBe(
      JSON.stringify(once.attendance!.days[0])
    );
  });

  it("uses the venue profile capacities for the basho venue", () => {
    const world = worldWithElites();
    const basho = appendAttendanceDay(world, honbashoWithAttendance(world, "kyushu"));
    const entry = basho.attendance!.days[0];
    const profile = VENUE_ATTENDANCE_PROFILES.kyushu;
    expect(entry.ticketedCapacity).toBe(profile.ticketedCapacity);
    expect(entry.spectatorCapacity).toBe(profile.spectatorCapacity);
  });

  it("persists percentage points rounded to at most one decimal", () => {
    const world = worldWithElites();
    const basho = appendAttendanceDay(world, honbashoWithAttendance(world));
    const entry = basho.attendance!.days[0];
    for (const pct of [entry.paidSellThroughPct, entry.occupancyPct, entry.demandPct]) {
      expect(Math.round(pct * 10) / 10).toBeCloseTo(pct, 5);
    }
  });
});
