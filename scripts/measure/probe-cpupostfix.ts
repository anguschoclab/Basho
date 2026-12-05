// Post-fix CPU profile capture — same recipe as probe-cpu but on current code.
// Run with: NODE_OPTIONS='--cpu-prof --cpu-prof-dir=/tmp/cpuprof-postfix' bunx tsx scripts/measure/probe-cpupostfix.ts
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import type { WorldState } from "@/engine/types/world";

const base = generateInitialWorld("bench-seed-0001");
let w: WorldState = { ...base, runtime: { ...base.runtime, autonomousSim: true } };
for (let i = 0; i < 365 * 12; i++) w = advanceDaysFast(w, 1, { skipDailyMicroPhases: true });
console.log("postfix-profile-done", w.year);
