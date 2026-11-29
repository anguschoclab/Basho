import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
const { BardEngine } = await import("@/engine/bard/BardEngine");
await BardEngine.loadDomains();

let world = generateInitialWorld("attrition-a");
const res = await runAutoSim(world, { duration: { type: "years", count: 3 }, stopConditions: [], verbosity: "minimal", delegationPolicy: "balanced" } as never);
world = res.finalWorld;
const reasons: Record<string, number> = {};
for (const [, h] of world.closedHeyas ?? new Map()) {
  const r = h.closureReason ?? "unknown";
  reasons[r] = (reasons[r] ?? 0) + 1;
}
console.log(`heyas=${world.heyas.size} closed=${world.closedHeyas?.size ?? 0}`);
console.log(JSON.stringify(reasons, null, 0));
