import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import type { WorldState } from "@/engine/types/world";
import { performance } from "node:perf_hooks";

const base = generateInitialWorld("bench-seed-0001");
let w: WorldState = { ...base, runtime: { ...base.runtime, autonomousSim: true } };
const series: number[] = [];
for (let yr = 0; yr < 6; yr++) {
  const t0 = performance.now();
  for (let i = 0; i < 365; i++) w = advanceDaysFast(w, 1, { skipDailyMicroPhases: true });
  series.push(performance.now() - t0);
}
console.log("NO-MAPCOPY year-costs(ms):", series.map((v) => v.toFixed(0)).join(" "));
