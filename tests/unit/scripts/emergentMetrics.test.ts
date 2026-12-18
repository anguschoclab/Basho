import { describe, it, expect } from "vitest";
import {
  evaluateEmergentBands,
  diffKimariteByDivision,
  kimariteShares,
  sekitoriStyleShares,
  archetypeHistogram,
  yokozunaDominance,
  promotionVelocityStats,
  careerLengthBuckets,
} from "../../../scripts/sim/emergentMetrics";

/**
 * Emergent-realism measurement derivations (Commit 4). Pure functions over
 * crafted inputs — the diagnostic script supplies observations; these tests
 * pin the math. The isolated bout-physics harness hits real-world kimarite
 * targets on a synthetic pool; these metrics exist because the EVOLVED
 * population is the game, and it drifts (measured inversion: hatakikomi
 * 16% vs 7% target, yorikiri 4.9% vs 29.6% over a 5-year run).
 */

describe("diffKimariteByDivision", () => {
  it("computes nonnegative per-division diffs between two captures", () => {
    const prev = {
      makuuchi: { yorikiri: 100, oshidashi: 50 },
      juryo: { yorikiri: 80 },
    };
    const curr = {
      makuuchi: { yorikiri: 130, oshidashi: 55, hatakikomi: 10 },
      juryo: { yorikiri: 80 },
      jonokuchi: { hatakikomi: 5 },
    };
    const diff = diffKimariteByDivision(prev, curr);
    expect(diff.makuuchi).toEqual({ yorikiri: 30, oshidashi: 5, hatakikomi: 10 });
    // Unchanged buckets contribute nothing.
    expect(diff.juryo ?? {}).toEqual({});
    // New divisions appear whole.
    expect(diff.jonokuchi).toEqual({ hatakikomi: 5 });
  });

  it("treats missing prior state as a full diff (first snapshot)", () => {
    const diff = diffKimariteByDivision(undefined, { makuuchi: { yorikiri: 7 } });
    expect(diff.makuuchi).toEqual({ yorikiri: 7 });
  });

  it("never emits negative counts even if a counter regresses", () => {
    const diff = diffKimariteByDivision(
      { makuuchi: { yorikiri: 100 } },
      { makuuchi: { yorikiri: 90 } }
    );
    expect(diff.makuuchi?.yorikiri ?? 0).toBe(0);
  });
});

describe("kimariteShares", () => {
  it("normalizes a bucket to shares summing to 1", () => {
    const shares = kimariteShares({ yorikiri: 30, oshidashi: 10 });
    expect(shares.yorikiri).toBeCloseTo(0.75);
    expect(shares.oshidashi).toBeCloseTo(0.25);
  });

  it("returns empty for an empty bucket", () => {
    expect(kimariteShares({})).toEqual({});
  });
});

describe("sekitoriStyleShares", () => {
  it("rolls makuuchi+juryo technique counts up by tactical family", () => {
    // yorikiri is belt (yotsu), oshidashi push (oshi), hatakikomi trick/slap-pull.
    const diff = {
      makuuchi: { yorikiri: 40, oshidashi: 30 },
      juryo: { yorikiri: 10, hatakikomi: 20 },
      jonokuchi: { yorikiri: 100 }, // excluded — not sekitori
    };
    const shares = sekitoriStyleShares(diff);
    const total = Object.values(shares).reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(1);
    // Belt: 50 yorikiri. Push: 30 oshidashi. Hatakikomi's family takes 20.
    expect(shares.belt).toBeCloseTo(0.5);
    expect(shares.push).toBeCloseTo(0.3);
  });

  it("handles unknown techniques without crashing", () => {
    const shares = sekitoriStyleShares({ makuuchi: { notarealtechnique: 5, yorikiri: 5 } });
    expect(shares.belt).toBeCloseTo(0.5);
  });
});

describe("archetypeHistogram", () => {
  it("counts actives by combat archetype with shares", () => {
    const rikishi = [
      { id: "a", combatProfile: { archetype: "yotsu" } },
      { id: "b", combatProfile: { archetype: "yotsu" } },
      { id: "c", combatProfile: { archetype: "oshi" } },
      { id: "d" }, // no profile — counted as unknown, never crashes
    ];
    const hist = archetypeHistogram(rikishi);
    expect(hist.counts.yotsu).toBe(2);
    expect(hist.counts.oshi).toBe(1);
    expect(hist.shares.yotsu).toBeCloseTo(0.5);
  });
});

describe("yokozunaDominance", () => {
  it("computes yusho share and bout win-rate from observations", () => {
    const yusho = [
      { winnerWasYokozuna: true },
      { winnerWasYokozuna: true },
      { winnerWasYokozuna: false },
      { winnerWasYokozuna: true },
    ];
    const dom = yokozunaDominance(yusho, { wins: 40, losses: 12 });
    expect(dom.yushoShare).toBeCloseTo(0.75);
    expect(dom.bashoCount).toBe(4);
    expect(dom.winRate).toBeCloseTo(40 / 52);
  });

  it("zero observations yield zero shares, never NaN", () => {
    const dom = yokozunaDominance([], { wins: 0, losses: 0 });
    expect(dom.yushoShare).toBe(0);
    expect(dom.winRate).toBe(0);
    expect(Number.isNaN(dom.yushoShare)).toBe(false);
  });
});

