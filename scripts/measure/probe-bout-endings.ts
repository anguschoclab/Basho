/**
 * probe-bout-endings.ts — measure the bout ending-channel distribution directly.
 *
 * The kimarite-inversion investigation isolated the upstream driver: not the
 * labeling pipeline (frequency-correct by design) but which ending CHANNEL
 * the physics produces. Sim bouts end by collapse far more than by boundary
 * exit (validation-run decomposition: exits 24% vs real-world ~48-50%), so
 * yorikiri — which lives only in the belt-exit channel — is structurally
 * starved while hatakikomi (push-collapse) inflates.
 *
 * This probe runs the synthetic bout harness (compare-engines fixture style)
 * and reports BOUT_ENDING_DIAG: the four classification channels, the edge
 * crisis funnel (entries / escapes / conversion), and the residual share
 * (technique-attempt wins + hiwaza + timeouts — endings that never reach a
 * terminal classifier).
 *
 * Run: bun scripts/measure/probe-bout-endings.ts [--count 2000] [--seed X]
 */

import { SeededRNG } from "@/engine/core/rng";
import { resolveBoutPhysics } from "@/engine/bout/boutPhysics";
import { BOUT_ENDING_DIAG, resetEndingDiag } from "@/engine/bout/boutEndingDiag";
import { reportEndingDiagD13 } from "./endingDiagReport";
import { createRikishiFixture as mockRikishi, createBashoFixture as makeMockBasho } from "@tests/helpers/utils/factoryCore";
import type { CombatArchetype, TacticalFamily, GripPreference, GripDepthPreference } from "@/engine/types/combat";

function arg(flag: string, fallback: string): string {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const COUNT = parseInt(arg("--count", "2000"), 10);
const SEED = arg("--seed", "ending-probe-v1");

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
    stats: {
      power: rng.int(30, 70),
      speed: rng.int(30, 70),
      balance: rng.int(30, 70),
      technique: rng.int(30, 70),
      aggression: rng.int(30, 70),
      mental: rng.int(30, 70),
      experience: rng.int(30, 70),
      stamina: rng.int(60, 100),
      adaptability: rng.int(30, 70),
    },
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

resetEndingDiag();
const kimariteFreq: Record<string, number> = {};
let timeouts = 0;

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
  if (result.isTimeout) timeouts++;
  kimariteFreq[result.kimarite as string] = (kimariteFreq[result.kimarite as string] ?? 0) + 1;
}

console.log(`\n═══ BOUT ENDING CHANNELS (${COUNT} synthetic bouts, seed ${SEED}) ═══`);
const d = BOUT_ENDING_DIAG;
const channels = ["push_exit", "belt_exit", "push_fall", "belt_fall"];
let classified = 0;
for (const c of channels) {
  const v = d[c] ?? 0;
  classified += v;
  console.log(`  ${c.padEnd(12)} ${v.toString().padStart(5)}  (${((v / COUNT) * 100).toFixed(1)}%)`);
}
const residual = COUNT - classified;
console.log(`  residual    ${residual.toString().padStart(5)}  (${((residual / COUNT) * 100).toFixed(1)}%)  <- technique-attempt wins + hiwaza + specials`);
console.log(`  (timeouts: ${timeouts})`);

console.log(`\n═══ EDGE CRISIS FUNNEL ═══`);
const entered = d.crisis_entered ?? 0;
const escaped = d.crisis_escaped ?? 0;
const fromBelt = d.crisis_from_belt ?? 0;
const fromPush = d.crisis_from_push ?? 0;
console.log(`  crises entered: ${entered} (${((entered / COUNT) * 100).toFixed(1)}% of bouts)`);
console.log(`    from push battle: ${fromPush}  from belt battle: ${fromBelt}`);
console.log(`  escaped: ${escaped} (${entered > 0 ? ((escaped / entered) * 100).toFixed(1) : 0}% of crises)`);
console.log(`  ended at rope: ${entered - escaped} (${entered > 0 ? (((entered - escaped) / entered) * 100).toFixed(1) : 0}%)`);

const syntheticReport = reportEndingDiagD13(d, COUNT);
if (syntheticReport.closureFailures.length > 0) process.exitCode = 1;

console.log(`\n═══ interpretation reference ═══`);
console.log(`  real-world: exits total ~48-50% of bouts (belt-exit alone >=30%); sim target belt_exit channel`);
console.log(`  current sim belt_exit share: ${(((d.belt_exit ?? 0) / COUNT) * 100).toFixed(1)}%`);

