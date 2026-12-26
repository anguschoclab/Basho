import { describe, it, expect } from "vitest";
import { maturityFactor } from "@/constants/engine/development";

/**
 * D26-H1 curve-shape contract — convex post-peak decline.
 *
 * Pins the exact H1 redesign: flatter early veteran years, accelerating late
 * cliff. The pre-peak rise is unchanged; post-peak loss is
 * `declinePerYear*y + accelerationPerYearSquared * max(0, y - startYears)^2`
 * with a 0.4 floor. Red-first: current linear decline fails the post-peak
 * expectations (physical 33 currently 0.86 rather than 0.9215; physical 41
 * currently 0.7 rather than 0.5775).
 */

const std = { developmentSpeed: 1, peakAgeOffset: 0 };

function mf(age: number, group: Parameters<typeof maturityFactor>[0]["group"], speed = 1, offset = 0) {
  return maturityFactor({ age, group, developmentSpeed: speed, peakAgeOffset: offset });
}

describe("maturityFactor — H1 convex post-peak shape (standard profile)", () => {
  it.each([
    // physical: base 0.008/yr, acceleration 0.0025/yr² after grace year 4
    [30, "physical" as const, 0.968],
    [33, "physical" as const, 0.9215],
    [36, "physical" as const, 0.83],
    [41, "physical" as const, 0.5775],
    [44, "physical" as const, 0.4], // floor binds
    // technical: base 0.004/yr, acceleration 0.002/yr² after grace year 6
    [36, "technical" as const, 0.976],
    [40, "technical" as const, 0.928],
    [45, "technical" as const, 0.778],
    // mental: base 0.003/yr, acceleration 0.0015/yr² after grace year 6
    [38, "mental" as const, 0.982],
    [42, "mental" as const, 0.946],
    [45, "mental" as const, 0.8875],
  ])("age %i %s = %f", (age, group, expected) => {
    expect(maturityFactor({ age, group, ...std })).toBeCloseTo(expected, 6);
  });

  it("pre-peak rise regression: physical age 20 = 0.6 + 0.4*sqrt(5/11)", () => {
    expect(mf(20, "physical")).toBeCloseTo(0.6 + 0.4 * Math.sqrt(5 / 11), 6);
  });

  it("pre-peak rise regression: technical age 20 = 0.5 + 0.5*sqrt(5/15)", () => {
    expect(mf(20, "technical")).toBeCloseTo(0.5 + 0.5 * Math.sqrt(5 / 15), 6);
  });

  it("pre-peak rise regression: mental age 20 = 0.45 + 0.55*sqrt(5/17)", () => {
    expect(mf(20, "mental")).toBeCloseTo(0.45 + 0.55 * Math.sqrt(5 / 17), 6);
  });

  it("post-peak annual loss is convex: physical loss 36→37 exceeds loss 30→31", () => {
    const earlyLoss = mf(30, "physical") - mf(31, "physical");
    const lateLoss = mf(36, "physical") - mf(37, "physical");
    expect(lateLoss).toBeGreaterThan(earlyLoss);
  });

  it("profile offsets shift the whole curve: prodigy age 27 = standard age 30", () => {
    // prodigy: developmentSpeed 1.4, peakAgeOffset -3 → effective peak 23; age 27 is y=4
    const prodigy27 = mf(27, "physical", 1.4, -3);
    expect(prodigy27).toBeCloseTo(0.968, 6);
    expect(prodigy27).toBeCloseTo(mf(30, "physical", 1, 0), 10);
  });

  it("developmentSpeed affects rise but never decline: age 30 identical at speed 1 and 2", () => {
    expect(mf(30, "physical", 1, 0)).toBeCloseTo(0.968, 6);
    expect(mf(30, "physical", 2, 0)).toBeCloseTo(0.968, 6);
  });

  it("developmentSpeed affects rise: age 20 exact values per speed", () => {
    expect(mf(20, "physical", 1, 0)).toBeCloseTo(0.8696799453852968, 6);
    expect(mf(20, "physical", 2, 0)).toBeCloseTo(0.981385035698237, 6);
  });

  it("size_weight at age 37 remains exactly the unchanged linear result 1 - 10*0.005", () => {
    expect(mf(37, "size_weight")).toBeCloseTo(0.95, 10);
  });

  it("size_height post-peak remains exactly 1 (no height decline)", () => {
    expect(mf(30, "size_height")).toBe(1);
    expect(mf(45, "size_height")).toBe(1);
  });
});
