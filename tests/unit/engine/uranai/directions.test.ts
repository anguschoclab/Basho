import { describe, expect, it } from "vitest";
import {
  bearingDirection,
  calculateDirectionalBoard,
  classifyNineStarDirection,
  evaluateJourneyDirection,
} from "@/engine/uranai/directions";

describe("Nine Star Ki directional board", () => {
  it("matches the documented 2026 annual chart", () => {
    const board = calculateDirectionalBoard({
      date: { year: 2026, month: 5, day: 20 },
      birthDate: { year: 1990, month: 5, day: 1 },
    });
    expect(board.annual.center).toBe(1);
    expect(Object.fromEntries(board.annual.directions.map((d) => [d.direction, d.star]))).toEqual({
      northwest: 2,
      west: 3,
      northeast: 4,
      south: 5,
      north: 6,
      southwest: 7,
      east: 8,
      southeast: 9,
    });
    expect(board.annual.fiveYellowDirection).toBe("south");
    expect(board.annual.darkSwordDirection).toBe("north");
    expect(board.annual.yearBreakDirection).toBe("north"); // 2026 is Horse/south; the break is opposite.
    expect(board.annual.centralNatalStar).toBe(true); // 1990 is One White, in the center in 2026: happō-fusagari.
    expect(board.annual.natalStarDirection).toBeUndefined();
    expect(board.annual.natalStarCounterDirection).toBeUndefined();
  });

  it("matches documented solar-month centers, including the previous-year Ox month", () => {
    expect(
      calculateDirectionalBoard({
        date: { year: 2027, month: 5, day: 20 },
        birthDate: { year: 1990, month: 5, day: 1 },
      }).monthly.center
    ).toBe(2);
    expect(
      calculateDirectionalBoard({
        date: { year: 2028, month: 1, day: 10 },
        birthDate: { year: 1990, month: 5, day: 1 },
      }).monthly.center
    ).toBe(3);
  });

  it("uses Kyusei cardinal 30-degree and ordinal 60-degree sectors", () => {
    expect(classifyNineStarDirection(0)).toBe("north");
    expect(classifyNineStarDirection(14.9)).toBe("north");
    expect(classifyNineStarDirection(15.1)).toBe("northeast");
    expect(classifyNineStarDirection(74.9)).toBe("northeast");
    expect(classifyNineStarDirection(75.1)).toBe("east");
    expect(classifyNineStarDirection(260)).toBe("west");
  });

  it("evaluates named malefic directions before five-element compatibility", () => {
    const board = calculateDirectionalBoard({
      date: { year: 2026, month: 5, day: 20 },
      birthDate: { year: 1990, month: 5, day: 1 },
    });
    const south = board.combined.find((d) => d.direction === "south");
    expect(south?.malefics).toContain("goosatsu");
    expect(south?.verdict).toBe("caution");
  });

  it("derives real geographic bearings and evaluates a documented city pair", () => {
    const tokyo = { latitude: 35.6762, longitude: 139.6503 };
    const osaka = { latitude: 34.6937, longitude: 135.5023 };
    expect(bearingDirection(tokyo, osaka).direction).toBe("west");
    const evaluation = evaluateJourneyDirection({
      origin: tokyo,
      destination: osaka,
      date: { year: 2026, month: 5, day: 20 },
      birthDate: { year: 1990, month: 5, day: 1 },
    });
    expect(evaluation.direction).toBe("west");
    expect(["favorable", "neutral", "caution"]).toContain(evaluation.verdict);
    expect(["favorable", "neutral", "caution"]).toContain(evaluation.annualVerdict);
    expect(["favorable", "neutral", "caution"]).toContain(evaluation.monthlyVerdict);
  });
});
