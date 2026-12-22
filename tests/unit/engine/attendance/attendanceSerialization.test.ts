import { describe, it, expect } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createWorldFixture as makeMockWorld, createBashoFixture as makeMockBasho } from "@tests/helpers/utils/factoryCore";
import { SerializationService } from "@/engine/persistence/SerializationService";
import { assertDefined } from "@tests/helpers/assertions";
import {
  createInitialLeagueAttendanceState,
  initializeBashoAttendance,
  appendAttendanceDay,
} from "@/engine/attendance/AttendanceService";

function worldWithAttendance() {
  const yoko = mockRikishi("y1", {
    rank: "yokozuna",
    division: "makuuchi",
    marketability: 85,
  });
  const world = makeMockWorld({
    rikishi: new Map([["y1", yoko]]),
    competition: { attendanceState: createInitialLeagueAttendanceState() },
  });
  let basho: ReturnType<typeof MockFactory.createBasho> = {
    ...makeMockBasho({ bashoName: "hatsu", day: 1 }),
    attendance: initializeBashoAttendance(world, "hatsu"),
  };
  basho = appendAttendanceDay(world, basho) as typeof basho;
  basho = appendAttendanceDay(world, { ...basho, day: 2 }) as typeof basho;
  return {
    world: {
      ...world,
      competition: {
        ...world.competition,
        basho: basho,
      },
    },
    basho,
  };
}

describe("attendance serialization round-trip", () => {
  it("preserves world.competition.attendanceState", () => {
    const { world } = worldWithAttendance();
    const serialized = SerializationService.serializeWorld(world);
    const serializedAttendance = assertDefined(assertDefined(serialized.competition).attendanceState);
    const sourceAttendance = assertDefined(world.competition.attendanceState);
    expect(serializedAttendance.consecutiveSelloutDays).toBe(
      sourceAttendance.consecutiveSelloutDays
    );
    const restored = SerializationService.deserializeWorld(serialized);
    expect(restored.competition.attendanceState).toEqual(world.competition.attendanceState);
  });

  it("preserves active basho attendance including immutable day entries", () => {
    const { world, basho } = worldWithAttendance();
    const serialized = SerializationService.serializeWorld(world);
    expect(serialized.competition!.basho!.attendance!.days).toHaveLength(2);
    const restored = SerializationService.deserializeWorld(serialized);
    expect(restored.competition.basho?.attendance?.days).toHaveLength(2);
    expect(JSON.stringify(restored.competition.basho?.attendance?.days)).toBe(
      JSON.stringify(basho.attendance!.days)
    );
  });

  it("mid-basho save/load does not duplicate or restart finalized days", () => {
    const { world } = worldWithAttendance();
    const restored = SerializationService.deserializeWorld(
      SerializationService.serializeWorld(world)
    );
    // Re-finalizing the already-recorded day must be a no-op.
    const refinalized = appendAttendanceDay(restored, restored.competition.basho!);
    expect(refinalized.attendance!.days).toHaveLength(2);
  });

  it("historical BashoResult attendance rides the history array round-trip", () => {
    const { world, basho } = worldWithAttendance();
    const historyEntry = {
      id: "br-1",
      year: world.year,
      bashoNumber: 1 as const,
      bashoName: "hatsu" as const,
      yusho: "y1",
      junYusho: [],
      prizes: { yushoAmount: 10_000_000, specialPrizes: 0 },
      attendance: {
        spectatorCapacity: 11098,
        ticketedCapacity: 10816,
        totalTicketsSold: 150000,
        totalAttendance: 142500,
        averageDailyAttendance: 9500,
        averagePaidSellThroughPct: 92.5,
        averageOccupancyPct: 85.7,
        selloutDays: 10,
        fullHouseDays: 14,
        totalGateRevenue: 1275000000,
        selloutStreakAtEnd: 190,
        fullHouseStreakAtEnd: 275,
        selloutBashoStreakAtEnd: 12,
        days: basho.attendance!.days,
      },
    };
    const withHistory = { ...world, history: { ...world.history, ledger: [historyEntry] } };
    const restored = SerializationService.deserializeWorld(
      SerializationService.serializeWorld(withHistory)
    );
    expect(restored.history.ledger[0].attendance?.totalTicketsSold).toBe(150000);
    expect(restored.history.ledger[0].attendance?.selloutStreakAtEnd).toBe(190);
  });

  it("does not serialize the removed planetRating field", () => {
    const { world } = worldWithAttendance();
    const serialized = SerializationService.serializeWorld(world);
    expect("planetRating" in serialized).toBe(false);
    expect((world as Record<string, unknown>).planetRating).toBeUndefined();
  });
});
