import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
const { BardEngine } = await import("@/engine/bard/BardEngine");
await BardEngine.loadDomains();

let world = generateInitialWorld("attrition-a");
const res = await runAutoSim(world, {
  duration: { type: "years", count: 10 },
  stopConditions: [],
  verbosity: "minimal",
  delegationPolicy: "balanced",
} as never);
world = res.finalWorld;
const reasons: Record<string, number> = {};
for (const [, h] of world.closedHeyas ?? new Map()) {
  const r = h.closureReason ?? "unknown";
  reasons[r] = (reasons[r] ?? 0) + 1;
}
console.log(`heyas=${world.heyas.size} closed=${world.closedHeyas?.size ?? 0}`);
console.log("closures:", JSON.stringify(reasons));

// Succession/insolvency churn: count governance incidents on the log by year.
const incidents: Record<string, Record<string, number>> = {};
const eventList =
  world.narrative.events instanceof Map
    ? [...world.narrative.events.values()]
    : Object.values(world.narrative.events ?? {});
for (const e of eventList) {
  const inc = (e.data?.incident ?? "") as string;
  if (!inc) continue;
  const y = (e as { year?: number }).year ?? world.year;
  if (!incidents[inc]) incidents[inc] = {};
  incidents[inc][y] = (incidents[inc][y] ?? 0) + 1;
}
for (const key of [
  "forced_succession",
  "succession",
  "insolvency_merger",
  "stable_merger",
  "loan_issued",
  "ichimon_bailout",
]) {
  if (incidents[key]) console.log(`${key}:`, JSON.stringify(incidents[key]));
}
// governanceLog fallback if events are trimmed.
const gl = (world.economy.governanceLog ?? []) as { year?: number; incident?: string }[];
const glCount: Record<string, number> = {};
for (const g of gl) {
  const inc = g.incident ?? "?";
  glCount[inc] = (glCount[inc] ?? 0) + 1;
}
console.log("governanceLog total:", gl.length, JSON.stringify(glCount));
