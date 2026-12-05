import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import type { WorldState } from "@/engine/types/world";
import { writeFileSync } from "node:fs";

const base = generateInitialWorld("bench-seed-0001");
let w: WorldState = { ...base, runtime: { ...base.runtime, autonomousSim: true } };
for (let i = 0; i < 2 * 365; i++) w = advanceDaysFast(w, 1, { skipDailyMicroPhases: true });
writeFileSync("/tmp/probe-cpuyoung-done", "done");
