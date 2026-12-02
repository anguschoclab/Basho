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
} from "@/engine/uranai/calculations";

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
    expect(calculateNineStarKi(d(2026, 2, 3)).annualStar.number).not.toBe(calculateNineStarKi(d(2026, 2, 4)).annualStar.number);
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

  it("produces a complete deterministic twelve-sign daily permutation", () => {
    const ranking = horoscopeRankingForDate(d(2026, 12, 2), "seed");
    expect(ranking).toHaveLength(12);
    expect(new Set(ranking.map((r) => r.sign)).size).toBe(12);
    expect(ranking.map((r) => r.rank)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(horoscopeRankingForDate(d(2026, 12, 2), "seed")).toEqual(ranking);
  });
});
