import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import type { WorldState } from "@/engine/types/world";

const base = generateInitialWorld("bench-seed-0001");
let w: WorldState = { ...base, runtime: { ...base.runtime, autonomousSim: true } };
for (let yr = 0; yr < 15; yr++) {
  for (let i = 0; i < 365; i++) w = advanceDaysFast(w, 1, { skipDailyMicroPhases: true });
  if ([1, 4, 9, 14].includes(yr)) {
    let total = 0,
      max = 0,
      n = 0;
    for (const r of w.rikishi.values()) {
      const sz = JSON.stringify(r).length;
      total += sz;
      n++;
      if (sz > max) max = sz;
    }
    console.log(
      `yr${yr}: avg rikishi ${(total / n / 1024).toFixed(1)}KB max ${(max / 1024).toFixed(1)}KB total ${(total / 1e6).toFixed(1)}MB`
    );
  }
}
