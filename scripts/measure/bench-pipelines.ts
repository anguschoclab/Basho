/**
 * bench-pipelines.ts
 * ==================
 * Pipeline benchmark harness — measures wall-clock time for key scenarios.
 *
 * Run: npx tsx scripts/bench-pipelines.ts
 *
 * Scenarios:
 *   S1 — 1 day tick (off-season): baseline single-day cost
 *   S2 — 7-day advance (one weekly gate): weekly pipeline cost
 *   S3 — 365-day advance (fast path, full year): yearly boundary + 52 weekly gates
 *   S4 — 25-year sim: determinism + long-run performance
 *
 * S3/S4 run the day loop with `runtime.autonomousSim` set — without it the
 * interactive halt at senshuraku turns every post-basho iteration into a
 * no-op and the scenarios measure ~16 real days instead of their labels.
 */

import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceOneDay, advanceDaysFast } from "@/engine/tick/tickDaily";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import type { WorldState } from "@/engine/types/world";
import { performance } from "node:perf_hooks";
import { cpus, platform, arch } from "node:os";
import { createHash } from "node:crypto";
import { writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

export interface ScenarioConfig {
  days: number;
  fast: boolean;
  runs: number;
  warmup: number;
  /** When set, time runAutoSim for this many basho instead of the day loop —
   *  measures the autosim orchestration path rather than the player-facing
   *  fast-advance pipeline. */
  autosimBasho?: number;
}

export const SCENARIOS: Record<string, ScenarioConfig> = {
  S1_single_day: { days: 1, fast: false, runs: 50, warmup: 5 },
  S2_weekly: { days: 7, fast: false, runs: 50, warmup: 5 },
  // Every iteration now performs real work (~10s per game-year), so heavy
  // scenarios use few repetitions — the CI gate runs this whole file.
  S3_year: { days: 365, fast: true, runs: 5, warmup: 1 },
  // Within-run year sampling: each 365-day chunk is timed individually, so a
  // single 25-year run yields 25 samples whose spread shows aging drift
  // directly. JIT warmup is pointless at this scale — real work dominates.
  S4_25yr: { days: 25 * 365, fast: true, runs: 1, warmup: 0 },
  S5_autosim_basho: { days: 64, fast: true, runs: 10, warmup: 2, autosimBasho: 1 },
};

export interface BenchmarkResult {
  scenario: string;
  /** p50 of samples — per-run totals for short scenarios, per-year chunk
   *  costs for long horizons (days >= 365). Compare like with like. */
  p50_ms: number;
  p99_ms: number;
  mean_ms: number;
  runs: number;
  total_days: number;
}

export interface BenchmarkRun {
  timestamp: string;
  environment?: {
    platform: string;
    arch: string;
    cpu: string;
  };
  results: BenchmarkResult[];
}

export interface Stats {
  p50: number;
  p99: number;
  mean: number;
}

export function computeStats(samples: number[]): Stats {
  samples.sort((a, b) => a - b);
  const p50 = samples[Math.floor(samples.length * 0.5)];
  const p99 = samples[Math.floor(samples.length * 0.99)];
  const mean = samples.reduce((s, v) => s + v, 0) / samples.length;
  return { p50, p99, mean };
}

export function worldChecksum(world: WorldState): string {
  try {
    const json = JSON.stringify({
      year: world.year,
      dayIndexGlobal: world.dayIndexGlobal,
      rikishiCount: world.rikishi?.size ?? 0,
      heyaCount: world.heyas?.size ?? 0,
      activeCount: world.activeRikishiIds?.size ?? 0,
    });
    return createHash("sha256").update(json).digest("hex").slice(0, 16);
  } catch {
    return "error";
  }
}

export function runScenario(name: string, cfg: ScenarioConfig): BenchmarkResult {
  const samples: number[] = [];
  let lastHash = "";

  for (let r = 0; r < cfg.runs + cfg.warmup; r++) {
    const base = generateInitialWorld("bench-seed-0001");
    // Day-loop scenarios must run autonomously — otherwise the interactive
    // senshuraku halt consumes no day and later iterations measure no-ops.
    const world: WorldState = cfg.autosimBasho
      ? base
      : { ...base, runtime: { ...base.runtime, autonomousSim: true } };
    const t0 = performance.now();
    let w = world;
    if (cfg.autosimBasho) {
      w = runAutoSim(world, {
        duration: { type: "basho", count: cfg.autosimBasho },
        stopConditions: [],
        verbosity: "minimal",
        delegationPolicy: "balanced",
        observerMode: true,
      }).finalWorld;
    } else if (cfg.days >= 365) {
      // Long horizons: time each 365-day chunk within the run. The samples are
      // per-year costs — their spread across the run exposes aging drift
      // (world growth making later years costlier), which across-run
      // repetition cannot see.
      for (let chunk = 0; chunk < cfg.days; chunk += 365) {
        const chunkDays = Math.min(365, cfg.days - chunk);
        const c0 = performance.now();
        for (let i = 0; i < chunkDays; i++) {
          w = cfg.fast ? advanceDaysFast(w, 1, { skipDailyMicroPhases: true }) : advanceOneDay(w);
        }
        if (r >= cfg.warmup) {
          samples.push(performance.now() - c0);
        }
      }
    } else {
      for (let i = 0; i < cfg.days; i++) {
        w = cfg.fast ? advanceDaysFast(w, 1, { skipDailyMicroPhases: true }) : advanceOneDay(w);
      }
    }
    const elapsed = performance.now() - t0;

    if (r >= cfg.warmup && cfg.days < 365) {
      samples.push(elapsed);
    }

    if (name === "S4_25yr" && r === cfg.warmup) {
      lastHash = worldChecksum(w);
    }
  }

  const stats = computeStats(samples);
  const result: BenchmarkResult = {
    scenario: name,
    p50_ms: Number(stats.p50.toFixed(1)),
    p99_ms: Number(stats.p99.toFixed(1)),
    mean_ms: Number(stats.mean.toFixed(1)),
    runs: cfg.runs,
    total_days: cfg.days,
  };

  console.log(
    `${name}: p50=${result.p50_ms}ms p99=${result.p99_ms}ms mean=${result.mean_ms}ms (${cfg.runs} runs, ${cfg.days} days)`
  );

  if (name === "S4_25yr" && lastHash) {
    console.log(`  25yr determinism hash: ${lastHash}`);
  }

  return result;
}

export function runBenchmark(scenarios?: Record<string, ScenarioConfig>): BenchmarkRun {
  const map = scenarios ?? SCENARIOS;
  const results: BenchmarkResult[] = [];

  for (const [name, cfg] of Object.entries(map)) {
    results.push(runScenario(name, cfg));
  }

  return {
    timestamp: new Date().toISOString(),
    environment: {
      platform: platform(),
      arch: arch(),
      cpu: cpus()[0]?.model ?? "unknown",
    },
    results,
  };
}

export function writeResults(path: string, run: BenchmarkRun): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(run, null, 2));
}

if (import.meta.main) {
  const { BardEngine } = await import("@/engine/bard/BardEngine");
  await BardEngine.loadDomains();
  const outputPath = join(__dirname, "..", "..", "docs", "audit", "perf-current.json");
  const run = runBenchmark();
  writeResults(outputPath, run);
  console.log(`\nCurrent results written to: ${outputPath}`);
}
