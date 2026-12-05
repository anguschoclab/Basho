/**
 * conflict-write-probe.ts — count "conflicting nested write" warnings fired
 * by mergeImpacts during a real multi-year autosim. Each firing is a genuine
 * instance of the shallow-merge information-loss hazard: two impacts in one
 * batch wrote the same nested object key on the same entity, and the first
 * write's subfields were silently discarded.
 *
 * Run: bun scripts/sim/conflict-write-probe.ts [years]
 */
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { logger } from "@/engine/utils/Logger";

const SEED = "sim-25yr-diagnostic-v2";
const years = Number(process.argv[2] ?? 2);

async function main() {
  const counts = new Map<string, number>();
  const original = logger.warn.bind(logger);
  let total = 0;
  logger.warn = ((msg: unknown, ...rest: unknown[]) => {
    const text = String(msg);
    if (text.includes("lossy nested write")) {
      total++;
      // aggregate by the nested KEY name — which object is being clobbered
      const m = text.match(/key "([^"]+)" — subfields \[([^\]]+)\]/);
      const detail = m ? `${m[1]} loses [${m[2]}]` : null;
      const key = detail ?? "unknown";
      counts.set(key, (counts.get(key) ?? 0) + 1);
      if (total <= 5) original(`SAMPLE: ${text}`);
    }
    return original(msg as never, ...(rest as never[]));
  }) as never;

  const world = generateInitialWorld(SEED);
  const simmed = runAutoSim(world, {
    duration: { type: "years", count: years },
    stopConditions: [],
    verbosity: "minimal",
    delegationPolicy: "balanced",
    observerMode: true,
  });
  console.log(`simmed ${years}y to year ${simmed.finalWorld.year}`);
  console.log(`\n=== conflicting nested write warnings: ${total} total ===`);
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  for (const [key, n] of sorted.slice(0, 20)) console.log(`${String(n).padStart(6)}  ${key}`);
  if (sorted.length === 0) console.log("(none — no lossy collisions in covered flows)");
}
main();
