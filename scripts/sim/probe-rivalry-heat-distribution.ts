/**
 * probe-rivalry-heat-distribution.ts
 * ==================================
 * Companion measurement to probe-rivalry-spike-noise: the end-state heat
 * distribution across all rivalry pairs in a mature world. Decides what
 * re-tiering the spike thresholds would do to event volume — if most
 * sustained pairs sit above 50, then crossings of 50 are as much census
 * noise as crossings of 25; if the distribution is broad, higher thresholds
 * retain meaning.
 *
 * Run: bunx tsx scripts/sim/probe-rivalry-heat-distribution.ts [seed] [years]
 */

import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import type { WorldState } from "@/engine/types/world";

const { BardEngine } = await import("@/engine/bard/BardEngine");
await BardEngine.loadDomains();

const SEED = process.argv[2] ?? "rivalry-heat-dist-v1";
const YEARS = Number(process.argv[3] ?? 3) || 3;

async function main() {
  const initialWorld: WorldState = generateInitialWorld(SEED);
  const result = runAutoSim(initialWorld, {
    duration: { type: "years", count: YEARS },
    stopConditions: [],
    verbosity: "minimal",
    delegationPolicy: "balanced",
    observerMode: true,
  });
  const world = result.finalWorld;

  const pairs = Object.values(world.narrative.rivalriesState?.pairs ?? {});
  console.log(`\n=== rivalry heat distribution — seed ${SEED}, ${YEARS}y, ${pairs.length} pairs ===`);

  const bands = [0, 10, 25, 40, 50, 60, 75, 90, 101];
  const hist = new Map<string, number>();
  let activeCount = 0;
  const activeHist = new Map<string, number>();
  const meetingsDist = new Map<string, number>();
  const currentWeek = world.calendar?.currentWeek ?? 0;

  for (const pair of pairs) {
    for (let i = 0; i < bands.length - 1; i++) {
      if (pair.heat >= bands[i] && pair.heat < bands[i + 1]) {
        const label = `${bands[i]}-${bands[i + 1] - 1}`;
        hist.set(label, (hist.get(label) ?? 0) + 1);
        break;
      }
    }
    const mBand = pair.meetings <= 2 ? "1-2" : pair.meetings <= 5 ? "3-5" : pair.meetings <= 10 ? "6-10" : "11+";
    meetingsDist.set(mBand, (meetingsDist.get(mBand) ?? 0) + 1);
    // "active" = met within the last year-ish
    if (currentWeek - pair.lastMetWeek <= 52) {
      activeCount++;
      for (let i = 0; i < bands.length - 1; i++) {
        if (pair.heat >= bands[i] && pair.heat < bands[i + 1]) {
          const label = `${bands[i]}-${bands[i + 1] - 1}`;
          activeHist.set(label, (activeHist.get(label) ?? 0) + 1);
          break;
        }
      }
    }
  }

  console.log(`\nheat bands (all pairs):`);
  for (let i = 0; i < bands.length - 1; i++) {
    const label = `${bands[i]}-${bands[i + 1] - 1}`;
    const n = hist.get(label) ?? 0;
    console.log(`  ${label}: ${n} (${((n / Math.max(1, pairs.length)) * 100).toFixed(1)}%)`);
  }
  console.log(`\nheat bands (active pairs, met within 52 weeks): ${activeCount} pairs`);
  for (let i = 0; i < bands.length - 1; i++) {
    const label = `${bands[i]}-${bands[i + 1] - 1}`;
    const n = activeHist.get(label) ?? 0;
    console.log(`  ${label}: ${n} (${((n / Math.max(1, activeCount)) * 100).toFixed(1)}%)`);
  }
  console.log(`\nmeetings distribution:`);
  for (const [band, n] of Array.from(meetingsDist.entries()).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    console.log(`  ${band}: ${n} (${((n / Math.max(1, pairs.length)) * 100).toFixed(1)}%)`);
  }
  const above25 = pairs.filter((p) => p.heat > 25).length;
  const above50 = pairs.filter((p) => p.heat > 50).length;
  const above75 = pairs.filter((p) => p.heat > 75).length;
  console.log(`\nthreshold census: >25: ${above25} (${((above25 / Math.max(1, pairs.length)) * 100).toFixed(1)}%), >50: ${above50} (${((above50 / Math.max(1, pairs.length)) * 100).toFixed(1)}%), >75: ${above75} (${((above75 / Math.max(1, pairs.length)) * 100).toFixed(1)}%)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
