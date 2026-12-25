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
import { getRikishi } from "@/engine/core/queries";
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

  const compositionSnapshots: string[] = [];
  const rawRecords: object[] = [];
  for (let y = 0; y < YEARS; y++) {
    w = advanceDaysFaithful(w, 365);
    const retirees = collectRetirees(w, seen);
    totalRetirements += retirees.length;
    const postTransient = y > 0;
    if (postTransient) {
      // Skip year 1: genesis-transient contamination (initial cohort age
      // skew means year-1 rates are not steady-state)
      populationSum += w.activeRikishiIds.size;
      countedYears++;
    }
    for (const r of retirees) {
      rawRecords.push({ simYear: y + 1, ...r });
      if (!postTransient) continue; // rates computed post-transient only
      const arr = byReason.get(r.reason) ?? [];
      arr.push(r.year);
      byReason.set(r.reason, arr);
      const bucket = r.age < 0 ? "?" : r.age < 22 ? "16-21" : r.age < 28 ? "22-27" : r.age < 33 ? "28-32" : r.age < 38 ? "33-37" : r.age < 43 ? "38-42" : "43+";
      ageHist.set(bucket, (ageHist.get(bucket) ?? 0) + 1);
    }
    // Population composition snapshot — exposure analysis input for W5.2
    // calibration (per-channel eligible-pool shares derivable analytically).
    const ageBuckets = { u22: 0, a22_27: 0, a28_32: 0, a33_37: 0, a38p: 0 };
    const divisionCounts = new Map<string, number>();
    let unsalariedVeteran30 = 0;
    for (const id of w.activeRikishiIds) {
      const r = getRikishi(w, id);
      if (!r) continue;
      const age = w.year - r.birthYear;
      if (age < 22) ageBuckets.u22++;
      else if (age < 28) ageBuckets.a22_27++;
      else if (age < 33) ageBuckets.a28_32++;
      else if (age < 38) ageBuckets.a33_37++;
      else ageBuckets.a38p++;
      divisionCounts.set(r.division, (divisionCounts.get(r.division) ?? 0) + 1);
      if (age >= 30 && (r.division === "makushita" || r.division === "sandanme" || r.division === "jonidan" || r.division === "jonokuchi")) unsalariedVeteran30++;
    }
    const snap = `y${w.year} composition: u22=${ageBuckets.u22} 22-27=${ageBuckets.a22_27} 28-32=${ageBuckets.a28_32} 33-37=${ageBuckets.a33_37} 38+=${ageBuckets.a38p} | unsalaried30+=${unsalariedVeteran30} | ` +
      [...divisionCounts.entries()].sort((a, b) => b[1] - a[1]).map(([d, n]) => `${d}=${n}`).join(" ");
    compositionSnapshots.push(snap);
    console.log(`y${w.year}: active=${w.activeRikishiIds.size} retirements-this-year=${retirees.length}`);
  }

  const meanActive = populationSum / Math.max(1, countedYears);
  const rateYears = Math.max(1, countedYears); // post-transient window
  const postTransientTotal = [...byReason.values()].reduce((sum, arr) => sum + arr.length, 0);
  const annualTotal = postTransientTotal / rateYears;
  console.log(`\n══ DECOMPOSITION: ${postTransientTotal} post-transient retirements over ${rateYears}y (${annualTotal.toFixed(1)}/yr; ${totalRetirements} incl year-1 transient) ══`);
  console.log(`mean active population: ${meanActive.toFixed(0)} → aggregate rate ${(annualTotal / meanActive * 100).toFixed(2)}%/yr\n`);

  const rows = [...byReason.entries()].sort((a, b) => b[1].length - a[1].length);
  console.log("channel breakdown (reason → count, /yr, % of population/yr) — post-transient window:");
  for (const [reason, years] of rows) {
    const perYear = years.length / rateYears;
    const rate = (perYear / meanActive) * 100;
    console.log(`  ${reason}: ${years.length} total, ${perYear.toFixed(1)}/yr, ${rate.toFixed(2)}%/yr`);
  }

  console.log("\npopulation composition snapshots (exposure analysis input):");
  for (const snap of compositionSnapshots) console.log(`  ${snap}`);

  // Raw per-retiree records — post-hoc windowing/channel analysis without
  // re-simming. Written next to stdout capture by the caller if redirected;
  // path is deterministic per seed for the iteration harness.
  const roundTag = process.env.DECOMP_ROUND ? `${process.env.DECOMP_ROUND}-` : "";
  const outPath = `${process.env.HOME}/d23-evidence/decomp-raw-${roundTag}${SEED}.jsonl`;
  const { writeFileSync } = await import("fs");
  writeFileSync(outPath, rawRecords.map((r) => JSON.stringify(r)).join("\n") + "\n");
  console.log(`\nraw records: ${rawRecords.length} → ${outPath}`);

  console.log("\nage-at-retirement distribution:");
  for (const bucket of ["16-21", "22-27", "28-32", "33-37", "38-42", "43+", "?"]) {
    const n = ageHist.get(bucket) ?? 0;
    if (n > 0) console.log(`  ${bucket}: ${n} (${((n / Math.max(1, postTransientTotal)) * 100).toFixed(1)}%)`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
