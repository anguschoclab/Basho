import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import type { WorldState } from "@/engine/types/world";
import { writeFileSync } from "node:fs";

// age 11 years cheaply, then the harness's own year-cost is measured in year 12
const base = generateInitialWorld("bench-seed-0001");
let w: WorldState = { ...base, runtime: { ...base.runtime, autonomousSim: true } };
for (let i = 0; i < 11 * 365; i++) w = advanceDaysFast(w, 1, { skipDailyMicroPhases: true });
console.error("aged to year", w.year, "— now profiling year 12");
for (let i = 0; i < 365; i++) w = advanceDaysFast(w, 1, { skipDailyMicroPhases: true });
writeFileSync("/tmp/probe-cpu-done", "done");
