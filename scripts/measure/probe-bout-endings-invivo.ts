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
import { SPIKE, resetSpikeToggles } from "@/engine/bout/physics/spikeToggles";
import { reportEndingDiagD13 } from "./endingDiagReport";
import type { WorldState } from "@/engine/types/world";

function arg(flag: string, fallback: string): string {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const BASHO_COUNT = parseInt(arg("--basho", "3"), 10);
const SEED = arg("--seed", "e2e-year-of-bashos-v1");

// D13-SPIKE: optional lever passthrough for in-vivo spike confirmation, same
// syntax as spike-d13.ts. Measurement-only — default is all flags off.
const LEVERS = arg("--levers", "").split(",").map((s) => s.trim()).filter(Boolean);
const KNOBS = process.argv
  .slice(process.argv.indexOf("--knob") >= 0 ? process.argv.indexOf("--knob") + 1 : process.argv.length)
  .filter((s) => s.includes("=") && !s.startsWith("--"));
if (LEVERS.length || KNOBS.length) {
  const LEVER_MAP: Record<string, keyof typeof SPIKE> = {
    L1: "orderBoundaryFirst",
    L2: "beltEffectiveDrive",
    L3: "sharedTranslation",
    L4: "instabilityRecovery",
    L5: "glancingCogFalloff",
    L6: "noTorqueTeleport",
    L7: "dynamicCrisisPressure",
    L8: "multiTickEscape",
  };
  resetSpikeToggles();
  const mut = SPIKE as unknown as Record<string, boolean | number>;
  for (const lever of LEVERS) {
    if (!LEVER_MAP[lever]) {
      console.error(`unknown lever ${lever}`);
      process.exit(2);
    }
    mut[LEVER_MAP[lever]] = true;
  }
  for (const knob of KNOBS) {
    const [k, v] = knob.split("=");
    if (!(k in SPIKE) || typeof mut[k] !== "number") {
      console.error(`unknown numeric knob ${k}`);
      process.exit(2);
    }
    mut[k] = parseFloat(v);
  }
  console.log(`[spike levers active: ${LEVERS.join("+")} ${KNOBS.join(" ")}]`);
}

let world: WorldState = await setupSimWorld(SEED);
resetEndingDiag();

const kimariteFreq: Record<string, number> = {};
const tacticFreq: Record<string, number> = {};
let prevKimarite: Record<string, number> = {};
const sekitoriFreq: Record<string, number> = {};
let sekitoriTotal = 0;
const prevSekitori: Record<string, Record<string, number>> = {};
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
  // sekitori-only capture for the emergent-gate comparison
  const byDiv = world.history.allTimeKimariteByDivision ?? {};
  for (const div of ["makuuchi", "juryo"] as const) {
    for (const [k, v] of Object.entries(byDiv[div] ?? {})) {
      const delta = v - ((prevSekitori[div] ?? {})[k] ?? 0);
      if (delta > 0) {
        sekitoriFreq[k] = (sekitoriFreq[k] ?? 0) + delta;
        sekitoriTotal += delta;
      }
    }
    prevSekitori[div] = { ...(byDiv[div] ?? {}) };
  }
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
console.log(`\n  non-classifier ending paths:`);
const henkaS = d.henka_success ?? 0, henkaB = d.henka_backfire ?? 0;
const attD = d.attempt_decisive ?? 0, toE = d.timeout_ending ?? 0;
const pct = (v: number) => totalBouts > 0 ? ((v / totalBouts) * 100).toFixed(1) : "0";
console.log(`    henka_success     ${pct(henkaS)}%  (hardcoded hatakikomi)`);
console.log(`    henka_backfire    ${pct(henkaB)}%  (hardcoded hatakikomi)`);
console.log(`    attempt_decisive  ${pct(attD)}%  (of which hatakikomi ${pct(d.attempt_hatakikomi ?? 0)}%)`);
console.log(`    timeout_ending    ${pct(toE)}%`);
console.log(`    henka sources: tactic ${d.henka_src_tactic ?? 0}  spontaneous ${d.henka_src_spontaneous ?? 0}`);
const classifiedSum = classified + henkaS + henkaB + attD + toE;
console.log(`    closure: classified+specials account for ${pct(classifiedSum)}% of stats-counted bouts`);
console.log(`\n  loop-return census (per physics resolution):`);
const le = d.loop_entered ?? 0;
console.log(`    loop_entered ${le}  tachiai_resolved ${d.loop_tachiai_resolved ?? 0}`);
console.log(`    push_return ${d.loop_push_return ?? 0}  belt_return ${d.loop_belt_return ?? 0}  crisis_return ${d.loop_crisis_return ?? 0}`);
console.log(`    (stats-total ${totalBouts} — compare loop_entered to detect non-physics resolutions)`);
console.log(`    resolveBout_entered ${d.resolveBout_entered ?? 0}  fusensho ${d.resolveBout_fusensho ?? 0}`);
const ent = d.crisis_entered ?? 0, esc = d.crisis_escaped ?? 0;
console.log(`  crisis: entered ${totalBouts > 0 ? ((ent / totalBouts) * 100).toFixed(1) : 0}% of bouts, escape rate ${ent > 0 ? ((esc / ent) * 100).toFixed(1) : 0}%`);
console.log(`    from push: ${d.crisis_from_push ?? 0}  from belt: ${d.crisis_from_belt ?? 0}`);

const invivoReport = reportEndingDiagD13(d, totalBouts);
if (invivoReport.closureFailures.length > 0) process.exitCode = 1;

console.log(`\n═══ top kimarite in vivo ═══`);
for (const [k, v] of Object.entries(kimariteFreq).sort((a, b) => b[1] - a[1]).slice(0, 8)) {
  console.log(`  ${k.padEnd(14)} ${((v / totalBouts) * 100).toFixed(1)}%`);
}

console.log(`\n═══ sekitori kimarite shares (makuuchi+juryo, ${sekitoriTotal} bouts) — emergent-gate comparison ═══`);
if (sekitoriTotal > 0) {
  for (const [k, v] of Object.entries(sekitoriFreq).sort((a, b) => b[1] - a[1]).slice(0, 6)) {
    const share = v / sekitoriTotal;
    const gate = k === "yorikiri" ? "gate 0.17-0.40" : k === "hatakikomi" ? "gate 0.03-0.11" : "";
    console.log(`  ${k.padEnd(14)} ${(share * 100).toFixed(1)}%  ${gate}`);
  }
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
console.log(`  reference — real-world exits total ~48-50%`);
