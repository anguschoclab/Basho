// @vitest-environment node
import { describe, it, expect } from "vitest";
import { toRikishiDescriptor } from "@/engine/narrative/descriptorBands";

import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";
import { SeededRNG } from "@/engine/core/rng";
import type { Rikishi } from "@/engine/types/rikishi";

const VALID_STAT_BANDS = [
  "exceptional", "outstanding", "strong", "capable", "developing", "limited", "struggling",
];

describe("toRikishiDescriptor", () => {
  function makeRikishi(overrides: Partial<Rikishi> = {}): Rikishi {
    return createRikishiFixture("r1", {
      height: 180,
      weight: 140,
      ...overrides,
    });
  }

  it("returns RikishiDescriptor with all required bands populated", () => {
    const r = makeRikishi();
    const rng = new SeededRNG("test-desc");
    const desc = toRikishiDescriptor(rng, r, r.descriptor, r.birthYear + 30);
    for (const band of [desc.powerBand, desc.speedBand, desc.balanceBand, desc.techniqueBand]) {
      expect(VALID_STAT_BANDS).toContain(band);
    }
    expect(desc.conditionBand).toBe("peak"); // production hardcodes the legacy field
    expect(typeof desc.fatigueBand).toBe("string");
    expect(typeof desc.momentumBand).toBe("string");
  });

  it("heightBand is populated when r.height is set", () => {
    const r = makeRikishi({ height: 185 });
    const rng = new SeededRNG("test-desc");
    const desc = toRikishiDescriptor(rng, r, r.descriptor, r.birthYear + 30);
    expect(typeof desc.heightBand).toBe("string");
  });

  it("powerBand correctly maps stats.power value (not exceptional for 50)", () => {
    const r = makeRikishi();
    const rng = new SeededRNG("test-desc");
    const desc = toRikishiDescriptor(rng, r, r.descriptor, r.birthYear + 30);
    expect(desc.powerBand).not.toBe("exceptional");
  });

  it("ageBand reflects canonical world-year age, not the unmaintained age field", () => {
    // Red-first pin: production read `r.age ?? 25` — a write-once academy
    // artifact, frozen at intake for academy products and undefined (→ 25)
    // for everyone else. A 40-year-old's narrative bands must not read as a
    // prime-age athlete. Canonical age is world.year - birthYear.
    const r = makeRikishi({ birthYear: 2010 });
    const rng = new SeededRNG("test-age");
    const desc = toRikishiDescriptor(rng, r, r.descriptor, 2050);
    expect(desc.ageBand).toBe("aging");
  });

  it("injuryModifiers is empty array when rikishi is not injured", () => {
    const r = makeRikishi({ injured: false });
    const rng = new SeededRNG("test-desc");
    const desc = toRikishiDescriptor(rng, r, r.descriptor, r.birthYear + 30);
    expect(desc.injuryModifiers).toEqual([]);
  });

  it("injuryModifiers contains sidelined when severity is serious", () => {
    const r = makeRikishi({
      injured: true,
      injuryStatus: {
        type: "fracture",
        severity: "serious",
        location: "ankle",
        weeksRemaining: 4,
      },
    });
    const rng = new SeededRNG("test-desc");
    const desc = toRikishiDescriptor(rng, r, r.descriptor, r.birthYear + 30);
    expect(desc.injuryModifiers).toContain("sidelined");
  });

  it("injuryModifiers contains hampered when severity is moderate", () => {
    const r = makeRikishi({
      injured: true,
      injuryStatus: {
        type: "strain",
        severity: "moderate",
        location: "back",
        weeksRemaining: 2,
      },
    });
    const rng = new SeededRNG("test-desc");
    const desc = toRikishiDescriptor(rng, r, r.descriptor, r.birthYear + 30);
    expect(desc.injuryModifiers).toContain("hampered");
  });

  it("injuryModifiers contains taped_up when severity is minor", () => {
    const r = makeRikishi({
      injured: true,
      injuryStatus: {
        type: "contusion",
        severity: "minor",
        location: "knee",
        weeksRemaining: 1,
      },
    });
    const rng = new SeededRNG("test-desc");
    const desc = toRikishiDescriptor(rng, r, r.descriptor, r.birthYear + 30);
    expect(desc.injuryModifiers).toContain("taped_up");
  });

  it("powerBand maps to exceptional for high power stat (95)", () => {
    const r = makeRikishi({
      stats: {
        power: 95,
        technique: 50,
        speed: 50,
        weight: 140,
        stamina: 50,
        mental: 50,
        adaptability: 50,
        balance: 50,
        aggression: 50,
        experience: 10,
      },
    });
    const rng = new SeededRNG("test-desc");
    const desc = toRikishiDescriptor(rng, r, r.descriptor, r.birthYear + 30);
    expect(desc.powerBand).toBe("exceptional");
  });

  it("preserves previous band via hysteresis when value is near boundary", () => {
    const r = makeRikishi({
      stats: {
        power: 50,
        technique: 50,
        speed: 50,
        weight: 140,
        stamina: 50,
        mental: 50,
        adaptability: 50,
        balance: 50,
        aggression: 50,
        experience: 10,
      },
    });
    const rng = new SeededRNG("test-desc");
    const firstDesc = toRikishiDescriptor(rng, r, undefined, r.birthYear + 30);
    // Second call with slightly different value but same prev band should preserve band
    const r2 = makeRikishi({
      stats: {
        power: 52,
        technique: 50,
        speed: 50,
        weight: 140,
        stamina: 50,
        mental: 50,
        adaptability: 50,
        balance: 50,
        aggression: 50,
        experience: 10,
      },
    });
    const secondDesc = toRikishiDescriptor(rng, r2, firstDesc, r2.birthYear + 30);
    // With hysteresis, small changes should not cause band thrashing
    expect(secondDesc.powerBand).toBe(firstDesc.powerBand);
  });
});
