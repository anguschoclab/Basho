import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import type { WorldState } from "@/engine/types/world";

// capture PERF_TRACEs
type Trace = { phaseName: string; durationMs: number; computeMs?: number; resolveMs?: number };
const traces: { yr: number; t: Trace }[] = [];
let currentYear = 0;
(globalThis as Record<string, unknown>).__PERF__ = true;
(globalThis as Record<string, unknown>).postMessage = (msg: { type: string; trace?: Trace[] }) => {
  if (msg.type === "PERF_TRACE" && msg.trace) {
    for (const t of msg.trace) traces.push({ yr: currentYear, t });
  }
};

const base = generateInitialWorld("bench-seed-0001");
let w: WorldState = { ...base, runtime: { ...base.runtime, autonomousSim: true } };
for (let yr = 0; yr < 15; yr++) {
  currentYear = yr;
  for (let i = 0; i < 365; i++) w = advanceDaysFast(w, 1, { skipDailyMicroPhases: true });
}

// aggregate per-phase per-yearband totals (sum of durationMs across all runs)
const bands: Record<string, Map<string, [number, number]>> = {}; // band -> phase -> [totalMs, count]
for (const { yr, t } of traces) {
  const band = yr < 2 ? "yr0-1" : yr < 5 ? "yr2-4" : yr < 9 ? "yr5-8" : "yr9-14";
  bands[band] ??= new Map();
  const m = bands[band];
  const cur = m.get(t.phaseName) ?? [0, 0];
  cur[0] += t.durationMs;
  cur[1] += 1;
  m.set(t.phaseName, cur);
}
// compare early vs late: avg ms per execution
const early = bands["yr0-1"],
  late = bands["yr9-14"];
console.log(
  "phase".padEnd(38),
  "early/exe".padStart(10),
  "late/exe".padStart(10),
  "growth".padStart(8)
);
const rows: [string, number, number][] = [];
for (const [name, [lt, lc]] of late ?? []) {
  const e = early?.get(name);
  if (!e) continue;
  rows.push([name, e[0] / e[1], lt / lc]);
}
rows.sort((a, b) => b[2] - b[1] - (a[2] - a[1]));
for (const [n, e, l] of rows.slice(0, 10)) {
  console.log(
    n.slice(0, 36).padEnd(38),
    (e.toFixed(1) + "ms").padStart(10),
    (l.toFixed(1) + "ms").padStart(10),
    ("+" + (l - e).toFixed(1)).padStart(8)
  );
}
