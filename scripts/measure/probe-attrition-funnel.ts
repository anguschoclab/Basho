/**
 * probe-attrition-funnel.ts — which gate kills each retirement path?
 *
 * Commit-6 measured attrition at ~5/year in a ~710-man population
 * (real-world: ~100/year, ~15% turnover). The retirement machinery has
 * five pre-MIN_AGE and natural-age paths, each a chain of gates. This
 * probe measures the funnel: for every active rikishi in a matured world
 * (3 years in, past the genesis transient), how many pass each successive
 * gate of each path? The gate where the count collapses to ~0 is the
 * structural blocker.
 *
 * Also reports:
 *   - age distribution of the active population (genesis skew check)
 *   - careerHistory length distribution (data-availability check)
 *   - per-path pass-all-gates counts = the maximum theoretical weekly
 *     attrition surface before probability rolls
 *
 * Run: bun scripts/measure/probe-attrition-funnel.ts [--years 3] [--seed X]
 */

import { setupSimWorld } from "../lib/simSetup";
import { advanceDaysFaithful } from "../lib/faithfulAdvance";
import {
  RETIREMENT_STALL_MIN_AGE,
  RETIREMENT_STALL_DEEP_AGE,
  RETIREMENT_STALL_WINDOW_BASHO,
  RETIREMENT_CEILING_MIN_AGE,
  RETIREMENT_FALLEN_MIN_AGE,
  RETIREMENT_NATURAL_AGE_START,
  RETIREMENT_STAGNANT_AGE,
} from "@/constants/engine/career";
import { DROPOUT_MIN_AGE, DROPOUT_MAX_AGE } from "@/constants/engine/illness";
import type { Rikishi } from "@/engine/types/rikishi";
import type { WorldState } from "@/engine/types/world";

