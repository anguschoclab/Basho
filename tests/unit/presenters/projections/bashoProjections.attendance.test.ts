import { describe, it, expect } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { projectBashoUIDigest } from "@/presenters/projections/bashoProjections";
import { assertDefined } from "@tests/helpers/assertions";
import {
  createInitialLeagueAttendanceState,
  initializeBashoAttendance,
  appendAttendanceDay,
} from "@/engine/attendance/AttendanceService";

function worldWithLiveBasho(withAttendance: boolean) {
  const yoko = mockRikishi("y1", {
    rank: "yokozuna",
    division: "makuuchi",
    marketability: 85,
  });
  const world = makeMockWorld({
    rikishi: new Map([["y1", yoko]]),
    competition: { attendanceState: createInitialLeagueAttendanceState() },
    cyclePhase: "active_basho",
  });
  let basho = MockFactory.createBasho({ bashoName: "hatsu", day: 1 });
  if (withAttendance) {
    basho = {
      ...basho,
      attendance: initializeBashoAttendance(world, "hatsu"),
    };
    basho = appendAttendanceDay(world, basho);
  }
  return {
    ...world,
    competition: {
      ...world.competition,
      basho: basho,
    },
  };
}

describe("projectBashoUIDigest — attendance projection", () => {
  it("projects the current day's persisted attendance facts", () => {
    const world = worldWithLiveBasho(true);
    const digest = projectBashoUIDigest(world);
    const proj = assertDefined(assertDefined(digest).attendance);
    expect(proj.ticketsSold).toBeGreaterThan(0);
    expect(proj.ticketedCapacity).toBe(10816);
    expect(proj.spectatorCapacity).toBe(11098);
    expect(proj.turnstileAttendance).toBeLessThanOrEqual(proj.ticketsSold);
    expect(typeof proj.sellout).toBe("boolean");
    expect(typeof proj.fullHouse).toBe("boolean");
    expect(proj.selloutStreak).toBeGreaterThanOrEqual(0);
    expect(proj.fullHouseStreak).toBeGreaterThanOrEqual(0);
  });

  it("projects attendance as undefined when the basho carries none — never a fallback", () => {
    const world = worldWithLiveBasho(false);
    const digest = projectBashoUIDigest(world);
    expect(assertDefined(digest).attendance).toBeUndefined();
  });

  it("never projects future days as recorded fact", () => {
    const world = worldWithLiveBasho(true);
    const digest = projectBashoUIDigest(world);
    // Only day 1 is finalized; the projection must reflect day 1 only.
    expect(assertDefined(assertDefined(digest).attendance).day).toBe(1);
  });
});
