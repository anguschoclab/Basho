import { describe, it, expect } from "vitest";
import { calculateAgeDecay } from "@/engine/training/TrainingMath";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";

/**
 * D26-H1 cross-channel contract — the proportional age-decay channel.
 *
 * `calculateAgeDecay` reads `declinePerYear` from the same ATTRIBUTE_PEAK
 * rows H1 edits, so the curve change rescales this second channel as an
 * accepted side effect. This file pins the exact intended shape:
 *  - decay stays proportional linear-only: no late-years acceleration ever
 *    enters this channel (age 30 and age 36 produce identical decay)
 *  - the rates are the H1-edited ones (physical 0.008, technical 0.004,
 *    mental 0.003) — pre-H1 red because the current physical rate is 0.02
 */

const YEAR = 2100;

function rikishiAt(age: number, stats: Record<string, number>) {
  return createRikishiFixture(`decay-${age}`, {
    birthYear: YEAR - age,
    stats,
    potential: {
      developmentSpeed: 1,
      peakAgeOffset: 0,
    },
  });
}

describe("calculateAgeDecay — H1 cross-channel contract", () => {
  it("physical age 30, current power 70: exactly -(70 × 0.008) / 52 per week", () => {
    const r = rikishiAt(30, { power: 70 });
    const decay = calculateAgeDecay(r, YEAR);
    expect(decay.power).toBeCloseTo(-(70 * 0.008) / 52, 10);
  });

  it("shape separation: identical decay at age 36 as at age 30 — acceleration never enters this channel", () => {
    const at30 = calculateAgeDecay(rikishiAt(30, { power: 70 }), YEAR);
    const at36 = calculateAgeDecay(rikishiAt(36, { power: 70 }), YEAR);
    expect(at36.power).toBe(at30.power);
  });

  it("technical age 38 (y=8 past peak 30), current technique 60: exactly -(60 × 0.004) / 52", () => {
    const r = rikishiAt(38, { technique: 60 });
    const decay = calculateAgeDecay(r, YEAR);
    expect(decay.technique).toBeCloseTo(-(60 * 0.004) / 52, 10);
  });

  it("mental age 40 (y=8 past peak 32), current mental 60: exactly -(60 × 0.003) / 52", () => {
    const r = rikishiAt(40, { mental: 60 });
    const decay = calculateAgeDecay(r, YEAR);
    expect(decay.mental).toBeCloseTo(-(60 * 0.003) / 52, 10);
  });

  it("pre-peak rikishi (physical age 24) produces exactly zero decay in every key", () => {
    const r = rikishiAt(24, { power: 70, speed: 70, technique: 70, mental: 70 });
    const decay = calculateAgeDecay(r, YEAR);
    for (const v of Object.values(decay)) {
      expect(v).toBe(0);
    }
  });

  it("missing birthYear produces exactly zero decay in every key", () => {
    const r = createRikishiFixture("decay-nobirth", {
      stats: { power: 70 },
      birthYear: undefined,
    });
    const decay = calculateAgeDecay(r, YEAR);
    for (const v of Object.values(decay)) {
      expect(v).toBe(0);
    }
  });

  it("size groups never appear in the output keys", () => {
    const r = rikishiAt(35, { power: 70 });
    const decay = calculateAgeDecay(r, YEAR);
    expect(decay).not.toHaveProperty("size_weight");
    expect(decay).not.toHaveProperty("size_height");
    expect(decay).not.toHaveProperty("weight");
    expect(decay).not.toHaveProperty("height");
  });
});
