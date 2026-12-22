import { describe, expect, it } from "vitest";
import { performance } from "node:perf_hooks";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { scoreAishoCompatibility } from "@/engine/uranai/compatibility";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { calculateDirectionalBoard } from "@/engine/uranai/directions";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { daysUntilNextCultureBreakpoint } from "@/engine/uranai/datePreparation";

/**
 * Regression guard for the weekly interaction hot path. Staff service and
 * sparring completion re-evaluate the same immutable people across many pairs;
 * their birth-chart derivations must therefore be reused instead of recomputed
 * per pair.
 *
 * Hardware-independence design (2026-12-22 triage): the original absolute
 * wall-clock budgets false-failed on shared CI runners from the first run
 * after calibration — measured CI inflation is 1.7-4x versus the dev machine
 * (e.g. observance scan 63.5ms vs 16.5ms for byte-identical engine code at
 * the calibration commit and at HEAD; zero engine regression occurred).
 * The cache-reuse invariants are now asserted as in-process warm/cold cost
 * RATIOS — machine speed cancels because both measurements scale together
 * (same pattern as the perf gate's S3/S2 normalization, fd811b9b2, and
 * scheduleCallups.perf's fast/legacy ratio). Measured discrimination margins
 * on the dev machine: pair-score reuse ~15x, observance subject lists
 * ~11.5x, solar-term astronomy ~37x — so ratio thresholds sit far inside
 * both the noise margin and the regression-detection margin. Every guard
 * in this file is sabotage-verified: with the respective cache neutralized
 * in production code, the test fails; reverted, it passes. Uniform-cost
 * regressions that cancel in the ratio belong to the hardware-normalized
 * pipeline perf gate, not to these reuse-invariant guards.
 */

