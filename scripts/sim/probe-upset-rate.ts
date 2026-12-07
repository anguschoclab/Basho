import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { simulateBout } from "@/engine/bout/boutResolver";
import type { Rikishi } from "@/engine/types/rikishi";

const { BardEngine } = await import("@/engine/bard/BardEngine");
await BardEngine.loadDomains();
const world = generateInitialWorld("sim-25yr-diagnostic-v2");
const all = [...world.rikishi.values()];

function scaleStats(r: Rikishi, target: number): Rikishi {
  const clone = JSON.parse(JSON.stringify(r)) as Rikishi;
  for (const k of Object.keys(clone.stats) as (keyof typeof clone.stats)[]) {
    if (typeof clone.stats[k] === "number") (clone.stats as unknown as Record<string, number>)[k] = target;
  }
  return clone;
}

const probes: [string, Rikishi, Rikishi][] = [
  ["31v62", scaleStats(all[0], 31), scaleStats(all[1], 62)],
  ["45v55", scaleStats(all[2], 45), scaleStats(all[3], 55)],
];
for (const [label, a, b] of probes) {
  let wins = 0;
  const N = 200;
  for (let i = 0; i < N; i++) {
    const { result } = simulateBout(a, b, `probe-${label}-${i}`);
    if (result.winnerRikishiId === a.id) wins++;
  }
  console.log(`${label}: weak-side win rate ${((100 * wins) / N).toFixed(1)}% over ${N}`);
}

// mirror-match variance check: identical rikishi vs own clone should split ~50/50
{
  const a = all[4];
  const b = JSON.parse(JSON.stringify(a)) as Rikishi;
  b.id = a.id + "-clone";
  let eastWins = 0;
  const N = 100;
  for (let i = 0; i < N; i++) {
    const { result } = simulateBout(a, b, `mirror-${i}`);
    if (result.winnerRikishiId === a.id) eastWins++;
  }
  console.log(`mirror: east win rate ${((100 * eastWins) / N).toFixed(1)}% over ${N}`);
}
