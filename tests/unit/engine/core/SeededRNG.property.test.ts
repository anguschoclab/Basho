import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { SeededRNG, rngFromSeed } from "@/engine/core/rng";

/**
 * Property tests for the seeded RNG contract — the engine's determinism
 * foundation. Complements the example-based RNGRegistry tests by checking
 * universal invariants over generated inputs rather than hand-picked cases.
 *
 * Integer ranges are constrained to |v| < 2^31: with extreme ranges
 * (>~2^52), float rounding of `next() * range` can theoretically land on
 * the boundary — far outside anything the engine ever rolls.
 */

const NUM_RUNS = 50;

/** realistic int() ranges: ordered pairs within engine-plausible magnitudes */
const rangeArb = fc
  .tuple(
    fc.integer({ min: -(2 ** 31), max: 2 ** 31 }),
    fc.integer({ min: -(2 ** 31), max: 2 ** 31 })
  )
  .map(([a, b]): [number, number] => (a <= b ? [a, b] : [b, a]));

const seedArb = fc.string({ minLength: 0, maxLength: 40 });

function stream(rng: SeededRNG, n: number): number[] {
  return Array.from({ length: n }, () => rng.next());
}

describe("SeededRNG properties", () => {
  it("next() always lands in [0, 1)", async () => {
    await fc.assert(
      fc.property(seedArb, (seed) => {
        const rng = new SeededRNG(seed);
        for (let i = 0; i < 20; i++) {
          const v = rng.next();
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThan(1);
        }
      }),
      { numRuns: NUM_RUNS }
    );
  });

  it("int(min, max) stays within [min, max] inclusive and returns integers", async () => {
    await fc.assert(
      fc.property(seedArb, rangeArb, (seed, [min, max]) => {
        const rng = new SeededRNG(seed);
        for (let i = 0; i < 10; i++) {
          const v = rng.int(min, max);
          expect(Number.isInteger(v)).toBe(true);
          expect(v).toBeGreaterThanOrEqual(min);
          expect(v).toBeLessThanOrEqual(max);
        }
      }),
      { numRuns: NUM_RUNS }
    );
  });

  it("int(n, n) always returns n", async () => {
    await fc.assert(
      fc.property(seedArb, fc.integer({ min: -(2 ** 31), max: 2 ** 31 }), (seed, n) => {
        const rng = new SeededRNG(seed);
        expect(rng.int(n, n)).toBe(n);
      }),
      { numRuns: NUM_RUNS }
    );
  });

  it("bool(0) is always false and bool(1) is always true", async () => {
    await fc.assert(
      fc.property(seedArb, (seed) => {
        const rng = new SeededRNG(seed);
        for (let i = 0; i < 10; i++) {
          expect(rng.bool(0)).toBe(false);
        }
        const rng2 = new SeededRNG(seed);
        for (let i = 0; i < 10; i++) {
          expect(rng2.bool(1)).toBe(true);
        }
      }),
      { numRuns: NUM_RUNS }
    );
  });

  it("same seed produces byte-identical streams across instances", async () => {
    await fc.assert(
      fc.property(seedArb, (seed) => {
        const a = stream(rngFromSeed(seed, "training", "drill"), 20);
        const b = stream(rngFromSeed(seed, "training", "drill"), 20);
        expect(a).toEqual(b);
      }),
      { numRuns: NUM_RUNS }
    );
  });

  it("distinct subsystem/label namespaces produce distinct streams", async () => {
    await fc.assert(
      fc.property(
        seedArb,
        fc
          .tuple(
            fc.string({ minLength: 1, maxLength: 20 }),
            fc.string({ minLength: 1, maxLength: 20 })
          )
          .filter(([a, b]) => a !== b),
        (seed, [labelA, labelB]) => {
          const a = stream(rngFromSeed(seed, "subsys", labelA), 10);
          const b = stream(rngFromSeed(seed, "subsys", labelB), 10);
          expect(a).not.toEqual(b);
        }
      ),
      { numRuns: NUM_RUNS }
    );
  });

  it("pick always returns a member of the array", async () => {
    await fc.assert(
      fc.property(seedArb, fc.array(fc.integer(), { minLength: 1, maxLength: 30 }), (seed, arr) => {
        const rng = new SeededRNG(seed);
        for (let i = 0; i < 10; i++) {
          expect(arr).toContain(rng.pick(arr));
        }
      }),
      { numRuns: NUM_RUNS }
    );
  });

  it("shuffle preserves the exact multiset of elements", async () => {
    await fc.assert(
      fc.property(seedArb, fc.array(fc.integer(), { maxLength: 50 }), (seed, arr) => {
        const rng = new SeededRNG(seed);
        const copy = [...arr];
        rng.shuffle(copy);
        expect(copy.length).toBe(arr.length);
        expect([...copy].sort((x, y) => x - y)).toEqual([...arr].sort((x, y) => x - y));
      }),
      { numRuns: NUM_RUNS }
    );
  });

  it("uuid is prefixed correctly and unique within a stream", async () => {
    await fc.assert(
      fc.property(seedArb, (seed) => {
        const rng = new SeededRNG(seed);
        const ids = new Set<string>();
        for (let i = 0; i < 30; i++) {
          const id = rng.uuid("evt");
          expect(id).toMatch(/^evt-[0-9A-F]{8}$/);
          expect(ids.has(id)).toBe(false);
          ids.add(id);
        }
      }),
      { numRuns: NUM_RUNS }
    );
  });
});
