/**
 * probe-attrition-decomposition.ts
 * ================================
 * W5.0 measurement instrument — D24 lifecycle-throughput decomposition.
 *
 * The league metabolizes at roughly half the real-world ~15%/yr attrition
 * rate. Before the cadence architecture (W5.1) and hazard calibration
 * (W5.2) can be designed, the throughput must decompose by CHANNEL:
 * which retirement paths fire, at what rates, and how the retiree
 * population is shaped. Every probabilistic channel converts its annual
 * hazard through bashoProb() — pre-W5.1 a 52-evaluations/year assumption — while
 * structural reality is 6-12 evaluations/year depending on mode and
 * owner. This probe measures what the current machinery actually produces
 * so the calibration target table is evidence, not guesswork.
 *
 * Method: faithful weekly-free advancement (365d steps, interactive
 * semantics — the harness that matches production), tracking new
 * historical entries per year with retirementReason bucketing, age
 * distribution of retirees, and per-channel annualized rates against
 * mean active population.
 *
 * Usage: bun scripts/measure/probe-attrition-decomposition.ts [years=4] [seed]
 */

import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { BardEngine } from "@/engine/bard/BardEngine";
import { advanceDaysFaithful } from "../lib/faithfulAdvance";
import type { WorldState } from "@/engine/types/world";

const YEARS = Number(process.argv[2] ?? 4);
const SEED = process.argv[3] ?? "attrition-throughput-seed";

interface RetireeRecord {
  reason: string;
  age: number;
  division: string;
  year: number;
}

function collectRetirees(w: WorldState, seen: Set<string>): RetireeRecord[] {
  const out: RetireeRecord[] = [];
  for (const [id, entry] of w.historicalRikishi ?? new Map()) {
    if (seen.has(id)) continue;
    seen.add(id);
    const reason = (entry as { retirementReason?: string }).retirementReason ?? "(unknown)";
    const birthYear = (entry as { birthYear?: number }).birthYear;
    const retirementYear = (entry as { retirementYear?: number }).retirementYear ?? w.year;
    out.push({
      reason,
      age: birthYear != null ? retirementYear - birthYear : -1,
      division: (entry as { division?: string }).division ?? "?",
      year: retirementYear,
    });
  }
  return out;
}

async function main() {
  await BardEngine.loadDomains();
  let w = generateInitialWorld(SEED);
  const seen = new Set<string>();
  // Mark genesis-historical entries (shouldn't exist, but never count them)
  collectRetirees(w, seen);

  console.log(`═══ ATTRITION DECOMPOSITION (${YEARS}y, seed ${SEED}) ═══`);
  const byReason = new Map<string, number[]>();
  const ageHist = new Map<string, number>();
  let totalRetirements = 0;
  let populationSum = 0;
  let countedYears = 0;

  for (let y = 0; y < YEARS; y++) {
    w = advanceDaysFaithful(w, 365);
    const retirees = collectRetirees(w, seen);
    totalRetirements += retirees.length;
    if (y > 0) {
      // Skip year 1: genesis-transient contamination (initial cohort age
      // skew means year-1 rates are not steady-state)
      populationSum += w.activeRikishiIds.size;
      countedYears++;
    }
    for (const r of retirees) {
      const arr = byReason.get(r.reason) ?? [];
      arr.push(r.year);
      byReason.set(r.reason, arr);
      const bucket = r.age < 0 ? "?" : r.age < 22 ? "16-21" : r.age < 28 ? "22-27" : r.age < 33 ? "28-32" : r.age < 38 ? "33-37" : r.age < 43 ? "38-42" : "43+";
      ageHist.set(bucket, (ageHist.get(bucket) ?? 0) + 1);
    }
    console.log(`y${w.year}: active=${w.activeRikishiIds.size} retirements-this-year=${retirees.length}`);
  }

  const meanActive = populationSum / Math.max(1, countedYears);
  const annualTotal = totalRetirements / YEARS;
  console.log(`\n══ DECOMPOSITION: ${totalRetirements} retirements over ${YEARS}y (${annualTotal.toFixed(1)}/yr) ══`);
  console.log(`mean active population: ${meanActive.toFixed(0)} → aggregate rate ${(annualTotal / meanActive * 100).toFixed(2)}%/yr\n`);

  const rows = [...byReason.entries()].sort((a, b) => b[1].length - a[1].length);
  console.log("channel breakdown (reason → count, /yr, % of population/yr):");
  for (const [reason, years] of rows) {
    const perYear = years.length / YEARS;
    const rate = (perYear / meanActive) * 100;
    console.log(`  ${reason}: ${years.length} total, ${perYear.toFixed(1)}/yr, ${rate.toFixed(2)}%/yr`);
  }

  console.log("\nage-at-retirement distribution:");
  for (const bucket of ["16-21", "22-27", "28-32", "33-37", "38-42", "43+", "?"]) {
    const n = ageHist.get(bucket) ?? 0;
    if (n > 0) console.log(`  ${bucket}: ${n} (${((n / totalRetirements) * 100).toFixed(1)}%)`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
