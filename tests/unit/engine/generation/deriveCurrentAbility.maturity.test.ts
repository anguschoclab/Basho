import { describe, it, expect, vi, afterEach } from "vitest";
import { deriveCurrentAbility } from "@/engine/generation/CandidateStats";
import { SeededRNG } from "@/engine/core/rng";
import { CA_NOISE_MEAN } from "@/constants/engine/generation";

/**
 * D26-H1 generation-coupling pin — deriveCurrentAbility consumes the same
 * maturity curve, so H1 intentionally affects generation too. Noise is
 * stubbed to exactly CA_NOISE_MEAN so the pin isolates the curve.
 * Red-first: current linear curve gives trunc(80 × 0.86) = 68 at age 33
 * instead of 73.
 */

const POTENTIAL = {
  stats: {
    power: 80, technique: 70, speed: 70, weight: 150, stamina: 70,
    mental: 60, adaptability: 70, balance: 70, aggression: 70, experience: 0,
  },
  heightCm: 180,
  weightKg: 150,
  developmentSpeed: 1,
  peakAgeOffset: 0,
  ceilingFraction: 1,
  profile: "standard" as const,
};

function deriveAt(age: number) {
  const rng = new SeededRNG(`derive-test-${age}`);
  return deriveCurrentAbility({ rng, potential: POTENTIAL, age });
}

describe("deriveCurrentAbility — H1 maturity coupling", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("physical-group power at age 33 is exactly trunc(80 × 0.9215) = 73", () => {
    vi.spyOn(SeededRNG.prototype, "gaussian").mockReturnValue(CA_NOISE_MEAN);
    expect(deriveAt(33).power).toBe(73);
  });

  it("technical-group technique at age 36 is exactly trunc(70 × 0.976) = 68", () => {
    vi.spyOn(SeededRNG.prototype, "gaussian").mockReturnValue(CA_NOISE_MEAN);
    expect(deriveAt(36).technique).toBe(68);
  });

  it("mental-group mental at age 38 is exactly trunc(60 × 0.982) = 58", () => {
    vi.spyOn(SeededRNG.prototype, "gaussian").mockReturnValue(CA_NOISE_MEAN);
    expect(deriveAt(38).mental).toBe(58);
  });

  it("height at age 30 remains exactly trunc(180 × 1) = 180", () => {
    vi.spyOn(SeededRNG.prototype, "gaussian").mockReturnValue(CA_NOISE_MEAN);
    expect(deriveAt(30).height).toBe(180);
  });

  it("weight at age 37 remains exactly trunc(150 × (1 - 10×0.005)) = 142", () => {
    vi.spyOn(SeededRNG.prototype, "gaussian").mockReturnValue(CA_NOISE_MEAN);
    expect(deriveAt(37).weight).toBe(142);
  });
});
