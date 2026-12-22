// minimal sim for profiling — same harness, shorter output
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
const { BardEngine } = await import("@/engine/bard/BardEngine");
await BardEngine.loadDomains();
let world = generateInitialWorld("c13-verify-v1");
world = { ...world, playerHeyaId: undefined };
const t0 = Date.now();
runAutoSim(world, { duration: { type: "years", count: 1 }, stopConditions: [], verbosity: "minimal", delegationPolicy: "balanced", observerMode: true });
console.log("wall:", (Date.now() - t0) / 1000);
