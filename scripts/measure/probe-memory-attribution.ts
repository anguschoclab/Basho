/**
 * Memory-attribution probe for the D12 residual ledger: is retained-state
 * growth real, and which structures drive it?
 *
 * Method: consecutive 1-year autosims feeding finalWorld forward, with
 * per-year measurement of process memory (after gc() when exposed) and
 * direct counts of the candidate accumulation structures named in the
 * register: per-rikishi `history` logs, per-rikishi `h2h` records,
 * rivalry pairs, the events log, and serialized-world byte size as the
 * ground-truth retained-state proxy.
 *
 * Usage: bun --expose-gc scripts/measure/probe-memory-attribution.ts [years]
 */
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { SerializationService } from "@/engine/persistence/SerializationService";
import type { WorldState } from "@/engine/types/world";

const { BardEngine } = await import("@/engine/bard/BardEngine");
await BardEngine.loadDomains();

const YEARS = Number(process.argv[2] ?? 6);
const gcFn = (globalThis as { gc?: () => void }).gc;

function measure(world: WorldState, label: string): void {
  if (gcFn) for (let i = 0; i < 3; i++) gcFn();
  const mem = process.memoryUsage();
  let rikishiCount = 0;
  let historyEntries = 0;
  let h2hEntries = 0;
  let retiredCount = 0;
  for (const r of world.rikishi.values()) {
    rikishiCount += 1;
    historyEntries += r.history?.length ?? 0;
    h2hEntries += Object.keys(r.h2h ?? {}).length;
  }
  // retired rikishi may live in separate archives — count everything in the map
  for (const r of world.rikishi.values()) if (r.retirementYear !== undefined) retiredCount += 1;
  const eventsLen = world.narrative?.events?.log?.length ?? 0;
  const pairsCount = Object.keys(world.narrative?.rivalriesState?.pairs ?? {}).length;
  const serializedBytes = JSON.stringify(SerializationService.serializeWorld(world)).length;
  console.log(
    [
      label,
      `rss=${(mem.rss / 1e6).toFixed(0)}MB`,
      `heapUsed=${(mem.heapUsed / 1e6).toFixed(0)}MB`,
      `serialized=${(serializedBytes / 1e6).toFixed(1)}MB`,
      `rikishi=${rikishiCount}(retired:${retiredCount})`,
      `histEntries=${historyEntries}`,
      `h2hEntries=${h2hEntries}`,
      `events=${eventsLen}`,
      `pairs=${pairsCount}`,
    ].join(" ")
  );
}

let world = generateInitialWorld("memory-attribution-v1");
world = { ...world, playerHeyaId: undefined };
measure(world, "yr0");

for (let yr = 1; yr <= YEARS; yr++) {
  const result = runAutoSim(world, {
    duration: { type: "years", count: 1 },
    stopConditions: [],
    verbosity: "minimal",
    delegationPolicy: "balanced",
    observerMode: true,
  });
  world = result.finalWorld;
  measure(world, `yr${yr}`);
}
