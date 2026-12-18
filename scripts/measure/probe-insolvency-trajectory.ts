/**
 * probe-insolvency-trajectory.ts — the in-vivo economic failure-timescale
 * measurement for Commit 7b.
 *
 * The audit's static arithmetic says a 0-sekitori stable bleeds ~¥200k/week
 * structural (~¥10.4M/yr) against starting funds of ¥15M — ~1.4 years to
 * zero. Yet most such stables survive for years in real simulation, because
 * the static frame excludes dynamic income (sponsor tiers, koenkai growth,
 * jungyo shares, gate distributions) and the bailout-loan ladder. This probe
 * measures what actually happens: per-heya weekly funds trajectories over
 * six faithful years, decomposed by sekitori class.
 *
 * Reports:
 *   - median in-vivo net weekly flow by sekitori class (excl. loan-injection
 *     weeks) — the number the static crossover probe CANNOT see
 *   - time-to-first-insolvency (funds < 0) distribution by class
 *   - insolvency incidence + recovery rate (insolvent → solvent again)
 *   - bailout-loan usage ladder (how deep the spiral goes)
 *   - closure/merger events with their pre-event funds shape
 *
 * Run: bun scripts/measure/probe-insolvency-trajectory.ts [--years 6] [--seed X]
 */

import { setupSimWorld } from "../lib/simSetup";
import { advanceDaysFaithful } from "../lib/faithfulAdvance";
import type { WorldState } from "@/engine/types/world";