console.log(`\n═══ top kimarite in sample ═══`);
const sorted = Object.entries(kimariteFreq).sort((a, b) => b[1] - a[1]).slice(0, 8);
for (const [k, v] of sorted) {
  console.log(`  ${k.padEnd(14)} ${((v / COUNT) * 100).toFixed(1)}%`);
}

// ─── real-population mode ─────────────────────────────────────────────────
// The synthetic fixture (random stats, zeroed archetype behavior) does NOT
// reproduce the inversion — yorikiri 18.8% / hatakikomi 4.2% there — which is
// itself the decisive clue: whatever generates the inversion lives in the
// difference between fixture rikishi and real generated ones. --mode real
// samples actual sekitori from a generated world.
async function runRealMode() {
  const { setupSimWorld } = await import("../lib/simSetup");
  const world = await setupSimWorld(SEED);
  const sekitori = [];
  for (const id of world.activeRikishiIds) {
    const r = world.rikishi.get(id);
    if (r && (r.division === "makuuchi" || r.division === "juryo")) sekitori.push(r);
  }
  console.log(`sampled ${sekitori.length} sekitori from generated world (seed ${SEED})`);
  resetEndingDiag();
  const freq: Record<string, number> = {};
  const archetypeWins: Record<string, number> = {};
  const archetypeBouts: Record<string, number> = {};
  let n = 0;
  for (let i = 0; i < COUNT; i++) {
    const rng = new SeededRNG(`${SEED}-real-${i}`);
    const east = sekitori[rng.int(0, sekitori.length - 1)];
    let west = sekitori[rng.int(0, sekitori.length - 1)];
    if (west.id === east.id) west = sekitori[(sekitori.indexOf(east) + 1) % sekitori.length];
    const bout = { id: `real-${i}`, day: 1, rikishiEastId: east.id, rikishiWestId: west.id };
    const basho = makeMockBasho();
    const { result } = resolveBoutPhysics(bout, east, west, basho);
    n++;
    freq[result.kimarite as string] = (freq[result.kimarite as string] ?? 0) + 1;
    const wa = (result.winner === "east" ? east : west).combatProfile?.archetype ?? "unknown";
    archetypeWins[wa] = (archetypeWins[wa] ?? 0) + 1;
    for (const r of [east, west]) {
      const a = r.combatProfile?.archetype ?? "unknown";
      archetypeBouts[a] = (archetypeBouts[a] ?? 0) + 1;
    }
  }
  const d2 = BOUT_ENDING_DIAG;
  console.log(`\n═══ REAL-POPULATION CHANNELS (${n} bouts) ═══`);
  let cl = 0;
  for (const c of ["push_exit", "belt_exit", "push_fall", "belt_fall"]) {
    const v = d2[c] ?? 0;
    cl += v;
    console.log(`  ${c.padEnd(12)} ${((v / n) * 100).toFixed(1)}%`);
  }
  console.log(`  residual    ${(((n - cl) / n) * 100).toFixed(1)}%`);
  const ent = d2.crisis_entered ?? 0, esc = d2.crisis_escaped ?? 0;
  console.log(`  crisis: entered ${((ent / n) * 100).toFixed(1)}% of bouts, escaped ${ent > 0 ? ((esc / ent) * 100).toFixed(1) : 0}%`);
  console.log(`    from push: ${d2.crisis_from_push ?? 0}  from belt: ${d2.crisis_from_belt ?? 0}`);
  const realReport = reportEndingDiagD13(d2, n);
  if (realReport.closureFailures.length > 0) process.exitCode = 1;
  console.log(`\n═══ top kimarite ═══`);
  for (const [k, v] of Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 8)) {
    console.log(`  ${k.padEnd(14)} ${((v / n) * 100).toFixed(1)}%`);
  }
  console.log(`\n═══ archetype win shares (share of wins / share of bouts) ═══`);
  const totBouts = Object.values(archetypeBouts).reduce((a, b) => a + b, 0);
  for (const [a, w] of Object.entries(archetypeWins).sort((x, y) => y[1] - x[1])) {
    const winShare = (w / n) * 100;
    const boutShare = ((archetypeBouts[a] ?? 0) / totBouts) * 200; // each bout has 2 participants
    console.log(`  ${a.padEnd(12)} wins ${winShare.toFixed(1)}%  presence ${boutShare.toFixed(1)}%  ratio ${(winShare / Math.max(boutShare, 0.1)).toFixed(2)}`);
  }
}

const MODE = arg("--mode", "synthetic");
if (MODE === "real") {
  await runRealMode();
}

