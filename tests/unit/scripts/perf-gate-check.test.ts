import { describe, it, expect } from "vitest";
import { checkRegression, seedBaseline } from "../../../scripts/audit/perf-gate-check";
import type { BenchmarkRun } from "../../../scripts/measure/bench-pipelines";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { rmSync, existsSync, readFileSync } from "node:fs";

const ENV = { platform: "linux", arch: "x64", cpu: "test-cpu" };

/**
 * Builder for a benchmark run containing both the gated scenario (S3_year)
 * and the hardware-normalization reference (S2_weekly). With a constant S2
 * across runs, ratio degradations equal the old absolute ones — e.g.
 * baseline S3=100/S2=10 (ratio 10) vs current S3=120/S2=10 (ratio 12)
 * degrades by +20%.
 */
function makeRun(s3p50: number, s2p50 = 10, s3p99?: number): BenchmarkRun {
  const p99 = s3p99 ?? s3p50 * 2;
  return {
    timestamp: "2026-01-01T00:00:00.000Z",
    environment: { ...ENV },
    results: [
      {
        scenario: "S3_year",
        p50_ms: s3p50,
        p99_ms: p99,
        mean_ms: s3p50,
        runs: 50,
        total_days: 365,
      },
      {
        scenario: "S2_weekly",
        p50_ms: s2p50,
        p99_ms: s2p50 * 2,
        mean_ms: s2p50,
        runs: 50,
        total_days: 7,
      },
    ],
  };
}

function withoutS2(run: BenchmarkRun): BenchmarkRun {
  return { ...run, results: run.results.filter((r) => r.scenario !== "S2_weekly") };
}

describe("checkRegression", () => {
  it("passes when current S3_year p50_ms is equal to baseline", () => {
    const result = checkRegression(makeRun(100), makeRun(100));
    expect(result.passed).toBe(true);
    expect(result.degradation).toBe(0);
  });

  it("passes when current S3_year p50_ms is below baseline", () => {
    const result = checkRegression(makeRun(100), makeRun(80));
    expect(result.passed).toBe(true);
    expect(result.degradation).toBeLessThan(0);
  });

  it("fails when degradation exceeds 15%", () => {
    const result = checkRegression(makeRun(100), makeRun(120));
    expect(result.passed).toBe(false);
    expect(result.degradation).toBeCloseTo(0.2, 5);
    expect(result.message).toContain("20.0%");
  });

  it("passes when degradation is within 15% but non-zero", () => {
    const result = checkRegression(makeRun(100), makeRun(110));
    expect(result.passed).toBe(true);
    expect(result.degradation).toBeCloseTo(0.1, 5);
  });

  it("cancels hardware-draw noise — the 2026-12-19 false-fail incident numbers", () => {
    // Real CI measurements on identical production code: the baseline was
    // recorded on a fast runner, the "regression" run on a slow one.
    // Absolute S3 degradation was +43% — far past the 15% threshold — yet
    // nothing had regressed: the slow runner inflated every scenario
    // proportionally. The normalized ratio degradation is ~+1%.
    const fastRunner = makeRun(9001.6, 1348.8);
    const slowRunner = makeRun(12877.7, 1910.8);
    const result = checkRegression(fastRunner, slowRunner);
    expect(result.passed).toBe(true);
    expect(result.degradation).toBeLessThan(0.05);
  });

  it("detects a real regression even when the current run drew a faster runner", () => {
    // Absolute S3 time IMPROVED (12800ms -> 10240ms) purely because the
    // current job drew faster hardware — but the S3/S2 ratio degraded by
    // +25%, which is the signature of a real scenario-specific regression.
    const slowRunnerBaseline = makeRun(12800, 1900);
    const fastRunnerWithRegression = makeRun(10240, 1211.8);
    const result = checkRegression(slowRunnerBaseline, fastRunnerWithRegression);
    expect(result.passed).toBe(false);
    expect(result.degradation).toBeCloseTo(0.25, 2);
  });

  it("fails when p99 degradation exceeds 15% even if p50 is fine", () => {
    const baseline = makeRun(100);
    const current = makeRun(105, 10, 250);
    const result = checkRegression(baseline, current);
    expect(result.passed).toBe(false);
    expect(result.message).toContain("p99");
    expect(result.p99Degradation).toBeCloseTo(0.25, 5);
  });

  it("passes when p99 degradation is within 15%", () => {
    const baseline = makeRun(100);
    const current = makeRun(100, 10, 220);
    const result = checkRegression(baseline, current);
    expect(result.passed).toBe(true);
    expect(result.p99Degradation).toBeCloseTo(0.1, 5);
  });

  it("handles missing S3_year scenario in current gracefully", () => {
    const baseline = makeRun(100);
    const current: BenchmarkRun = {
      timestamp: "2026-01-01T00:00:00.000Z",
      environment: { ...ENV },
      results: [
        { scenario: "S1_single_day", p50_ms: 5, p99_ms: 10, mean_ms: 5, runs: 50, total_days: 1 },
      ],
    };
    const result = checkRegression(baseline, current);
    expect(result.passed).toBe(true);
    expect(result.message).toContain("S3_year");
  });

  it("handles missing S3_year scenario in baseline gracefully", () => {
    const baseline: BenchmarkRun = {
      timestamp: "2026-01-01T00:00:00.000Z",
      environment: { ...ENV },
      results: [
        { scenario: "S1_single_day", p50_ms: 5, p99_ms: 10, mean_ms: 5, runs: 50, total_days: 1 },
      ],
    };
    const current = makeRun(100);
    const result = checkRegression(baseline, current);
    expect(result.passed).toBe(true);
    expect(result.message).toContain("S3_year");
  });

  it("skips when the S2_weekly reference is missing in current", () => {
    const result = checkRegression(makeRun(100), withoutS2(makeRun(100)));
    expect(result.passed).toBe(true);
    expect(result.message).toContain("S2_weekly");
  });

  it("skips when the S2_weekly reference is missing in baseline", () => {
    const result = checkRegression(withoutS2(makeRun(100)), makeRun(100));
    expect(result.passed).toBe(true);
    expect(result.message).toContain("S2_weekly");
  });

  it("skips the check when baseline and current environments differ", () => {
    const baseline = makeRun(100);
    const current = makeRun(1000);
    current.environment = { platform: "win32", arch: "x64", cpu: "test-cpu" };
    const result = checkRegression(baseline, current);
    expect(result.passed).toBe(true);
    expect(result.message).toContain("environment mismatch");
  });

  it("skips the check when the baseline has no recorded environment", () => {
    const baseline = makeRun(100);
    delete baseline.environment;
    const current = makeRun(1000);
    const result = checkRegression(baseline, current);
    expect(result.passed).toBe(true);
    expect(result.message).toContain("environment mismatch");
  });
});

describe("seedBaseline", () => {
  it("returns a pass result and indicates a new baseline was created", () => {
    const current = makeRun(100);
    const tmpPath = join(tmpdir(), `perf-gate-seed-test-${Date.now()}.json`);
    const result = seedBaseline(current, tmpPath);
    expect(result.passed).toBe(true);
    expect(result.message).toContain("Seeded");
    expect(existsSync(tmpPath)).toBe(true);
    const written = JSON.parse(readFileSync(tmpPath, "utf8"));
    expect(written.results[0].p50_ms).toBe(100);
    rmSync(tmpPath, { force: true });
  });
});
