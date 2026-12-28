/**
 * probe-venue-rank-memory.ts — DF4/DF5 measurement harness.
 *
 * Harvests per-rikishi per-basho CareerSnapshots across a multi-year autosim
 * (collecting after EACH basho, before the 6-entry careerHistory window
 * truncates) and answers two folk-memory measurement questions:
 *
 * DF4 — venue/calendar affinity: is per-rikishi win-rate dispersion across
 *       basho months larger than binomial noise under the null (no affinity)?
 * DF5 — rank-curse memory: do rikishi debuting at sanyaku ranks (first basho
 *       at komusubi/sekiwake) underperform their own subsequent basho at the
 *       same rank? (Within-rikishi paired comparison controls strength.)
 *
 * Run: bun scripts/sim/probe-venue-rank-memory.ts [--years N] [--seed X]
 */
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import type { WorldState } from "@/engine/types/world";

const { BardEngine } = await import("@/engine/bard/BardEngine");
await BardEngine.loadDomains();

const years = Number(process.argv.find((a) => a.startsWith("--years"))?.split("=")[1] ?? 6);
const seed = process.argv.find((a) => a.startsWith("--seed"))?.split("=")[1] ?? "venue-rank-probe-v1";

interface Snap {
  rikishiId: string;
  bashoName: string;
  rank: string;
  wins: number;
  losses: number;
}

// ── harvest ─────────────────────────────────────────────────────────────
let world: WorldState = generateInitialWorld(seed);
world = { ...world, playerHeyaId: undefined };

const seen = new Set<string>();
const snaps: Snap[] = [];

function harvest(w: WorldState) {
  for (const r of w.rikishi.values()) {
    for (const cs of r.careerHistory ?? []) {
      const key = `${r.id}|${cs.bashoId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      snaps.push({
        rikishiId: r.id,
        bashoName: cs.bashoName,
        rank: cs.rank,
        wins: cs.wins,
        losses: cs.losses,
      });
    }
  }
  // Retired rikishi fall out of world.rikishi — harvest the historical store too.
  const hist = (w as { historicalRikishi?: Map<string, { careerHistory?: import("@/engine/types/history").CareerSnapshot[] }> }).historicalRikishi;
  if (hist instanceof Map) {
    for (const [id, hr] of hist) {
      for (const cs of hr.careerHistory ?? []) {
        const key = `${id}|${cs.bashoId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        snaps.push({
          rikishiId: id,
          bashoName: cs.bashoName,
          rank: cs.rank,
          wins: cs.wins,
          losses: cs.losses,
        });
      }
    }
  }
}

const t0 = Date.now();
for (let y = 0; y < years; y++) {
  const result = runAutoSim(world, {
    duration: { type: "years", count: 1 },
    stopConditions: [],
    verbosity: "minimal",
    delegationPolicy: "balanced",
    observerMode: true,
  });
  world = result.finalWorld;
  harvest(world);
  console.log(`…year ${y + 1} done (${snaps.length} snapshots, ${((Date.now() - t0) / 1000).toFixed(0)}s)`);
}

console.log(`\nHarvested ${snaps.length} rikishi-basho snapshots over ${years} years\n`);

// ── DF4: venue/calendar dispersion vs binomial null ─────────────────────
// Per rikishi with ≥2 bashos in ≥2 distinct basho months: group win rates
// by bashoName. Under the null (no affinity), per-month deviation from the
// rikishi's own mean is binomial noise. Excess variance across the
// population signals real affinity structure.
const byRikishiMonth = new Map<string, Map<string, { w: number; n: number }>>();
for (const s of snaps) {
  if (s.wins + s.losses === 0) continue;
  let m = byRikishiMonth.get(s.rikishiId);
  if (!m) { m = new Map(); byRikishiMonth.set(s.rikishiId, m); }
  const cell = m.get(s.bashoName) ?? { w: 0, n: 0 };
  cell.w += s.wins;
  cell.n += s.wins + s.losses;
  m.set(s.bashoName, cell);
}

