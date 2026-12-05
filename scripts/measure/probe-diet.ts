import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import type { WorldState } from "@/engine/types/world";

const base = generateInitialWorld("bench-seed-0001");
let w: WorldState = { ...base, runtime: { ...base.runtime, autonomousSim: true } };
for (let i = 0; i < 365 * 3; i++) w = advanceDaysFast(w, 1, { skipDailyMicroPhases: true });
const counts: Record<string, number> = {};
for (const h of w.heyas.values()) {
  const d = h.welfareState?.activeDiet ?? "none";
  counts[d] = (counts[d] ?? 0) + 1;
}
console.log("diet-distribution-after-3yr:", JSON.stringify(counts));
const risks: number[] = [];
for (const h of w.heyas.values()) risks.push(h.welfareState?.welfareRisk ?? 0);
risks.sort((a, b) => a - b);
console.log(
  "welfare-risk percentiles: p10=" + risks[Math.floor(risks.length * 0.1)],
  "p50=" + risks[Math.floor(risks.length * 0.5)],
  "p90=" + risks[Math.floor(risks.length * 0.9)],
  "max=" + risks[risks.length - 1]
);
const over55 = risks.filter((r) => r >= 55).length;
console.log("heyas with risk>=55:", over55, "of", risks.length);
