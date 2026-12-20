/**
 * spike-d13.ts — D13 bounded mechanism-spike harness.
 *
 * Runs the isolated synthetic bout loop (same fixture as probe-bout-endings)
 * with one or more spike levers enabled, then prints the experiment scorecard
 * the validated plan requires:
 *   - ending channel mix + geometry-aware edge involvement (BOUT_ENDING_DIAG)
 *   - edge-crisis funnel: entries, terminal types, lengths, escape margins
 *   - kimarite shares of interest (yorikiri / hatakikomi / uwatenage / throws)
 *   - timeout rate, bout duration mean/max, east/west winner split
 *   - determinism: the whole loop runs twice on identical seeds; outcome
 *     signatures are hashed and compared byte-for-byte
 *
 * Usage:
 *   bun scripts/measure/spike-d13.ts                        # control (no levers)
 *   bun scripts/measure/spike-d13.ts --levers L1,L6
 *   bun scripts/measure/spike-d13.ts --levers L2 --knob beltDisplacementScale=2.0
 *   bun scripts/measure/spike-d13.ts --levers L4 --knob instabilityRecoveryRatio=0.7
 *
 * Levers: L1 orderBoundaryFirst · L2 beltEffectiveDrive · L3 sharedTranslation
 *         L4 instabilityRecovery · L5 glancingCogFalloff · L6 noTorqueTeleport
 *         L7 dynamicCrisisPressure · L8 multiTickEscape
 */

import { createHash } from "node:crypto";
import { SeededRNG } from "@/engine/core/rng";
import { resolveBoutPhysics } from "@/engine/bout/boutPhysics";
import { BOUT_ENDING_DIAG, resetEndingDiag } from "@/engine/bout/boutEndingDiag";
import { SPIKE, resetSpikeToggles } from "@/engine/bout/physics/spikeToggles";
import { reportEndingDiagD13 } from "./endingDiagReport";
import { mockRikishi, makeMockBasho } from "@tests/unit/engine/utils";
import type {
  CombatArchetype,
  TacticalFamily,
  GripPreference,
  GripDepthPreference,
} from "@/engine/types/combat";

