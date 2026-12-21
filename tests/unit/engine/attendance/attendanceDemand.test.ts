import { describe, it, expect } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import {
  initializeBashoAttendance,
  appendAttendanceDay,
} from "@/engine/attendance/AttendanceService";
import { createInitialLeagueAttendanceState } from "@/engine/attendance/AttendanceService";
import type { BashoName } from "@/engine/types/basho";

function leagueState(
  overrides: Partial<ReturnType<typeof createInitialLeagueAttendanceState>> = {}
) {
  return { ...createInitialLeagueAttendanceState(), ...overrides };
}

function worldWithStars(
  stars: Array<{
    id: string;
    rank: "yokozuna" | "ozeki" | "maegashira";
    marketability: number;
    isKyujo?: boolean;
  }>,
  interest = 90
) {
  const rikishi = new Map(
    stars.map((s) => [
      s.id,
      mockRikishi(s.id, {
        rank: s.rank,
        division: "makuuchi",
        marketability: s.marketability,
        isKyujo: s.isKyujo ?? false,
      }),
    ])
  );
  return makeMockWorld({
    rikishi,
    competition: { attendanceState: leagueState({ publicInterest: interest }) },
  });
}

function demandFor(world: ReturnType<typeof worldWithStars>, bashoName: BashoName = "hatsu") {
  return initializeBashoAttendance(world, bashoName);
}

describe("attendance demand inputs", () => {
  it("higher public interest raises baseline demand", () => {
    const stars = [{ id: "y1", rank: "yokozuna" as const, marketability: 70 }];
    const hot = demandFor(worldWithStars(stars, 95));
    const cold = demandFor(worldWithStars(stars, 30));
    expect(hot.baseDemandPct).toBeGreaterThan(cold.baseDemandPct);
  });

  it("active elite star power raises baseline demand vs kyujo elites", () => {
    const healthy = demandFor(
      worldWithStars([
        { id: "y1", rank: "yokozuna", marketability: 80 },
        { id: "o1", rank: "ozeki", marketability: 70 },
      ])
    );
    const kyujo = demandFor(
      worldWithStars([
        { id: "y1", rank: "yokozuna", marketability: 80, isKyujo: true },
        { id: "o1", rank: "ozeki", marketability: 70, isKyujo: true },
      ])
    );
    expect(healthy.baselineStarPower).toBeGreaterThan(kyujo.baselineStarPower);
    expect(healthy.baseDemandPct).toBeGreaterThan(kyujo.baseDemandPct);
  });

  it("absent elites produce lower demand than present elites", () => {
    const withStars = demandFor(
      worldWithStars([{ id: "y1", rank: "yokozuna", marketability: 80 }])
    );
    const noStars = demandFor(worldWithStars([]));
    expect(withStars.baseDemandPct).toBeGreaterThan(noStars.baseDemandPct);
  });

  it("Kyushu is softer than Tokyo at equal league strength", () => {
    const world = worldWithStars([{ id: "y1", rank: "yokozuna", marketability: 70 }]);
    const tokyo = demandFor(world, "hatsu");
    const kyushu = demandFor(world, "kyushu");
    expect(kyushu.baseDemandPct).toBeLessThan(tokyo.baseDemandPct);
  });

  it("scandal pressure lowers baseline demand", () => {
    const stars = [{ id: "y1", rank: "yokozuna" as const, marketability: 70 }];
    const clean = worldWithStars(stars);
    const dirty = worldWithStars(stars);
    const heya = mockHeya("h1", { scandalScore: 90, rikishiIds: ["y1"] });
    dirty.heyas.set("h1", heya);
    const cleanDemand = demandFor(clean);
    const dirtyDemand = demandFor(dirty);
    expect(dirtyDemand.baseDemandPct).toBeLessThan(cleanDemand.baseDemandPct);
  });

  it("weekday days produce lower demand than weekend days at equal baselines", () => {
    const world = worldWithStars([{ id: "y1", rank: "yokozuna", marketability: 70 }], 40);
    const base = MockFactory.createBasho({ bashoName: "hatsu" });
    const attendance = initializeBashoAttendance(world, "hatsu");
    // Day 3 (Tuesday) vs day 7 (Saturday) in a moderate/weak market where the
    // weekday penalty is not damped by boom demand.
    const weekday = appendAttendanceDay(world, { ...base, day: 3, attendance });
    const weekend = appendAttendanceDay(world, { ...base, day: 7, attendance });
    const wd = weekday.attendance!.days[0];
    const we = weekend.attendance!.days[0];
    expect(wd.drivers.dayShapePct).toBeLessThan(we.drivers.dayShapePct);
  });
});
