import { describe, it, expect } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import {
  createInitialLeagueAttendanceState,
  initializeBashoAttendance,
  appendAttendanceDay,
  computeConcludedLeagueAttendance,
  buildAttendanceSummary,
} from "@/engine/attendance/AttendanceService";
import {
  OPENING_SELLOUT_STREAK_DAYS,
  OPENING_FULL_HOUSE_STREAK_DAYS,
  OPENING_SELLOUT_BASHO_STREAK,
  OPENING_PUBLIC_INTEREST,
} from "@/constants/engine/attendance";
import { assertDefined } from "@tests/helpers/assertions";

function worldWithYokozuna() {
  const yoko = mockRikishi("y1", {
    rank: "yokozuna",
    division: "makuuchi",
    marketability: 90,
  });
  return makeMockWorld({
    rikishi: new Map([["y1", yoko]]),
    competition: { attendanceState: createInitialLeagueAttendanceState() },
  });
}

function forceSelloutDay(day: number, prevSellout: number, prevFullHouse: number) {
  return {
    day,
    ticketsSold: 10816,
    turnstileAttendance: 10275,
    ticketedCapacity: 10816,
    spectatorCapacity: 11098,
    paidSellThroughPct: 100,
    occupancyPct: 92.6,
    averageTicketPrice: 8500,
    gateRevenue: 10816 * 8500,
    sellout: true,
    fullHouse: true,
    demandPct: 110,
    drivers: {
      baseDemandPct: 100,
      dayShapePct: 5,
      raceBonusPct: 0,
      cardBonusPct: 0,
      withdrawalPenaltyPct: 0,
      noisePct: 5,
    },
    selloutStreakAfter: prevSellout + 1,
    fullHouseStreakAfter: prevFullHouse + 1,
  };
}

describe("league attendance opening state", () => {
  it("starts in the 2026 boom canon", () => {
    const state = createInitialLeagueAttendanceState();
    expect(state.publicInterest).toBe(OPENING_PUBLIC_INTEREST);
    expect(state.consecutiveSelloutDays).toBe(OPENING_SELLOUT_STREAK_DAYS);
    expect(state.consecutiveFullHouseDays).toBe(OPENING_FULL_HOUSE_STREAK_DAYS);
    expect(state.consecutiveSelloutBasho).toBe(OPENING_SELLOUT_BASHO_STREAK);
  });

  it("seeds neutral trailing gate revenue so the opening economy is neither windfall nor penalty", () => {
    const state = createInitialLeagueAttendanceState();
    expect(state.trailingGateRevenue).toHaveLength(6);
    const sum = state.trailingGateRevenue.reduce((a, b) => a + b, 0);
    expect(sum).toBeGreaterThan(5_000_000_000);
    expect(sum).toBeLessThan(7_000_000_000);
  });
});

