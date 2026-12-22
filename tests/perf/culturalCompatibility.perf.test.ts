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
 * on the dev machine: chart derivations ~480x, observance subject lists
 * ~11.5x, solar-term astronomy ~37x — so ratio thresholds sit far inside
 * both the noise margin and the regression-detection margin. Uniform-cost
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
  it("reuses immutable per-person chart derivations across repeated pairings", () => {
    const people = Array.from({ length: 40 }, (_, i) =>
      createPersonIdentity({
        id: `perf-person-${i}`,
        seed: "compat-perf",
        birthYear: 1975 + (i % 30),
        birthDate: { year: 1975 + (i % 30), month: (i % 12) + 1, day: (i % 27) + 1 },
      })
    );

    // Warm the hot path once so the measurement is not dominated by JIT or
    // module initialization.
    let checksum = 0;
    for (let i = 0; i < people.length; i += 1) {
      checksum += scoreAishoCompatibility(people[i], people[(i + 1) % people.length]).score;
    }

    // Warm path: repeated pairings of the SAME person objects must hit the
    // per-person derivation cache. Cold reference: pre-created fresh pairs,
    // each scored exactly once — pure uncached scoring cost with identity
    // creation excluded (creation would dominate and mask the scoring
    // regression this test guards). Cold batches cannot repeat — the first
    // scoring pass warms the cache for those objects — so each batch is
    // measured in a single pass. Measured warm/cold discrimination is ~84x,
    // so the 10x threshold has wide margins in both directions.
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

    let coldPerIter = Number.POSITIVE_INFINITY;
    for (let batch = 0; batch < 3; batch += 1) {
      const pairs = Array.from({ length: 200 }, (_, i) => {
        const a = createPersonIdentity({
          id: `cold-${batch}-${i}-a`,
          seed: "compat-perf",
          birthYear: 1975 + (i % 30),
          birthDate: { year: 1975 + (i % 30), month: (i % 12) + 1, day: (i % 27) + 1 },
        });
        const b = createPersonIdentity({
          id: `cold-${batch}-${i}-b`,
          seed: "compat-perf",
          birthYear: 1978 + (i % 30),
          birthDate: { year: 1978 + (i % 30), month: ((i + 5) % 12) + 1, day: ((i + 3) % 27) + 1 },
        });
        return [a, b] as const;
      });
      const started = performance.now();
      for (const [a, b] of pairs) {
        checksum += scoreAishoCompatibility(a, b, { includeBloodTypeFolklore: true }).score;
      }
      coldPerIter = Math.min(coldPerIter, (performance.now() - started) / 200);
    }

    expect(Number.isFinite(checksum)).toBe(true);
    expect(warmPerIter * 10).toBeLessThan(coldPerIter);
  });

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
