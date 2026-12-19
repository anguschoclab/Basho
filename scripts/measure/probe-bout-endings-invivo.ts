/**
 * probe-bout-endings-invivo.ts — ending-channel distribution in real basho.
 *
 * Companion to probe-bout-endings.ts (isolated synthetic pairings). The
 * isolated measurement does NOT reproduce the kimarite inversion even with
 * real generated rikishi — so the inversion is emergent from in-vivo bout
 * conditions (tactics, fatigue/condition accumulation, meta drift, momentum
 * psychology), not the physics core. This probe measures the channel mix and
 * the tactic distribution inside real simulated basho, where all of those
 * conditions are live.
 *
 * Run: bun scripts/measure/probe-bout-endings-invivo.ts [--basho 3] [--seed X]
 */

import { setupSimWorld } from "../lib/simSetup";
import { simulateEntireBasho } from "@/engine/simulation/TournamentSimulator";
import { BOUT_ENDING_DIAG, resetEndingDiag } from "@/engine/bout/boutEndingDiag";
import type { WorldState } from "@/engine/types/world";

function arg(flag: string, fallback: string): string {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const BASHO_COUNT = parseInt(arg("--basho", "3"), 10);
const SEED = arg("--seed", "e2e-year-of-bashos-v1");

let world: WorldState = await setupSimWorld(SEED);
resetEndingDiag();

const kimariteFreq: Record<string, number> = {};
const tacticFreq: Record<string, number> = {};
let prevKimarite: Record<string, number> = {};
let totalBouts = 0;

for (let b = 0; b < BASHO_COUNT; b++) {
  const bashoName = world.competition.bashoName || "hatsu";
  const seed = `${world.seed}-probe-${world.year}-${bashoName}-${b}`;
  const result = simulateEntireBasho(world, bashoName, seed, {});
  world = result.finalWorld;

  const stats = world.history.globalKimariteStats ?? {};
  for (const [k, v] of Object.entries(stats)) {
    const delta = v - (prevKimarite[k] ?? 0);
    if (delta > 0) {
      kimariteFreq[k] = (kimariteFreq[k] ?? 0) + delta;
      totalBouts += delta;
    }
  }
  prevKimarite = { ...stats };
  // tactic usage — world.competition.boutTactics persists per bout id
  for (const [, t] of Object.entries(world.competition.boutTactics ?? {})) {
    tacticFreq[t] = (tacticFreq[t] ?? 0) + 1;
  }
}

console.log(`\n═══ IN-VIVO ENDING CHANNELS (${totalBouts} bouts over ${BASHO_COUNT} basho, seed ${SEED}) ═══`);
const d = BOUT_ENDING_DIAG;
let classified = 0;
for (const c of ["push_exit", "belt_exit", "push_fall", "belt_fall"]) {
  const v = d[c] ?? 0;
  classified += v;
  console.log(`  ${c.padEnd(12)} ${totalBouts > 0 ? ((v / totalBouts) * 100).toFixed(1) : 0}%`);
}
console.log(`  residual    ${totalBouts > 0 ? (((totalBouts - classified) / totalBouts) * 100).toFixed(1) : 0}%  <- technique-attempt wins + hiwaza + specials`);
const ent = d.crisis_entered ?? 0, esc = d.crisis_escaped ?? 0;
console.log(`  crisis: entered ${totalBouts > 0 ? ((ent / totalBouts) * 100).toFixed(1) : 0}% of bouts, escape rate ${ent > 0 ? ((esc / ent) * 100).toFixed(1) : 0}%`);
console.log(`    from push: ${d.crisis_from_push ?? 0}  from belt: ${d.crisis_from_belt ?? 0}`);

console.log(`\n═══ top kimarite in vivo ═══`);
for (const [k, v] of Object.entries(kimariteFreq).sort((a, b) => b[1] - a[1]).slice(0, 8)) {
  console.log(`  ${k.padEnd(14)} ${((v / totalBouts) * 100).toFixed(1)}%`);
}

console.log(`\n═══ tactic distribution (share of assignments) ═══`);
const tacticTotal = Object.values(tacticFreq).reduce((a, b) => a + b, 0);
if (tacticTotal === 0) {
  console.log("  (no tactics recorded — check world.boutTactics capture)");
} else {
  for (const [k, v] of Object.entries(tacticFreq).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${k.padEnd(16)} ${((v / tacticTotal) * 100).toFixed(1)}%`);
  }
}
console.log(`\n  reference — isolated-bout channels: push_exit 3.4 belt_exit 19.9 push_fall 20.7 belt_fall 37.0`);
console.log(`  reference — real-world exits total ~48-50%; validation-run emergent: exits 24%, push_fall 28%`);
