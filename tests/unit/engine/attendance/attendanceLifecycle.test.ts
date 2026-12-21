import { describe, it, expect } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import {
  createInitialLeagueAttendanceState,
  initializeBashoAttendance,
  appendAttendanceDay,
} from "@/engine/attendance/AttendanceService";
import { initializeBasho } from "@/engine/generation/WorldFactory";
import type { BashoState } from "@/engine/types/basho";
import { assertDefined } from "@tests/helpers/assertions";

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

describe("basho initialization integration", () => {
  it("initializeBasho attaches attendance state and finalizes day 1 for honbasho", () => {
    const world = worldWithYokozuna();
    const basho = initializeBasho(world, "hatsu");
    expect(assertDefined(basho.attendance).days).toHaveLength(1);
    expect(assertDefined(basho.attendance).days[0].day).toBe(1);
  });

  it("initializeBasho is deterministic for the same world", () => {
    const world = worldWithYokozuna();
    const a = initializeBasho(world, "hatsu");
    const b = initializeBasho(world, "hatsu");
    expect(JSON.stringify(a.attendance)).toBe(JSON.stringify(b.attendance));
  });

  it("copies entering league streaks onto the basho attendance state", () => {
    const world = worldWithYokozuna();
    const basho = initializeBasho(world, "hatsu");
    expect(basho.attendance!.enteringSelloutStreakDays).toBe(
      world.competition.attendanceState!.consecutiveSelloutDays
    );
    expect(basho.attendance!.enteringFullHouseStreakDays).toBe(
      world.competition.attendanceState!.consecutiveFullHouseDays
    );
  });
});

describe("daily finalization semantics", () => {
  function initializedBasho(world: ReturnType<typeof worldWithYokozuna>): BashoState {
    return initializeBasho(world, "hatsu");
  }

  it("appends the next day without mutating prior day entries", () => {
    const world = worldWithYokozuna();
    const basho = initializedBasho(world);
    const day1Json = JSON.stringify(basho.attendance!.days[0]);
    const day2 = appendAttendanceDay(world, { ...basho, day: 2 });
    expect(day2.attendance!.days).toHaveLength(2);
    expect(JSON.stringify(day2.attendance!.days[0])).toBe(day1Json);
    expect(day2.attendance!.days[1].day).toBe(2);
  });

  it("never appends beyond day 15", () => {
    const world = worldWithYokozuna();
    let basho = initializedBasho(world);
    for (let day = 2; day <= 15; day++) {
      basho = appendAttendanceDay(world, { ...basho, day });
    }
    expect(basho.attendance!.days).toHaveLength(15);
    const afterEnd = appendAttendanceDay(world, { ...basho, day: 16 });
    expect(afterEnd.attendance!.days).toHaveLength(15);
  });

  it("produces a complete 15-day record when advanced through the full tournament", () => {
    const world = worldWithYokozuna();
    let basho = initializedBasho(world);
    for (let day = 2; day <= 15; day++) {
      basho = appendAttendanceDay(world, { ...basho, day });
    }
    const days = basho.attendance!.days.map((d) => d.day);
    expect(days).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
  });

  it("does not disturb matches or postedThroughDay when appending attendance", () => {
    const world = worldWithYokozuna();
    const basho = initializedBasho(world);
    const withMatches: BashoState = {
      ...basho,
      day: 2,
      postedThroughDay: 3,
      matches: [
        {
          boutId: "b1",
          day: 2,
          eastRikishiId: "y1",
          westRikishiId: "y1",
        },
      ],
    };
    const next = appendAttendanceDay(world, withMatches);
    expect(next.matches).toHaveLength(1);
    expect(next.postedThroughDay).toBe(3);
  });

  it("no-ops cleanly when the basho carries no attendance state (exhibitions)", () => {
    const world = worldWithYokozuna();
    const bare = MockFactory.createBasho({ bashoName: "hatsu", day: 1, isExhibition: true });
    const next = appendAttendanceDay(world, bare);
    expect(next.attendance).toBeUndefined();
  });
});