function arg(flag: string, fallback: string): string {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const COUNT = parseInt(arg("--count", "2000"), 10);
const SEED = arg("--seed", "spike-d13-v1");
const LEVERS = arg("--levers", "").split(",").map((s) => s.trim()).filter(Boolean);
const KNOBS = process.argv
  .slice(process.argv.indexOf("--knob") >= 0 ? process.argv.indexOf("--knob") + 1 : process.argv.length)
  .filter((s) => s.includes("=") && !s.startsWith("--"));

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
const SPIKE_MUTABLE = SPIKE as unknown as Record<string, boolean | number>;
for (const lever of LEVERS) {
  const key = LEVER_MAP[lever];
  if (!key) {
    console.error(`unknown lever ${lever} — valid: ${Object.keys(LEVER_MAP).join(", ")}`);
    process.exit(2);
  }
  SPIKE_MUTABLE[key] = true;
}
for (const knob of KNOBS) {
  const [k, v] = knob.split("=");
  if (!(k in SPIKE) || typeof SPIKE_MUTABLE[k] !== "number") {
    console.error(`unknown numeric knob ${k}`);
    process.exit(2);
  }
  SPIKE_MUTABLE[k] = parseFloat(v);
}

const ARCHETYPES: CombatArchetype[] = [
  "oshi", "yotsu", "trickster", "speedster", "hybrid", "giant", "tsuppari", "defensive",
];
const STYLES = ["oshi", "yotsu", "hybrid"] as const;
const GRIPS: GripPreference[] = ["none", "migi", "hidari"];
const GRIP_DEPTHS: GripDepthPreference[] = ["standard", "deep", "maemitsu"];
const COUNTER_FAMILIES: TacticalFamily[] = ["push", "belt", "trick", "speed"];

function makeVariedRikishi(rng: SeededRNG, id: string) {
  const archetype = rng.pick(ARCHETYPES);
  const weightKg = rng.int(90, 200);
  const rikishi = mockRikishi(id, {
    style: rng.pick([...STYLES]),
    height: rng.int(165, 195),
    power: rng.int(30, 70),
    speed: rng.int(30, 70),
    balance: rng.int(30, 70),
    technique: rng.int(30, 70),
    aggression: rng.int(30, 70),
    mental: rng.int(30, 70),
    experience: rng.int(30, 70),
    stamina: rng.int(60, 100),
    adaptability: rng.int(30, 70),
    combatProfile: {
      archetype,
      familyPreferences: {
        push: rng.int(10, 45),
        belt: rng.int(10, 45),
        trick: rng.int(10, 45),
        speed: rng.int(10, 45),
      },
      preferredGrip: rng.pick(GRIPS),
      preferredGripDepth: rng.pick(GRIP_DEPTHS),
      statModifiers: {},
      counterFamily: rng.pick(COUNTER_FAMILIES),
      archetypeBehavior: {
        tachiaiSpeedBonus: 0,
        lateralMovementBonus: 0,
        edgeEscapeBonus: 0,
        beltTorqueBonus: 0,
        pushVelocityBonus: 0,
      },
    },
  });
  rikishi.stats.weight = weightKg;
  return rikishi;
}

interface BoutSignature {
  winner: string;
  kimarite: string;
  duration: number;
  timeout: boolean;
}

function runLoop(collectDiag: boolean): {
  signatures: BoutSignature[];
  kimariteFreq: Record<string, number>;
  timeouts: number;
  eastWins: number;
  durations: number[];
} {
  // Always reset — the determinism double-run must not double-count the
  // global diag counters (run B would otherwise accumulate on top of run A).
  void collectDiag;
  resetEndingDiag();
  const signatures: BoutSignature[] = [];
  const kimariteFreq: Record<string, number> = {};
  let timeouts = 0;
  let eastWins = 0;
  const durations: number[] = [];
  for (let i = 0; i < COUNT; i++) {
    const rng = new SeededRNG(`${SEED}-${i}`);
    const bout = {
      id: `probe-${i}`,
      day: 1,
      rikishiEastId: `east-${i}`,
      rikishiWestId: `west-${i}`,
    };
    const east = makeVariedRikishi(rng, `east-${i}`);
    const west = makeVariedRikishi(rng, `west-${i}`);
    const basho = makeMockBasho();
    const { result } = resolveBoutPhysics(bout, east, west, basho);
    const timeout = Boolean(result.isTimeout);
    if (timeout) timeouts++;
    if (result.winner === "east") eastWins++;
    durations.push(result.duration);
    kimariteFreq[result.kimarite as string] = (kimariteFreq[result.kimarite as string] ?? 0) + 1;
    signatures.push({
      winner: result.winner,
      kimarite: result.kimarite as string,
      duration: result.duration,
      timeout,
    });
  }
  return { signatures, kimariteFreq, timeouts, eastWins, durations };
}

function hashSignatures(signatures: BoutSignature[]): string {
  const h = createHash("sha256");
  for (const s of signatures) {
    h.update(`${s.winner}|${s.kimarite}|${s.duration}|${s.timeout}\n`);
  }
  return h.digest("hex");
}

console.log(
  `\n═══ D13 SPIKE — levers [${LEVERS.join("+") || "none (control)"}]` +
    `${KNOBS.length ? ` knobs {${KNOBS.join(", ")}}` : ""} — ${COUNT} bouts, seed ${SEED} ═══`
);

const runA = runLoop(true);
const hashA = hashSignatures(runA.signatures);
const runB = runLoop(false);
const hashB = hashSignatures(runB.signatures);

console.log(`\n── determinism ──`);
console.log(`  run A hash: ${hashA.slice(0, 16)}…  run B hash: ${hashB.slice(0, 16)}…`);
console.log(`  ${hashA === hashB ? "DETERMINISTIC ✓" : "✗✗✗ NON-DETERMINISTIC — lever broken ✗✗✗"}`);

console.log(`\n── outcome shape ──`);
console.log(`  timeouts:        ${runA.timeouts} (${((runA.timeouts / COUNT) * 100).toFixed(1)}%)`);
console.log(
  `  east/west wins:  ${runA.eastWins}/${COUNT - runA.eastWins} (${((runA.eastWins / COUNT) * 100).toFixed(1)}% east)`
);
const mean = runA.durations.reduce((a, b) => a + b, 0) / COUNT;
const max = Math.max(...runA.durations);
console.log(`  duration mean/max: ${mean.toFixed(1)}s / ${max.toFixed(1)}s`);

console.log(`\n── kimarite shares of interest ──`);
for (const k of ["yorikiri", "oshidashi", "hatakikomi", "uwatenage", "shitatenage", "tsukiotoshi", "okuridashi"]) {
  const v = runA.kimariteFreq[k] ?? 0;
  console.log(`  ${k.padEnd(12)} ${((v / COUNT) * 100).toFixed(1)}%`);
}
console.log(`\n── top kimarite ──`);
const sorted = Object.entries(runA.kimariteFreq).sort((a, b) => b[1] - a[1]).slice(0, 8);
for (const [k, v] of sorted) {
  console.log(`  ${k.padEnd(14)} ${((v / COUNT) * 100).toFixed(1)}%`);
}

console.log(`\n── ending channels + geometry (diag) ──`);
const report = reportEndingDiagD13(BOUT_ENDING_DIAG, COUNT);

const d = BOUT_ENDING_DIAG;
const fallsAtEdge = (d.beltfall_pos_atedge ?? 0) + (d.pushfall_pos_atedge ?? 0);
const endingsAtRope =
  (d.crisis_terminal_forced ?? 0) + (d.crisis_terminal_suddendeath ?? 0) + fallsAtEdge + (d.attempt_forceout_atrope ?? 0);
const involvement = endingsAtRope + (d.crisis_terminal_escape ?? 0);
console.log(`\n── spike scorecard summary ──`);
console.log(
  `  geometry-aware edge involvement: ${((involvement / COUNT) * 100).toFixed(1)}%   (real-world force-out anchor ≈54%, baseline 28.2%)`
);
console.log(`  crisis entries: ${d.crisis_entered ?? 0}  escapes: ${d.crisis_terminal_escape ?? 0}  suddendeath share: ${(((d.crisis_terminal_suddendeath ?? 0) / Math.max(1, d.crisis_entered ?? 0)) * 100).toFixed(1)}%`);
if (report.closureFailures.length > 0) process.exitCode = 1;
