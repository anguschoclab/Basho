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
 * per pair. The budget is intentionally coarse — it catches algorithmic
 * re-computation without making CI sensitive to small machine noise.
 */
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

    const started = performance.now();
    for (let i = 0; i < 5_000; i += 1) {
      const result = scoreAishoCompatibility(
        people[i % people.length],
        people[(i * 7 + 3) % people.length],
        { includeBloodTypeFolklore: true }
      );
      checksum += result.score;
    }
    const elapsedMs = performance.now() - started;

    expect(Number.isFinite(checksum)).toBe(true);
    expect(elapsedMs).toBeLessThan(2.5);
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

    const started = performance.now();
    let checksum = 0;
    for (let i = 0; i < 500; i += 1) checksum += daysUntilNextCultureBreakpoint(world, date);
    const elapsedMs = performance.now() - started;

    expect(checksum).toBeGreaterThanOrEqual(0);
    expect(elapsedMs).toBeLessThan(35);
  });

  it("reuses immutable solar-term astronomy across repeated directional-board calculations", () => {
    const date = { year: 2026, month: 2, day: 20 };
    const birthDate = { year: 1994, month: 4, day: 8 };
    calculateDirectionalBoard({ date, birthDate });

    const started = performance.now();
    let directions = 0;
    for (let i = 0; i < 1_000; i += 1) {
      directions += calculateDirectionalBoard({ date, birthDate }).combined.length;
    }
    const elapsedMs = performance.now() - started;

    expect(directions).toBe(8_000);
    expect(elapsedMs).toBeLessThan(20);
  });
});
