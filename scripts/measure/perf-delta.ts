/**
 * perf-delta.ts
 * =============
 * Pure diff tool for perf artifacts (plan-d4440296c7a233a4 §5.2). Accepts both
 * measurement shapes used by the NPC cognition program:
 *
 *   1. bench-pipelines output (`docs/audit/perf-current.json`):
 *      `{ results: [{ scenario, mean_ms, p50_ms, p99_ms, ... }] }`
 *   2. NPC cognition profiler output (`docs/audit/npc-ai-perf-baseline.json`):
 *      `{ timings: { <key>: { meanMs, minMs, runs } } }`
 *
 * Computes a per-scenario deltas block in the binding schema:
 *   `{ "<scenario>": { "baselineMs": 0, "currentMs": 0, "ratio": 1.0 } }`
 *
 * Both inputs must be the same shape; mixing is rejected. Exits 1 when any
 * scenario regresses beyond `--max-ratio` (default Infinity = report-only;
 * lanes pass explicit budgets like 1.2 or 1.3). With `--out <path>`, writes
 * the candidate artifact merged with the computed `deltas` block — the
 * lane-closeout `perf.json` artifact required by §5.2.
 *
 * Never run measurements under concurrent load (see AGENTS.md); this tool
 * only diffs already-measured artifacts.
 *
 * Usage:
 *   bun scripts/measure/perf-delta.ts <baseline.json> <candidate.json> [--max-ratio 1.2] [--out perf.json]
 */

import { readFileSync, writeFileSync } from "node:fs";

type Series = Record<string, number>;

function extractSeries(path: string): { series: Series; shape: string; raw: unknown } {
  const raw = JSON.parse(readFileSync(path, "utf-8")) as Record<string, unknown>;

  // Shape 1: bench-pipelines — results array keyed by scenario name.
  if (Array.isArray(raw.results)) {
    const series: Series = {};
    for (const row of raw.results as Array<{ scenario?: string; mean_ms?: number }>) {
      if (typeof row.scenario === "string" && typeof row.mean_ms === "number") {
        series[row.scenario] = row.mean_ms;
      }
    }
    if (Object.keys(series).length > 0) return { series, shape: "bench-pipelines", raw };
  }

  // Shape 2: NPC cognition profiler — timings map keyed by phase label.
  if (raw.timings && typeof raw.timings === "object") {
    const series: Series = {};
    for (const [key, entry] of Object.entries(raw.timings as Record<string, { meanMs?: number }>)) {
      if (typeof entry?.meanMs === "number") series[key] = entry.meanMs;
    }
    if (Object.keys(series).length > 0) return { series, shape: "npc-profiler", raw };
  }

  console.error(`error: ${path} matches neither bench-pipelines nor npc-profiler shape`);
  process.exit(2);
}

function main(): void {
  const args = process.argv.slice(2);
  const maxRatioIdx = args.indexOf("--max-ratio");
  const maxRatio = maxRatioIdx >= 0 ? Number(args[maxRatioIdx + 1]) : Infinity;
  const outIdx = args.indexOf("--out");
  const outPath = outIdx >= 0 ? args[outIdx + 1] : undefined;
  const positional = args.filter(
    (a, i) =>
      !a.startsWith("--") &&
      (maxRatioIdx < 0 || i !== maxRatioIdx + 1) &&
      (outIdx < 0 || i !== outIdx + 1)
  );
  const [baselinePath, candidatePath] = positional;

  if (!baselinePath || !candidatePath) {
    console.error(
      "usage: bun scripts/measure/perf-delta.ts <baseline.json> <candidate.json> [--max-ratio N] [--out perf.json]"
    );
    process.exit(2);
  }

  const baseline = extractSeries(baselinePath);
  const candidate = extractSeries(candidatePath);
  if (baseline.shape !== candidate.shape) {
    console.error(`error: shape mismatch — baseline is ${baseline.shape}, candidate is ${candidate.shape}`);
    process.exit(2);
  }

  const keys = new Set([...Object.keys(baseline.series), ...Object.keys(candidate.series)]);
  const deltas: Record<string, { baselineMs: number; currentMs: number; ratio: number }> = {};
  let worst = 0;
  let failed = false;
  for (const key of [...keys].sort()) {
    const b = baseline.series[key];
    const c = candidate.series[key];
    if (b === undefined || c === undefined) {
      console.log(`  ${key}: missing in ${b === undefined ? "baseline" : "candidate"} — skipped`);
      continue;
    }
    const ratio = b > 0 ? c / b : c > 0 ? Infinity : 1;
    deltas[key] = { baselineMs: b, currentMs: c, ratio };
    worst = Math.max(worst, ratio);
    const marker = ratio > maxRatio ? "  REGRESSION" : "";
    if (ratio > maxRatio) failed = true;
    console.log(`  ${key}: ${b.toFixed(1)}ms → ${c.toFixed(1)}ms  ratio ${ratio.toFixed(3)}${marker}`);
  }

  console.log(`\nworst ratio: ${worst.toFixed(3)} (budget ${maxRatio === Infinity ? "report-only" : maxRatio})`);

  if (outPath) {
    const merged = {
      ...(candidate.raw as Record<string, unknown>),
      deltas,
      baselineArtifact: baselinePath,
      candidateArtifact: candidatePath,
      shape: candidate.shape,
    };
    writeFileSync(outPath, JSON.stringify(merged, null, 2));
    console.log(`wrote ${outPath} (candidate + deltas block)`);
  } else {
    console.log(`deltas: ${JSON.stringify(deltas)}`);
  }
  if (failed) process.exit(1);
}

main();
