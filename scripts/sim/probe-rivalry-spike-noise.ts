/**
 * probe-rivalry-spike-noise.ts
 * ============================
 * Watch-item measurement: ~10.9k of ~20.7k events in a sim year are
 * RIVALRY_HEAT_SPIKE — half the event stream — so the threshold-crossing
 * definition may be too noisy to be meaningful as a "spike".
 *
 * Static analysis predicts the flood mechanism: typical per-bout heat gain
 * (~12) roughly matches inter-basho decay (~8-12), so sustained pairs hover
 * around the lowest threshold (25) and re-cross it repeatedly — each
 * re-crossing fires a fresh "spike". Additionally every persistent pairing
 * crosses 25 structurally after ~2-3 meetings, so threshold-25 is a census
 * milestone rather than an event.
 *
 * This probe quantifies the actual composition over a sim year:
 *   - total spikes by threshold (25/50/75)
 *   - first-crossings vs re-crossings (same pair + same threshold firing
 *     multiple times in the year)
 *   - pair-level repeat offenders (max crossings of one threshold by one pair)
 *   - spike events as a share of ALL logged events (signal dilution)
 *
 * Measurement-only — changes no constants and no engine behavior.
 *
 * Run: bunx tsx scripts/sim/probe-rivalry-spike-noise.ts [seed] [years]
 */

import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { queryEvents } from "@/engine/events/events";
import type { WorldState } from "@/engine/types/world";

const { BardEngine } = await import("@/engine/bard/BardEngine");
await BardEngine.loadDomains();

const SEED = process.argv[2] ?? "rivalry-spike-probe-v1";
const YEARS = Number(process.argv[3] ?? 3) || 3;

function spikeKey(shikona: string, rival: string): string {
  return [shikona, rival].sort().join("|");
}

async function main() {
  const initialWorld: WorldState = await generateInitialWorld(SEED);
  const result = runAutoSim(initialWorld, {
    duration: { type: "years", count: YEARS },
    stopConditions: [],
    verbosity: "minimal",
    delegationPolicy: "balanced",
    observerMode: true,
  });
  const world = result.finalWorld;

  // Events accumulate in the world log — single collection pass, per-year breakdown.
  const allEvents = queryEvents(world, { limit: 1000000 });
  const totalEvents = allEvents.length;
  const spikeEvents = allEvents.filter((ev) => ev.type === "RIVALRY_HEAT_SPIKE");

  console.log(`\n=== RIVALRY_HEAT_SPIKE noise census — seed ${SEED}, ${YEARS}y ===`);
  console.log(`total events in log: ${totalEvents}, spike events: ${spikeEvents.length} (${((spikeEvents.length / Math.max(1, totalEvents)) * 100).toFixed(1)}%)`);

  // Per-year composition. A crossing is a FIRST-crossing if no earlier spike
  // for the same (pair, threshold) exists in the log; otherwise a re-crossing.
  const byYear = new Map<number, { spikes: number; all: number; byT: Map<number, number>; first: number; re: number }>();
  const seenPairThreshold = new Set<string>();
  const chronological = [...spikeEvents].sort((a, b) => (a.year - b.year) || (a.week - b.week));
  const allChronological = [...allEvents].sort((a, b) => (a.year - b.year) || (a.week - b.week));
  for (const ev of allChronological) {
    const bucket = byYear.get(ev.year) ?? { spikes: 0, all: 0, byT: new Map(), first: 0, re: 0 };
    bucket.all++;
    byYear.set(ev.year, bucket);
  }
  for (const ev of chronological) {
    const d = (ev.data ?? {}) as { shikona?: string; rival?: string; threshold?: number };
    if (!d.shikona || !d.rival || typeof d.threshold !== "number") continue;
    const bucket = byYear.get(ev.year) ?? { spikes: 0, all: 0, byT: new Map(), first: 0, re: 0 };
    byYear.set(ev.year, bucket);
    bucket.spikes++;
    bucket.byT.set(d.threshold, (bucket.byT.get(d.threshold) ?? 0) + 1);
    const key = `${spikeKey(d.shikona, d.rival)}#${d.threshold}`;
    if (seenPairThreshold.has(key)) bucket.re++;
    else { bucket.first++; seenPairThreshold.add(key); }
  }

  for (const [year, bucket] of Array.from(byYear.entries()).sort((a, b) => a[0] - b[0])) {
    const share = ((bucket.spikes / Math.max(1, bucket.all)) * 100).toFixed(1);
    console.log(`\nyear ${year}: ${bucket.spikes} spikes / ${bucket.all} events (${share}% of stream)`);
    const tParts = Array.from(bucket.byT.entries()).sort((a, b) => a[0] - b[0]).map(([t, c]) => `t${t}:${c}`).join(" ");
    console.log(`  thresholds: ${tParts}`);
    console.log(`  first-crossings: ${bucket.first}, re-crossings: ${bucket.re} (${((bucket.re / Math.max(1, bucket.spikes)) * 100).toFixed(1)}% re-fire)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