let zSum = 0, zSqSum = 0, zCount = 0;
const rikishiZ: number[] = [];
for (const [, months] of byRikishiMonth) {
  const distinctMonths = [...months.values()].filter((c) => c.n >= 15).length;
  if (distinctMonths < 2) continue;
  let totalW = 0, totalN = 0;
  for (const c of months.values()) { totalW += c.w; totalN += c.n; }
  const p = totalW / totalN;
  if (p <= 0 || p >= 1) continue;
  // chi-square-ish standardized dispersion across this rikishi's months
  let chi2 = 0, df = 0;
  for (const c of months.values()) {
    if (c.n < 15) continue;
    const exp = p * c.n;
    chi2 += ((c.w - exp) ** 2) / Math.max(1, exp * (1 - p));
    df++;
  }
  if (df < 2) continue;
  // z-score of chi2 vs its asymptotic mean df-1, variance 2(df-1)
  const mean = df - 1;
  const z = (chi2 - mean) / Math.sqrt(2 * mean);
  rikishiZ.push(z);
  zSum += z; zSqSum += z * z; zCount++;
}
const zMean = zCount ? zSum / zCount : 0;
const zVar = zCount ? zSqSum / zCount - zMean * zMean : 0;
console.log(`DF4 venue/calendar dispersion: ${zCount} rikishi with multi-month samples`);
console.log(`  z-score mean ${zMean.toFixed(3)} (null ≈ 0), variance ${zVar.toFixed(3)} (null ≈ 1)`);
const positiveTail = rikishiZ.filter((z) => z > 2).length;
console.log(`  z>2 share: ${(100 * positiveTail / Math.max(1, zCount)).toFixed(1)}% (null ≈ 2.3%)`);
console.log(`  VERDICT: ${zMean > 0.5 || positiveTail / Math.max(1, zCount) > 0.08 ? "SIGNAL — affinity structure present" : "NULL — no emergent affinity; mechanic would be needed for the texture"}`);

// ── DF5: rank-curse — first vs subsequent basho at sanyaku rank ─────────
// Within-rikishi paired: order each rikishi's bashos at komusubi/sekiwake
// chronologically (harvest order approximates it via insertion), compare
// debut-basho win rate vs the same rikishi's later bashos at that rank.
const SANYAKU = new Set(["komusubi", "sekiwake"]);
const byRikishiRank = new Map<string, Snap[]>();
for (const s of snaps) {
  if (!SANYAKU.has(s.rank)) continue;
  const key = `${s.rikishiId}|${s.rank}`;
  const list = byRikishiRank.get(key) ?? [];
  list.push(s);
  byRikishiRank.set(key, list);
}
let debutW = 0, debutN = 0, laterW = 0, laterN = 0, pairs = 0;
let debutUnderperform = 0;
for (const [, list] of byRikishiRank) {
  if (list.length < 3) continue;
  const first = list[0];
  const rest = list.slice(1);
  const restW = rest.reduce((a, s) => a + s.wins, 0);
  const restN = rest.reduce((a, s) => a + s.wins + s.losses, 0);
  if (restN < 15) continue;
  pairs++;
  debutW += first.wins; debutN += first.wins + first.losses;
  laterW += restW; laterN += restN;
  if (first.wins / (first.wins + first.losses) < restW / restN - 0.1) debutUnderperform++;
}
console.log(`\nDF5 rank-curse paired scan: ${pairs} rikishi-rank cohorts (komusubi+sekiwake)`);
if (pairs > 0) {
  console.log(`  debut-basho win rate ${(100 * debutW / debutN).toFixed(1)}% vs later same-rank ${(100 * laterW / laterN).toFixed(1)}%`);
  console.log(`  cohorts where debut underperforms own baseline by >10pp: ${(100 * debutUnderperform / pairs).toFixed(1)}%`);
  const diff = laterW / laterN - debutW / debutN;
  console.log(`  VERDICT: ${diff > 0.03 ? "SIGNAL — debut-at-rank collapse present (curse texture is emergent)" : "NULL — no emergent curse; folk-memory media would be pure texture"}`);
}