describe("streak continuation across days and basho boundaries", () => {
  it("day entries continue from the entering league streak on day 1", () => {
    const world = worldWithYokozuna();
    const basho = {
      ...MockFactory.createBasho({ bashoName: "hatsu", day: 1 }),
      attendance: initializeBashoAttendance(world, "hatsu"),
    };
    const next = appendAttendanceDay(world, basho);
    const entry = next.attendance!.days[0];
    if (entry.sellout) {
      expect(entry.selloutStreakAfter).toBe(OPENING_SELLOUT_STREAK_DAYS + 1);
    } else {
      expect(entry.selloutStreakAfter).toBe(0);
    }
  });

  it("a non-sellout day resets the sellout streak but not the full-house streak unless occupancy also drops", () => {
    const world = worldWithYokozuna();
    const state = createInitialLeagueAttendanceState();
    const bashoAttendance = {
      ...initializeBashoAttendance(world, "hatsu"),
      days: [
        {
          ...forceSelloutDay(1, state.consecutiveSelloutDays, state.consecutiveFullHouseDays),
          sellout: false,
          fullHouse: true,
          ticketsSold: 10000,
          selloutStreakAfter: 0,
          fullHouseStreakAfter: state.consecutiveFullHouseDays + 1,
        },
      ],
    };
    const basho = {
      ...MockFactory.createBasho({ bashoName: "hatsu", day: 2 }),
      attendance: bashoAttendance,
    };
    const next = appendAttendanceDay(world, basho);
    const day2 = next.attendance!.days[1];
    if (day2.sellout) {
      expect(day2.selloutStreakAfter).toBe(1);
    } else {
      expect(day2.selloutStreakAfter).toBe(0);
    }
  });

  it("consecutiveSelloutBasho increments only on a 15/15 sellout tournament", () => {
    const world = worldWithYokozuna();
    const attendance = initializeBashoAttendance(world, "hatsu");
    const fullSelloutDays = Array.from({ length: 15 }, (_, i) =>
      forceSelloutDay(i + 1, OPENING_SELLOUT_STREAK_DAYS + i, OPENING_FULL_HOUSE_STREAK_DAYS + i)
    );
    const basho = {
      ...MockFactory.createBasho({ bashoName: "hatsu", day: 15 }),
      attendance: { ...attendance, days: fullSelloutDays },
    };
    const nextState = computeConcludedLeagueAttendance(world, basho);
    expect(nextState.consecutiveSelloutBasho).toBe(OPENING_SELLOUT_BASHO_STREAK + 1);

    const interruptedDays = fullSelloutDays.map((d, i) =>
      i === 7 ? { ...d, sellout: false, ticketsSold: 9000, selloutStreakAfter: 0 } : d
    );
    const brokenBasho = { ...basho, attendance: { ...attendance, days: interruptedDays } };
    const brokenState = computeConcludedLeagueAttendance(world, brokenBasho);
    expect(brokenState.consecutiveSelloutBasho).toBe(0);
  });

  it("basho conclusion adopts the final day's streak positions", () => {
    const world = worldWithYokozuna();
    const attendance = initializeBashoAttendance(world, "hatsu");
    const days = Array.from({ length: 15 }, (_, i) =>
      forceSelloutDay(i + 1, OPENING_SELLOUT_STREAK_DAYS + i, OPENING_FULL_HOUSE_STREAK_DAYS + i)
    );
    const basho = {
      ...MockFactory.createBasho({ bashoName: "hatsu", day: 15 }),
      attendance: { ...attendance, days },
    };
    const nextState = computeConcludedLeagueAttendance(world, basho);
    expect(nextState.consecutiveSelloutDays).toBe(days[14].selloutStreakAfter);
    expect(nextState.consecutiveFullHouseDays).toBe(days[14].fullHouseStreakAfter);
  });

  it("trailing gate revenue rolls forward and caps at six entries", () => {
    const world = worldWithYokozuna();
    const attendance = initializeBashoAttendance(world, "hatsu");
    const days = Array.from({ length: 15 }, (_, i) =>
      forceSelloutDay(i + 1, OPENING_SELLOUT_STREAK_DAYS + i, OPENING_FULL_HOUSE_STREAK_DAYS + i)
    );
    const basho = {
      ...MockFactory.createBasho({ bashoName: "hatsu", day: 15 }),
      attendance: { ...attendance, days },
    };
    const nextState = computeConcludedLeagueAttendance(world, basho);
    expect(nextState.trailingGateRevenue).toHaveLength(6);
    const expectedTotal = days.reduce((sum, d) => sum + d.gateRevenue, 0);
    expect(nextState.trailingGateRevenue[5]).toBe(expectedTotal);
  });

  it("summary records the final sellout-basho streak position", () => {
    const world = worldWithYokozuna();
    const attendance = initializeBashoAttendance(world, "hatsu");
    const days = Array.from({ length: 15 }, (_, i) =>
      forceSelloutDay(i + 1, OPENING_SELLOUT_STREAK_DAYS + i, OPENING_FULL_HOUSE_STREAK_DAYS + i)
    );
    const basho = {
      ...MockFactory.createBasho({ bashoName: "hatsu", day: 15 }),
      attendance: { ...attendance, days },
    };
    const summary = buildAttendanceSummary(basho, OPENING_SELLOUT_BASHO_STREAK);
    expect(assertDefined(summary).selloutBashoStreakAtEnd).toBe(OPENING_SELLOUT_BASHO_STREAK + 1);
    expect(assertDefined(summary).selloutStreakAtEnd).toBe(days[14].selloutStreakAfter);
  });
});