function arg(flag: string, fallback: string): string {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const YEARS = parseInt(arg("--years", "6"), 10);
const SEED = arg("--seed", "e2e-year-of-bashos-v1");

const SEKITORI_DIVISIONS = new Set(["makuuchi", "juryo"]);

interface Snap {
  week: number;
  funds: number;
  sekitori: number;
  roster: number;
  loans: number;
  benefactor: boolean;
}

function sekitoriCount(world: WorldState, heyaId: string): number {
  let n = 0;
  const heya = world.heyas.get(heyaId);
  if (!heya) return 0;
  for (const rid of heya.rikishiIds ?? []) {
    const r = world.rikishi.get(rid);
    if (r && SEKITORI_DIVISIONS.has(r.division)) n++;
  }
  return n;
}

async function main() {
  let world = await setupSimWorld(SEED);
  const heyaIds = [...world.heyas.keys()].sort();
  const series = new Map<string, Snap[]>();
  for (const id of heyaIds) series.set(id, []);

  const totalWeeks = YEARS * 52;
  for (let wnum = 0; wnum < totalWeeks; wnum++) {
    world = advanceDaysFaithful(world, 7);
    for (const id of heyaIds) {
      const heya = world.heyas.get(id);
      if (!heya) continue; // closed/merged away
      series.get(id)?.push({
        week: wnum,
        funds: heya.funds,
        sekitori: sekitoriCount(world, id),
        roster: heya.rikishiIds?.length ?? 0,
        loans: heya.activeLoans?.length ?? 0,
        benefactor: heya.activeLoans?.some((l) => l.type === "benefactor") ?? false,
      });
    }
  }

  // ── Analysis ──────────────────────────────────────────────────────────
  console.log(`\n═══ insolvency trajectory probe — ${YEARS}y faithful, seed ${SEED} ═══`);
  console.log(`tracked heyas: ${heyaIds.length}`);

  // Class by sekitori count at genesis week 0
  const classOf = new Map<string, number>();
  for (const [id, snaps] of series) {
    classOf.set(id, snaps.length > 0 ? snaps[0].sekitori : 0);
  }

  // 1. In-vivo net weekly flow by sekitori class — median of week-to-week
  //    funds deltas, excluding weeks where a loan was active or newly
  //    appeared (injection/contamination) and excluding basho prize weeks
  //    is impossible from snapshots — but the median across ~300 weeks is
  //    dominated by ordinary weeks, so it is a fair structural read.
  console.log(`\n── in-vivo net weekly flow by sekitori-class-at-genesis (median yen/week, loan-weeks excluded) ──`);
  for (const klass of [0, 1, 2]) {
    const deltas: number[] = [];
    for (const [id, snaps] of series) {
      if (classOf.get(id) !== klass) continue;
      for (let i = 1; i < snaps.length; i++) {
        if (snaps[i].loans > 0 || snaps[i - 1].loans > 0) continue;
        deltas.push(snaps[i].funds - snaps[i - 1].funds);
      }
    }
    deltas.sort((a, b) => a - b);
    const med = deltas.length ? deltas[Math.floor(deltas.length / 2)] : 0;
    const p25 = deltas.length ? deltas[Math.floor(deltas.length * 0.25)] : 0;
    const p75 = deltas.length ? deltas[Math.floor(deltas.length * 0.75)] : 0;
    console.log(`  ${klass}-sekitori-at-genesis: median ${Math.round(med).toLocaleString()} [p25 ${Math.round(p25).toLocaleString()} .. p75 ${Math.round(p75).toLocaleString()}] (n=${deltas.length} week-samples)`);
  }

  // 2. Insolvency incidence + time-to-first by class
  console.log(`\n── insolvency incidence (funds < 0 at any weekly sample) ──`);
  for (const klass of [0, 1, 2]) {
    const ids = [...series.keys()].filter((id) => classOf.get(id) === klass);
    let everInsolvent = 0;
    const timesToFirst: number[] = [];
    let recovered = 0;
    for (const id of ids) {
      const snaps = series.get(id) ?? [];
      const firstIdx = snaps.findIndex((s) => s.funds < 0);
      if (firstIdx >= 0) {
        everInsolvent++;
        timesToFirst.push(firstIdx);
        // recovery: any later sample back above zero sustained 8+ weeks
        for (let j = firstIdx + 8; j < snaps.length; j++) {
          if (snaps.slice(j - 8, j).every((s) => s.funds >= 0)) {
            recovered++;
            break;
          }
        }
      }
    }
    timesToFirst.sort((a, b) => a - b);
    const medT = timesToFirst.length ? timesToFirst[Math.floor(timesToFirst.length / 2)] : null;
    console.log(
      `  ${klass}-sekitori: ${everInsolvent}/${ids.length} ever insolvent` +
        (medT !== null ? ` | median time-to-first ${medT}wk (~${(medT / 52).toFixed(1)}y)` : "") +
        ` | recovered-sustained: ${recovered}`
    );
  }

  // 3. Bailout-loan ladder usage
  console.log(`\n── bailout ladder depth ──`);
  let anyLoan = 0;
  let benefactor = 0;
  for (const [, snaps] of series) {
    if (snaps.some((s) => s.loans > 0)) anyLoan++;
    if (snaps.some((s) => s.benefactor)) benefactor++;
  }
  console.log(`  heyas ever carrying bailout loans: ${anyLoan}/${series.size} | reached benefactor tier: ${benefactor}`);

  // 4. Survivorship — which genesis heyas vanish from the map
  const survivors = new Set([...world.heyas.keys()]);
  const vanished = heyaIds.filter((id) => !survivors.has(id));
  console.log(`\n── closures/mergers over ${YEARS}y: ${vanished.length}/${heyaIds.length} genesis heyas vanished ──`);
  for (const id of vanished) {
    const snaps = series.get(id) ?? [];
    const last = snaps[snaps.length - 1];
    const klass = classOf.get(id) ?? 0;
    if (last) {
      console.log(
        `  ${id}: vanished after wk${last.week} | class ${klass}-sek | final funds ${(last.funds / 1e6).toFixed(1)}M | loans ${last.loans} | roster ${last.roster}`
      );
    }
  }

  // 5. End-state funds distribution by class
  console.log(`\n── end-state funds by class (surviving heyas, millions yen) ──`);
  for (const klass of [0, 1, 2]) {
    const finals: number[] = [];
    for (const [id, snaps] of series) {
      if (classOf.get(id) !== klass || !snaps.length) continue;
      const last = snaps[snaps.length - 1];
      if (last.week >= totalWeeks - 2) finals.push(last.funds / 1e6);
    }
    finals.sort((a, b) => a - b);
    if (finals.length) {
      console.log(
        `  ${klass}-sekitori: median ${finals[Math.floor(finals.length / 2)].toFixed(1)}M [min ${finals[0].toFixed(1)} .. max ${finals[finals.length - 1].toFixed(1)}] (n=${finals.length})`
      );
    }
  }
}

main().catch((err) => {
  console.error("probe failed:", err);
  process.exit(1);
});