function bestOf(trials: number, body: () => void): number {
  let best = Number.POSITIVE_INFINITY;
  for (let t = 0; t < trials; t += 1) {
    const started = performance.now();
    body();
    best = Math.min(best, performance.now() - started);
  }
  return best;
}
describe("cultural compatibility performance", () => {
  function makePeople(tag: string) {
    return Array.from({ length: 40 }, (_, i) =>
      createPersonIdentity({
        id: `${tag}-${i}`,
        seed: "compat-perf",
        birthYear: 1975 + (i % 30),
        birthDate: { year: 1975 + (i % 30), month: (i % 12) + 1, day: (i % 27) + 1 },
      })
    );
  }

  /** First-pass cost over all 1,560 distinct ordered pairs of 40 people —
   * every pair a pair-cache miss, with per-person derivations hitting the
   * profile cache after each person's first appearance. Fresh people per
   * trial keep the pairs first-time across trials. JIT warmup uses
   * sacrificial people so no measured pair is pre-cached. */
  function distinctPairsCostPerPair(tag: string): number {
    const sacrificial = makePeople(`${tag}-sac`);
    let checksum = 0;
    for (let i = 0; i < 200; i += 1) {
      checksum += scoreAishoCompatibility(sacrificial[i % 40], sacrificial[(i + 1) % 40], {
        includeBloodTypeFolklore: true,
      }).score;
    }
    let best = Number.POSITIVE_INFINITY;
    for (let trial = 0; trial < 3; trial += 1) {
      const fresh = makePeople(`${tag}-t${trial}`);
      const started = performance.now();
      for (let i = 0; i < 40; i += 1) {
        for (let j = 0; j < 40; j += 1) {
          if (i === j) continue;
          checksum += scoreAishoCompatibility(fresh[i], fresh[j], {
            includeBloodTypeFolklore: true,
          }).score;
        }
      }
      best = Math.min(best, performance.now() - started);
    }
    expect(Number.isFinite(checksum)).toBe(true);
    return best / (40 * 39);
  }

  it("reuses pair scores across repeated identical pairings", () => {
    const people = makePeople("pair-cache");
    let checksum = 0;
    // Warm path: the same pairings scored repeatedly must hit the pair-score
    // cache. Cold reference: first-pass distinct pairings of fixed people —
    // exactly what repeated scoring degenerates to when the pair cache
    // breaks. Measured discrimination is ~15x, so the 5x threshold has solid
    // margins in both directions.
    const warmMs = bestOf(5, () => {
      for (let i = 0; i < 5_000; i += 1) {
        const result = scoreAishoCompatibility(
          people[i % people.length],
          people[(i * 7 + 3) % people.length],
          { includeBloodTypeFolklore: true }
        );
        checksum += result.score;
      }
    });
    const warmPerIter = warmMs / 5_000;
    const coldPerIter = distinctPairsCostPerPair("pair-cold");

    expect(Number.isFinite(checksum)).toBe(true);
    expect(warmPerIter * 5).toBeLessThan(coldPerIter);
  });

  // NOTE — deliberately absent: a "per-person chart derivation reuse" guard
  // was written and then REMOVED (2026-12-22) because it cannot honestly
  // discriminate its regression. Measured with cache sabotage: breaking the
  // person-keyed profile cache raises distinct-pairing scoring cost only
  // ~1.5x (0.00073 → 0.00110 ms/pair best-of-5), because the deep date-keyed
  // calendar caches (eto/nine-star/western/sukuyo) carry the heavy computation
  // regardless — the profile cache is a thin composition layer on top. A 1.5x
  // ratio signal is below the noise floor of wall-clock measurement on shared
  // CI runners, so any threshold either false-fails on noise or passes over
  // the regression. Do not re-add a wall-clock guard for this invariant; if
  // it ever needs protection, use count-based instrumentation (derivation
  // call counts), not timing.

  it("accumulates many incremental heya-culture rows without quadratic record copying", () => {
    const effect = {
      personId: "person",
      date: { year: 2026, month: 1, day: 1 },
      expiresOn: { year: 2026, month: 1, day: 8 },
      boutEfficiency: 1,
      trainingMultiplier: 1,
      socialResponse: 0,
    } as const;

    const started = performance.now();
    const builder = createImpactBuilder("perf.culturePatchAccumulation");
    for (let i = 0; i < 1_200; i += 1) {
      builder.patchHeyaCulture("heya", {
        activeEffects: { [`person-${i}`]: { ...effect, personId: `person-${i}` } },
        interactionFamiliarity: { [`pair-${i}`]: 1 },
      });
    }
    const impact = builder.build();
    const elapsedMs = performance.now() - started;

    expect(Object.keys(impact.culturePatches?.get("heya")?.activeEffects ?? {})).toHaveLength(
      1_200
    );
    expect(
      Object.keys(impact.culturePatches?.get("heya")?.interactionFamiliarity ?? {})
    ).toHaveLength(1_200);
    expect(elapsedMs).toBeLessThan(25);
  });

  it("reuses observance subject lists across repeated cultural breakpoint scans", () => {
    const world = generateInitialWorld("culture-breakpoint-perf");
    const date = { year: 2026, month: 1, day: 1 };
    for (let i = 0; i < 20; i += 1) daysUntilNextCultureBreakpoint(world, date);

    // Warm path: repeated scans of the same unmutated world must hit the
    // per-heya subject-list cache. Cold reference: a world whose
    // personIdentities reference is swapped per call, which busts the
    // reference-equality validation and forces a full subject-list rebuild
    // per scan (coupled to the cache validation internals by necessity —
    // if validation semantics change, re-examine this test). The clone is
    // built OUTSIDE the timed region so only scan cost is compared.
    // Measured warm/cold discrimination is ~11.5x, so the 3x threshold has
    // solid margins in both directions.
    let checksum = 0;
    const warmMs = bestOf(5, () => {
      for (let i = 0; i < 500; i += 1) checksum += daysUntilNextCultureBreakpoint(world, date);
    });
    const warmPerIter = warmMs / 500;

    let coldPerIter = Number.POSITIVE_INFINITY;
    for (let batch = 0; batch < 3; batch += 1) {
      const busted = Array.from(
        { length: 20 },
        () => ({ ...world, personIdentities: new Map(world.personIdentities) }) as typeof world
      );
      const started = performance.now();
      for (const bustedWorld of busted) {
        checksum += daysUntilNextCultureBreakpoint(bustedWorld, date);
      }
      coldPerIter = Math.min(coldPerIter, (performance.now() - started) / 20);
    }

    expect(checksum).toBeGreaterThanOrEqual(0);
    expect(warmPerIter * 3).toBeLessThan(coldPerIter);
  });

  it("reuses immutable solar-term astronomy across repeated directional-board calculations", () => {
    const date = { year: 2026, month: 2, day: 20 };
    const birthDate = { year: 1994, month: 4, day: 8 };
    calculateDirectionalBoard({ date, birthDate });

    // Warm path: repeated same-date boards reuse the per-year solar-term
    // astronomy cache. Cold reference: distinct YEARS per call — the
    // astronomy is keyed by year, so each novel year is a genuine cache miss
    // (distinct months within one year would NOT discriminate: they share
    // the same warm year cache — verified by measurement). Years stay inside
    // the calendar service's supported 1900-2100 range including its one-year
    // lookback. Measured warm/cold discrimination is ~37x, so the 8x
    // threshold has wide margins in both directions.
    let directions = 0;
    const warmMs = bestOf(5, () => {
      for (let i = 0; i < 1_000; i += 1) {
        directions += calculateDirectionalBoard({ date, birthDate }).combined.length;
      }
    });
    const warmPerIter = warmMs / 1_000;

    let coldPerIter = Number.POSITIVE_INFINITY;
    for (let batch = 0; batch < 3; batch += 1) {
      const started = performance.now();
      for (let i = 0; i < 60; i += 1) {
        const novel = { year: 1920 + batch * 60 + i, month: 2, day: 20 };
        directions += calculateDirectionalBoard({ date: novel, birthDate }).combined.length;
      }
      coldPerIter = Math.min(coldPerIter, (performance.now() - started) / 60);
    }

    expect(directions).toBe(5 * 1_000 * 8 + 3 * 60 * 8);
    expect(calculateDirectionalBoard({ date, birthDate }).combined).toHaveLength(8);
    expect(warmPerIter * 8).toBeLessThan(coldPerIter);
  });
});