describe("promotionVelocityStats", () => {
  it("derives age at first juryo/makuuchi appearance from yearly observations", () => {
    // Observations are (year, id, division, age) rows accumulated by the diagnostic.
    const obs = [
      { year: 1, id: "x", division: "jonokuchi", age: 18 },
      { year: 2, id: "x", division: "juryo", age: 19 },
      { year: 3, id: "x", division: "makuuchi", age: 20 },
      { year: 1, id: "y", division: "makushita", age: 22 },
      { year: 4, id: "y", division: "juryo", age: 25 },
    ];
    const stats = promotionVelocityStats(obs);
    expect(stats.juryoDebutAges).toEqual(expect.arrayContaining([19, 25]));
    expect(stats.makuuchiDebutAges).toEqual([20]);
    expect(stats.medianJuryoDebutAge).toBeCloseTo(22);
    expect(stats.medianMakuuchiDebutAge).toBeCloseTo(20);
  });

  it("a rikishi already in makuuchi at first observation is not a debut", () => {
    const obs = [{ year: 1, id: "z", division: "makuuchi", age: 30 }];
    const stats = promotionVelocityStats(obs);
    // First observation is the baseline — cannot distinguish a debut from
    // long-time membership, so nothing is recorded.
    expect(stats.makuuchiDebutAges).toEqual([]);
  });
});

describe("careerLengthBuckets", () => {
  it("buckets career lengths in years", () => {
    const retirees = [
      { debutYear: 2000, retirementYear: 2002 }, // 2y
      { debutYear: 2000, retirementYear: 2006 }, // 6y
      { debutYear: 2000, retirementYear: 2012 }, // 12y
      { debutYear: 2000, retirementYear: 2020 }, // 20y
    ];
    const buckets = careerLengthBuckets(retirees);
    expect(buckets.under5).toBe(1);
    expect(buckets.fiveTo10).toBe(1);
    expect(buckets.tenTo15).toBe(1);
    expect(buckets.over15).toBe(1);
  });

  it("skips retirees missing debut or retirement year", () => {
    expect(careerLengthBuckets([{ debutYear: 2000 }])).toEqual({
      under5: 0,
      fiveTo10: 0,
      tenTo15: 0,
      over15: 0,
    });
  });
});

// ── Emergent gates (Commit 5) ───────────────────────────────────────────────
// WARN-level bands anchored to the real-world makuuchi frequency table
// (sumodb ≈56,600 bouts, cited in kimariteTargets.ts). Bands are deliberately
// wide — they exist to catch inversion-scale drift (hatakikomi doubling its
// share, yorikiri halving), not to police sampling noise. They WARN in the
// diagnostic report; they never hard-fail until a tuning pass establishes
// what the ecosystem can actually achieve.

describe("evaluateEmergentBands", () => {
  const inBandReadings = {
    sekitoriKimariteShares: { yorikiri: 0.28, hatakikomi: 0.07, oshidashi: 0.16 },
    sekitoriStyleShares: { belt: 0.5, push: 0.25, trick: 0.18, speed: 0.07 },
    archetypeMaxShare: 0.32,
    yokozunaYushoShare: 0.5,
    yokozunaPresent: true,
    medianJuryoDebutAge: 21,
    medianMakuuchiDebutAge: 22.5,
  };

  it("passes in-band readings with zero warnings", () => {
    expect(evaluateEmergentBands(inBandReadings)).toEqual([]);
  });

  it("flags the measured inversion — hatakikomi doubled, yorikiri halved", () => {
    const warnings = evaluateEmergentBands({
      ...inBandReadings,
      sekitoriKimariteShares: { yorikiri: 0.135, hatakikomi: 0.156, oshidashi: 0.16 },
    });
    expect(warnings.some((w) => w.includes("yorikiri"))).toBe(true);
    expect(warnings.some((w) => w.includes("hatakikomi"))).toBe(true);
  });

  it("flags a trick-family-dominated sekitori metagame", () => {
    const warnings = evaluateEmergentBands({
      ...inBandReadings,
      sekitoriStyleShares: { belt: 0.49, push: 0.16, trick: 0.305, speed: 0.045 },
    });
    expect(warnings.some((w) => w.includes("trick"))).toBe(true);
  });

  it("flags archetype mono-culture", () => {
    const warnings = evaluateEmergentBands({ ...inBandReadings, archetypeMaxShare: 0.62 });
    expect(warnings.some((w) => w.includes("archetype"))).toBe(true);
  });

  it("flags absent yokozuna dominance only when yokozuna exist", () => {
    const withY = evaluateEmergentBands({ ...inBandReadings, yokozunaYushoShare: 0.05 });
    expect(withY.some((w) => w.includes("yokozuna"))).toBe(true);
    // No yokozuna on the banzuke → dominance is vacuous, not a warning.
    const withoutY = evaluateEmergentBands({
      ...inBandReadings,
      yokozunaYushoShare: 0,
      yokozunaPresent: false,
    });
    expect(withoutY.some((w) => w.includes("yokozuna"))).toBe(false);
  });

  it("flags late promotion velocity", () => {
    const warnings = evaluateEmergentBands({
      ...inBandReadings,
      medianJuryoDebutAge: 24.5,
    });
    expect(warnings.some((w) => w.includes("juryo"))).toBe(true);
  });

  it("tolerates missing readings — sparse diagnostics never crash the gate", () => {
    expect(evaluateEmergentBands({})).toEqual([]);
  });
});