function arg(flag: string, fallback: string): string {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const YEARS = parseInt(arg("--years", "3"), 10);
const SEED = arg("--seed", "e2e-year-of-bashos-v1");

const STALL_DIVISIONS = new Set(["jonokuchi", "jonidan"]);
const STALL_DIVISIONS_DEEP = new Set(["jonokuchi", "jonidan", "sandanme"]);
const CEILING_DIVISIONS = new Set(["jonokuchi", "jonidan", "sandanme", "makushita"]);
const DROPOUT_DIVISIONS = new Set(["jonokuchi", "jonidan", "sandanme", "makushita"]);

interface Funnel {
  label: string;
  gates: string[];
  counts: number[];
}

function record(funnel: Funnel, stage: number, passed: boolean): boolean {
  if (!passed) return false;
  funnel.counts[stage] += 1;
  return true;
}

function funnelFor(label: string, gates: string[]): Funnel {
  return { label, gates, counts: gates.map(() => 0) };
}

function evaluateRikishi(r: Rikishi, world: WorldState, funnels: Funnel[]): void {
  const age = world.year - r.birthYear;
  const hist = r.careerHistory ?? [];
  const last = hist.at(-1);
  const peak = r.careerPeakDivision ?? r.division;

  // --- Path 1: youth dropout ---
  const f1 = funnels[0];
  const debutAge =
    r.debutYear !== undefined && r.debutYear <= world.year ? world.year - r.debutYear : undefined;
  const inAgeWindow = age >= DROPOUT_MIN_AGE && age <= DROPOUT_MAX_AGE;
  const inDebutWindow = debutAge !== undefined && debutAge <= 2 && age <= DROPOUT_MAX_AGE + 4;
  if (record(f1, 0, inAgeWindow || inDebutWindow))
    if (record(f1, 1, DROPOUT_DIVISIONS.has(r.division))) {
      const struggling = last ? last.wins <= last.losses : false;
      record(f1, 2, struggling || Boolean(r.isBanzukeGai));
    }

  // --- Path 2: lower-division stall ---
  const f2 = funnels[1];
  if (record(f2, 0, age >= RETIREMENT_STALL_MIN_AGE)) {
    const stallDivs = age >= RETIREMENT_STALL_DEEP_AGE ? STALL_DIVISIONS_DEEP : STALL_DIVISIONS;
    if (record(f2, 1, Boolean(peak && stallDivs.has(peak)))) {
      const recent = hist.slice(-RETIREMENT_STALL_WINDOW_BASHO);
      if (record(f2, 2, recent.length >= RETIREMENT_STALL_WINDOW_BASHO))
        if (record(f2, 3, recent.every((h) => stallDivs.has(h.division)))) {
          const stalled =
            age >= RETIREMENT_STALL_DEEP_AGE
              ? recent.reduce((s, h) => s + h.wins, 0) <= recent.reduce((s, h) => s + h.losses, 0)
              : recent.every((h) => h.wins <= h.losses);
          record(f2, 4, stalled);
        }
    }
  }

  // --- Path 3: ceiling stall ---
  const f3 = funnels[2];
  if (record(f3, 0, age >= RETIREMENT_CEILING_MIN_AGE))
    if (record(f3, 1, peak === "makushita"))
      if (record(f3, 2, CEILING_DIVISIONS.has(r.division))) {
        const recent = hist.slice(-RETIREMENT_STALL_WINDOW_BASHO);
        if (record(f3, 3, recent.length >= RETIREMENT_STALL_WINDOW_BASHO))
          record(
            f3,
            4,
            recent.every((h) => CEILING_DIVISIONS.has(h.division) && h.wins <= h.losses)
          );
      }

  // --- Path 4: fallen from salary ---
  const f4 = funnels[3];
  if (record(f4, 0, age >= RETIREMENT_FALLEN_MIN_AGE))
    if (record(f4, 1, Boolean(peak && !CEILING_DIVISIONS.has(peak))))
      if (record(f4, 2, CEILING_DIVISIONS.has(r.division))) {
        const recent = hist.slice(-RETIREMENT_STALL_WINDOW_BASHO);
        if (record(f4, 3, recent.length >= RETIREMENT_STALL_WINDOW_BASHO))
          if (record(f4, 4, recent.every((h) => CEILING_DIVISIONS.has(h.division)))) {
            const losing =
              recent.reduce((s, h) => s + h.wins, 0) <= recent.reduce((s, h) => s + h.losses, 0);
            record(f4, 5, losing);
          }
      }

  // --- Path 5: natural age curve ---
  const f5 = funnels[4];
  record(f5, 0, age >= RETIREMENT_NATURAL_AGE_START);

  // --- Path 6: jonokuchi stagnation (post-28) ---
  const f6 = funnels[5];
  if (record(f6, 0, age >= 28))
    record(f6, 1, r.division === "jonokuchi" && age > RETIREMENT_STAGNANT_AGE);
}

async function main() {
  let world = await setupSimWorld(SEED);

  // Genesis age distribution
  const genesisAges: number[] = [];
  for (const id of world.activeRikishiIds) {
    const r = world.rikishi.get(id);
    if (r) genesisAges.push(world.year - r.birthYear);
  }
  genesisAges.sort((a, b) => a - b);
  const pct = (arr: number[], p: number) => arr[Math.floor(arr.length * p)];

  console.log(`attrition funnel probe — seed=${SEED}, maturing ${YEARS} years`);
  console.log(
    `genesis ages: n=${genesisAges.length} p10=${pct(genesisAges, 0.1)} p25=${pct(genesisAges, 0.25)} median=${pct(genesisAges, 0.5)} p75=${pct(genesisAges, 0.75)} p90=${pct(genesisAges, 0.9)}`
  );
  const genesisBands = [0, 0, 0, 0, 0];
  for (const a of genesisAges) {
    if (a <= 18) genesisBands[0]++;
    else if (a <= 21) genesisBands[1]++;
    else if (a <= 25) genesisBands[2]++;
    else if (a <= 30) genesisBands[3]++;
    else genesisBands[4]++;
  }
  console.log(
    `genesis age bands: <=18:${genesisBands[0]} 19-21:${genesisBands[1]} 22-25:${genesisBands[2]} 26-30:${genesisBands[3]} 31+:${genesisBands[4]}`
  );

  for (let w = 0; w < YEARS * 52; w++) {
    world = advanceDaysFaithful(world, 7);
  }

  const funnels: Funnel[] = [
    funnelFor("youth dropout", ["age/debut window", "dropout division", "struggling/gai"]),
    funnelFor("lower-div stall", [
      "age>=21",
      "peak in stall divs",
      "hist>=6",
      "all-6 in divs",
      "losing season",
    ]),
    funnelFor("ceiling stall", [
      "age>=30",
      "peak==makushita",
      "in unsalaried",
      "hist>=6",
      "all losing",
    ]),
    funnelFor("fallen from salary", [
      "age>=27",
      "peak salaried",
      "now unsalaried",
      "hist>=6",
      "all-6 unsalaried",
      "losing agg",
    ]),
    funnelFor("natural age curve", ["age>=34"]),
    funnelFor("jonokuchi stagnant 28+", ["age>=28", "jonokuchi & age>28"]),
  ];

  let active = 0;
  const ages: number[] = [];
  const histLens: number[] = [];
  let noHist = 0;
  let withPeakRank = 0;
  let withKKstreak = 0;
  let withMakuuchiBasho = 0;
  const divCounts: Record<string, number> = {};

  for (const id of world.activeRikishiIds) {
    const r = world.rikishi.get(id);
    if (!r) continue;
    active++;
    const age = world.year - r.birthYear;
    ages.push(age);
    const hl = (r.careerHistory ?? []).length;
    histLens.push(hl);
    if (hl === 0) noHist++;
    if (r.careerPeakRank) withPeakRank++;
    if ((r.consecutiveKachiKoshi ?? 0) > 0) withKKstreak++;
    if ((r.makuuchiBashoCount ?? 0) > 0) withMakuuchiBasho++;
    divCounts[r.division] = (r.division in divCounts ? divCounts[r.division] : 0) + 1;
    evaluateRikishi(r, world, funnels);
  }

  console.log(
    `post-basho field population: withHistory=${active - noHist} withPeakRank=${withPeakRank} withKKstreak=${withKKstreak} withMakuuchiBasho=${withMakuuchiBasho} (of ${active})`
  );
  console.log(`history ledger entries: ${world.history?.ledger?.length ?? "n/a"}`);

  ages.sort((a, b) => a - b);
  histLens.sort((a, b) => a - b);

  console.log(`\nafter ${YEARS} years: active=${active}`);
  console.log(
    `ages: p10=${pct(ages, 0.1)} median=${pct(ages, 0.5)} p90=${pct(ages, 0.9)} max=${ages[ages.length - 1]}`
  );
  const bands = [0, 0, 0, 0, 0];
  for (const a of ages) {
    if (a <= 18) bands[0]++;
    else if (a <= 21) bands[1]++;
    else if (a <= 25) bands[2]++;
    else if (a <= 30) bands[3]++;
    else bands[4]++;
  }
  console.log(`age bands: <=18:${bands[0]} 19-21:${bands[1]} 22-25:${bands[2]} 26-30:${bands[3]} 31+:${bands[4]}`);
  console.log(
    `careerHistory len: zero=${noHist} p10=${pct(histLens, 0.1)} median=${pct(histLens, 0.5)} p90=${pct(histLens, 0.9)}`
  );
  console.log(`divisions: ${JSON.stringify(divCounts)}`);

  console.log(`\nper-path funnel (pass-all-gates = max weekly attrition surface):`);
  for (const f of funnels) {
    const stages = f.gates.map((g, i) => `${g}:${f.counts[i]}`).join(" → ");
    console.log(`  ${f.label.padEnd(24)} ${stages}`);
  }

  // Realized per-path retirement counts — the ground-truth throughput the
  // funnel surface converts into. historicalRikishi carries retirement
  // reason strings; count entries stamped during the matured window.
  const reasonCounts: Record<string, number> = {};
  let totalRetired = 0;
  for (const [, h] of world.historicalRikishi ?? new Map()) {
    const reason = (h as { retirementReason?: string }).retirementReason ?? "unknown";
    reasonCounts[reason] = (reasonCounts[reason] ?? 0) + 1;
    totalRetired++;
  }
  console.log(`\nrealized retirements over ${YEARS}y window: total=${totalRetired} (${(totalRetired / YEARS).toFixed(1)}/yr vs real-world ~100/yr)`);
  for (const [reason, n] of Object.entries(reasonCounts).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${n.toString().padStart(4)}  ${reason}`);
  }

  console.log(`\ninterpretation aid:`);
  console.log(`  real-world turnover ~15%/yr of ~650 = ~100/yr = ~2/week`);
  console.log(`  pass-all-gates counts are the pool each path's probability roll draws on WEEKLY`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
