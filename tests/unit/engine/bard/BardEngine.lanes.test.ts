/**
 * Characterization tests for the BardEngine anti-repetition lane cache.
 *
 * Written BEFORE the lane storage conversion (array FIFO + parallel Set
 * mirror — test-first gate of the perf campaign). The lane logic only runs
 * when NODE_ENV !== "test" (resolve() skips it in test env to avoid module-
 * state pollution), so these tests explicitly flip the env var per call.
 *
 * Mechanics under test: lanes are FIFO windows of the last ≤50 templates per
 * rng seed. Duplicates are possible (the same template pushed twice occupies
 * two slots) and there is no move-to-front on hit — membership is the only
 * query. The exact pick sequence for a fixed seed/path series is pinned as a
 * snapshot; ANY semantic drift in windowing, dedupe, or eviction order will
 * diverge it.
 */
import { describe, it, expect, afterEach } from "vitest";
import { BardEngine } from "@/engine/bard/BardEngine";
import { SeededRNG } from "@/engine/core/rng";

/** Two-option path — maximal anti-repetition pressure. */
const PATH = "chains.academy_scandal.s0_summary" as never;

function resolveInProd(seed: string, path: string = PATH): string {
  const prev = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    return BardEngine.resolve(new SeededRNG(seed), path as never, {}).id;
  } finally {
    process.env.NODE_ENV = prev;
  }
}

afterEach(() => {
  BardEngine.resetCache();
});

describe("BardEngine lane anti-repetition", () => {
  it("pick sequences are deterministic across identical runs", () => {
    // The lane machinery is probabilistic (re-roll attempts are capped, so
    // repeats remain possible) but must be fully deterministic for a fixed
    // seed series — the fundamental reproducibility contract the lane
    // conversion must preserve.
    const run = () => Array.from({ length: 12 }, () => resolveInProd("lane-alpha"));
    const first = run();
    BardEngine.resetCache();
    const second = run();
    expect(second).toEqual(first);
  });

  it("lane membership alters picks once populated (re-roll evidence)", () => {
    // Fresh same-seed rng per resolve: with an empty lane the first attempt
    // always lands on the same index. Once the lane holds that template the
    // re-roll path engages, so the sequence must contain at least one pick
    // differing from the first — proof the window is actually consulted.
    const picks = Array.from({ length: 6 }, () => resolveInProd("lane-gamma"));
    expect(new Set(picks).size).toBeGreaterThan(1);
  });

  it("pins the exact pick sequence — window membership and eviction order", () => {
    // 56 resolves exceed the 50-entry window: the earliest pushes evict and
    // the sequence shape past that horizon is sensitive to exact FIFO
    // ordering and duplicate handling. Snapshot pins the whole series.
    const picks = Array.from({ length: 56 }, () => resolveInProd("lane-beta"));
    expect(picks).toMatchSnapshot();
  });

  it("lanes are isolated per seed", () => {
    // Interleaving two seeds must produce the same per-seed sequences as
    // running each alone — lanes must not leak into each other.
    const soloA = Array.from({ length: 4 }, () => resolveInProd("lane-solo-a"));
    BardEngine.resetCache();
    const soloB = Array.from({ length: 4 }, () => resolveInProd("lane-solo-b"));
    BardEngine.resetCache();
    const interleaved: string[] = [];
    for (let i = 0; i < 4; i++) {
      interleaved.push(resolveInProd("lane-solo-a"));
      interleaved.push(resolveInProd("lane-solo-b"));
    }
    expect(interleaved.filter((_, i) => i % 2 === 0)).toEqual(soloA);
    expect(interleaved.filter((_, i) => i % 2 === 1)).toEqual(soloB);
  });

  it("does not consult the lane in test env (guard pins the isTest exemption)", () => {
    // Documents the existing test-env bypass: in NODE_ENV=test the anti-
    // repetition loop is skipped, so a fresh same-seed rng repeats the same
    // pick every time. If that exemption is ever removed this test must be
    // re-evaluated — the production-path lanes then need explicit isolation.
    const a = BardEngine.resolve(new SeededRNG("lane-testenv"), PATH, {}).id;
    const b = BardEngine.resolve(new SeededRNG("lane-testenv"), PATH, {}).id;
    expect(a).toBe(b);
  });
});
