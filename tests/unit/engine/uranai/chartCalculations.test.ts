import { describe, expect, it } from "vitest";
import {
  calculateEtoProfile,
  calculateFourPillars,
  calculateNineStarKi,
  calculateRokuyo,
  calculateSukuyo,
  calculateWesternSign,
  calculateYakudoshi,
  horoscopeRankingForDate,
  findNextRokuyoDate,
} from "@/engine/uranai/calculations";
import { diffDaysCivil } from "@/engine/calendar/civilDate";

const d = (year: number, month: number, day: number) => ({ year, month, day });

describe("uranai chart calculations", () => {
  it("separates modern animal-year display from solar-year chart branches", () => {
    expect(calculateEtoProfile(d(2024, 1, 15)).modernAnimal).toBe("dragon");
    expect(calculateEtoProfile(d(2024, 2, 3)).solarStemBranch.branch).toBe("rabbit");
    expect(calculateEtoProfile(d(2024, 2, 4)).solarStemBranch.branch).toBe("dragon");
  });

  it("uses counted age and explicit yakudoshi profile", () => {
    expect(calculateYakudoshi(d(2002, 6, 1), 2026, "male").countedAge).toBe(25);
    expect(calculateYakudoshi(d(2002, 6, 1), 2026, "male").phase).toBe("main");
    expect(calculateYakudoshi(d(2002, 6, 1), 2026, "female").phase).not.toBe("main");
    expect(calculateYakudoshi(d(2002, 6, 1), 2026, "unspecified").profileKnown).toBe(false);
  });

  it("computes Nine Star Ki annual stars across Risshun", () => {
    expect(calculateNineStarKi(d(2026, 2, 3)).annualStar.number).not.toBe(
      calculateNineStarKi(d(2026, 2, 4)).annualStar.number
    );
    expect(calculateNineStarKi(d(2026, 2, 4)).annualStar.number).toBeGreaterThanOrEqual(1);
    expect(calculateNineStarKi(d(2026, 2, 4)).annualStar.number).toBeLessThanOrEqual(9);
  });

  it("returns three rather than four pillars when birth time is unknown", () => {
    const partial = calculateFourPillars({ date: d(1990, 4, 15) });
    expect(partial.pillars).toHaveLength(3);
    expect(partial.hourPillarKnown).toBe(false);
    const complete = calculateFourPillars({ date: d(1990, 4, 15), time: { hour: 9, minute: 30 } });
    expect(complete.pillars).toHaveLength(4);
    expect(complete.hourPillarKnown).toBe(true);
  });

  it("computes Western signs, rokuyo and sukuyo without Gregorian modulo shortcuts", () => {
    expect(calculateWesternSign(d(1990, 3, 20))).toBe("pisces");
    expect(calculateWesternSign(d(1990, 3, 21))).toBe("aries");
    const rokuyo = calculateRokuyo(d(2027, 2, 7));
    expect(["sensho", "tomobiki", "senbu", "butsumetsu", "taian", "shakku"]).toContain(rokuyo.kind);
    expect(rokuyo.lunar.month).toBe(1);
    const sukuyo = calculateSukuyo(d(2027, 2, 7));
    expect(sukuyo.mansionIndex).toBeGreaterThanOrEqual(0);
    expect(sukuyo.mansionIndex).toBeLessThan(27);
  });

  it("applies birthplace mean-solar-time correction across midnight for precise locations", () => {
    const tokyo = calculateFourPillars({
      date: d(1990, 4, 15),
      time: { hour: 23, minute: 50 },
      birthPlace: { longitude: 139.6917, timeZoneOffsetMinutes: 540, precision: "city" },
    });
    expect(tokyo.chartDate).toEqual(d(1990, 4, 16));
    expect(tokyo.chartTime?.hour).toBe(0);
    expect(tokyo.solarTimeAdjustmentMinutes).toBeGreaterThan(15);

    const honolulu = calculateFourPillars({
      date: d(1990, 4, 15),
      time: { hour: 0, minute: 10 },
      birthPlace: { longitude: -157.8581, timeZoneOffsetMinutes: -600, precision: "city" },
    });
    expect(honolulu.chartDate).toEqual(d(1990, 4, 14));
    expect(honolulu.chartTime?.hour).toBe(23);
    expect(honolulu.solarTimeAdjustmentMinutes).toBeLessThan(-25);
  });

  it("does not fabricate solar-time precision when coordinates are unavailable", () => {
    const chart = calculateFourPillars({
      date: d(1990, 4, 15),
      time: { hour: 23, minute: 50 },
      birthPlace: { timeZoneOffsetMinutes: 540, precision: "region" },
    });
    expect(chart.chartDate).toEqual(d(1990, 4, 15));
    expect(chart.chartTime).toEqual({ hour: 23, minute: 50 });
    expect(chart.locationPrecisionApplied).toBe(false);
  });

  it("produces a complete deterministic twelve-sign daily permutation", () => {
    const ranking = horoscopeRankingForDate(d(2026, 12, 2), "seed");
    expect(ranking).toHaveLength(12);
    expect(new Set(ranking.map((r) => r.sign)).size).toBe(12);
    expect(ranking.map((r) => r.rank)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(horoscopeRankingForDate(d(2026, 12, 2), "seed")).toEqual(ranking);
  });
  it("finds the next requested rokuyō within one six-day cycle without using Gregorian modulo", () => {
    const start = { year: 2026, month: 1, day: 1 };
    const nextTaian = findNextRokuyoDate(start, "taian");
    expect(calculateRokuyo(nextTaian).kind).toBe("taian");
    expect(diffDaysCivil(start, nextTaian)).toBeGreaterThan(0);
    expect(diffDaysCivil(start, nextTaian)).toBeLessThanOrEqual(6);
  });
});
