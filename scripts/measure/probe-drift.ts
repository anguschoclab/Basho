import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import type { WorldState } from "@/engine/types/world";
import { performance } from "node:perf_hooks";

const base = generateInitialWorld("bench-seed-0001");
let w: WorldState = { ...base, runtime: { ...base.runtime, autonomousSim: true } };

interface Rec {
  yr: number;
  phase: string;
  ms: number;
  day: number;
}
const recs: Rec[] = [];
const totalDays = 25 * 365;
for (let i = 0; i < totalDays; i++) {
  const t0 = performance.now();
  w = advanceDaysFast(w, 1, { skipDailyMicroPhases: true });
  const ms = performance.now() - t0;
  recs.push({ yr: Math.floor(i / 365), phase: w.cyclePhase, ms, day: w.dayIndexGlobal });
}

// bucket: basho days vs non-basho days, per year — plus spike analysis
for (const yr of [1, 5, 12, 20, 24]) {
  const rows = recs.filter((r) => r.yr === yr);
  const basho = rows.filter((r) => r.phase === "active_basho").map((r) => r.ms);
  const off = rows.filter((r) => r.phase !== "active_basho").map((r) => r.ms);
  const avg = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
  const top = rows
    .slice()
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 3)
    .map((r) => `${r.ms.toFixed(0)}ms@${r.phase[0]}${r.day % 7 === 0 ? "w" : ""}`)
    .join(" ");
  console.log(
    `yr${yr}: basho-day avg ${avg(basho).toFixed(1)}ms (n=${basho.length}) | off-day avg ${avg(off).toFixed(1)}ms (n=${off.length}) | top3: ${top}`
  );
}
