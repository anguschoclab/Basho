/**
 * probe-momentum-equilibrium.ts
 * =============================
 * D25.0 measurement instrument — momentum/satisfaction/stress equilibrium
 * texture and agency request/incident volume. Measurement-only: reads
 * production state through the faithful tick pipeline, never mutates it.
 *
 * One artifact: weekly rows `<outDir>/momentum-equilibrium-<seed>-<label>.jsonl`.
 *
 * Harness contract: setupSimWorld(seed) + repeated advanceDaysFaithful(world,
 * 7) — deliberately NO daily observer: every measured quantity is
 * weekly-phase-native (counter deltas, distributions, phase classification)
 * and basho-end detection is exact at weekly boundaries by the
 * postBashoDays=7 argument (the phase survives the seventh daily decrement,
 * so a 7-day grid cannot skip it). The freeze guard lives inside
 * advanceDaysFaithful itself and is inherited.
 *
 * Counter deltas come from AGENCY_DIAG — behavior-neutral module-global
 * counters incremented at the exact production branch points in
 * phase01_week_rikishi_agency. The probe reads monotonic deltas per weekly
 * sample; legacy event/governance signatures are not needed.
 *
 * Usage: bun scripts/measure/probe-momentum-equilibrium.ts [years=4] [seed]
 *        [outDir=scratch/measure/d25] [label=pre]
 */

import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setupSimWorld } from "../lib/simSetup";
import { advanceDaysFaithful } from "../lib/faithfulAdvance";
import { isEphemeralMaezumoEntrant } from "@/engine/basho/maezumoPrelims";
import { AGENCY_DIAG } from "@/engine/tick/phases/phase01_week_rikishi_agency";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";

const years = Number(process.argv[2] ?? 4);
const seed = process.argv[3] ?? "d25-alpha";
const outDir = process.argv[4] ?? "scratch/measure/d25";
const label = process.argv[5] ?? "pre";
const WEEKS_PER_YEAR = 52;
const RSS_LIMIT_BYTES = 4 * 1024 ** 3;

const REQUEST_TYPES = [
  "request_rest",
  "request_intensity",
  "seek_transfer",
  "retirement_consideration",
  "tactic_dispute",
  "mentor_request",
] as const;

mkdirSync(outDir, { recursive: true });
const artifactPath = join(outDir, `momentum-equilibrium-${seed}-${label}.jsonl`);
writeFileSync(artifactPath, "");

function emit(row: unknown): void {
  appendFileSync(artifactPath, JSON.stringify(row) + "\n");
}

function percentileNearest(sortedAsc: number[], q: number): number {
  if (sortedAsc.length === 0) return 0;
  return sortedAsc[Math.floor((sortedAsc.length - 1) * q)];
}

function distributionSummary(vals: number[]) {
  if (vals.length === 0) return { n: 0, mean: 0, min: 0, p25: 0, p50: 0, p75: 0, max: 0 };
  const sorted = [...vals].sort((a, b) => a - b);
  return {
    n: vals.length,
    mean: vals.reduce((a, b) => a + b, 0) / vals.length,
    min: sorted[0],
    p25: percentileNearest(sorted, 0.25),
    p50: percentileNearest(sorted, 0.5),
    p75: percentileNearest(sorted, 0.75),
    max: sorted[sorted.length - 1],
  };
}

/** Exact production loyalty bands (RikishiAgencyService deriveDisposition). */
function satisfactionBand(s: number): "loyal" | "wavering" | "restless" | "discontent" {
  if (s >= 65) return "loyal";
  if (s >= 45) return "wavering";
  if (s >= 25) return "restless";
  return "discontent";
}

function careerPopulationOf(world: WorldState): { career: Rikishi[]; ephemeral: number } {
  let ephemeral = 0;
  const career: Rikishi[] = [];
  for (const id of world.activeRikishiIds) {
    const r = world.rikishi.get(id);
    // An active id with no rikishi record is probe/world integrity failure —
    // hard-error the artifact, never silently count as missing data.
    if (!r) {
      throw new Error(
        `probe-momentum-equilibrium integrity failure: active id ${id} has no world.rikishi record ` +
          `(simYear ${world.year})`
      );
    }
    if (isEphemeralMaezumoEntrant(r)) ephemeral++;
    else career.push(r);
  }
  return { career, ephemeral };
}

function sampleWeeklyRow(
  world: WorldState,
  simWeek: number,
  isBashoEnd: boolean,
  reqDeltas: Record<string, number>,
  incDeltas: { scandal: number; welfare: number }
): void {
  const { career, ephemeral } = careerPopulationOf(world);

  const momentumVals: number[] = [];
  let mMissing = 0;
  let belowMin = 0;
  let aboveMax = 0;
  let atMinus5 = 0;
  let atPlus5 = 0;
  let absAtLeast0_5 = 0;
  const satVals: number[] = [];
  let sMissing = 0;
  const bands = { loyal: 0, wavering: 0, restless: 0, discontent: 0 };
  const stressVals: number[] = [];
  let atLeast70 = 0;

  for (const r of career) {
    // momentum — canonical band [-5,+5]; absent/non-finite counts as
    // corruption-missing only, finite out-of-band in belowMin/aboveMax.
    const m = r.momentum;
    if (typeof m === "number" && Number.isFinite(m)) {
      momentumVals.push(m);
      if (m < -5) belowMin++;
      if (m > 5) aboveMax++;
      if (m === -5) atMinus5++;
      if (m === 5) atPlus5++;
      if (Math.abs(m) >= 0.5) absAtLeast0_5++;
    } else {
      mMissing++;
    }
    // satisfaction — stored agency state written by the weekly agency phase;
    // rikishi without agency state are excluded from n but counted in missing.
    const s = r.agency?.satisfaction;
    if (typeof s === "number" && Number.isFinite(s)) {
      satVals.push(s);
      bands[satisfactionBand(s)]++;
    } else {
      sMissing++;
    }
    // stress — missing behavior stress reads as 0, matching production reads.
    const st = r.behavior?.stress ?? 0;
    stressVals.push(st);
    if (st >= 70) atLeast70++;
  }

  emit({
    schemaVersion: 1,
    kind: "weekly",
    seed,
    label,
    simWeek,
    year: world.year,
    week: world.week ?? world.calendar?.currentWeek ?? 0,
    phase: world.cyclePhase,
    isBashoEnd,
    active: {
      total: world.activeRikishiIds.size,
      ephemeralMaezumo: ephemeral,
      careerActive: career.length,
    },
    momentum: {
      ...distributionSummary(momentumVals),
      missing: mMissing,
      belowMin,
      aboveMax,
      atMinus5,
      atPlus5,
      absAtLeast0_5,
    },
    satisfaction: {
      ...distributionSummary(satVals),
      missing: sMissing,
      ...bands,
    },
    stress: { ...distributionSummary(stressVals), atLeast70 },
    requestsDelta: reqDeltas,
    incidentsDelta: incDeltas,
  });
}

async function main(): Promise<void> {
  console.log(`═══ MOMENTUM-EQUILIBRIUM PROBE (${years} years, seed ${seed}, label ${label}) ═══`);
  let world = await setupSimWorld(seed);
  const totalWeeks = years * WEEKS_PER_YEAR;

  // Counter-delta state: AGENCY_DIAG is module-global monotonic; each weekly
  // row carries the delta since the previous sample.
  const prevReq: Record<string, number> = {};
  let prevScandal = 0;
  let prevWelfare = 0;
  let priorSamplePhase: string | null = null;

  for (let simWeek = 1; simWeek <= totalWeeks; simWeek++) {
    world = advanceDaysFaithful(world, 7);

    const reqDeltas: Record<string, number> = {};
    for (const t of REQUEST_TYPES) {
      const key = `request_generated::${t}`;
      const now = AGENCY_DIAG[key] ?? 0;
      reqDeltas[t] = now - (prevReq[key] ?? 0);
      prevReq[key] = now;
    }
    const scandalNow = AGENCY_DIAG["incident_escalated::scandal"] ?? 0;
    const welfareNow = AGENCY_DIAG["incident_escalated::welfare"] ?? 0;
    const incDeltas = { scandal: scandalNow - prevScandal, welfare: welfareNow - prevWelfare };
    prevScandal = scandalNow;
    prevWelfare = welfareNow;

    // Weekly forced GC — harness-only, behavior-transparent (D26 memprobe:
    // JSC ratchets heap capacity to the high-water mark and never returns it;
    // collecting weekly keeps the mark near live state and halves peak RSS).
    (globalThis as { Bun?: { gc: (force: boolean) => void } }).Bun?.gc(true);

    const phase = world.cyclePhase;
    const isBashoEnd = phase === "post_basho" && priorSamplePhase !== "post_basho";
    sampleWeeklyRow(world, simWeek, isBashoEnd, reqDeltas, incDeltas);
    priorSamplePhase = phase;

    // Memory guard — exact contract: end of every 7-day advancement, after
    // rows due at that boundary have flushed; exit 42 over the 4 GiB guard.
    const rss = process.memoryUsage().rss;
    if (rss > RSS_LIMIT_BYTES) {
      console.error(`RSS ABORT: ${Math.round(rss / 1024 ** 2)}MiB > 4GiB at simWeek ${simWeek} — partial artifact preserved`);
      process.exit(42);
    }

    if (simWeek % WEEKS_PER_YEAR === 0) {
      console.log(
        `year ${simWeek / WEEKS_PER_YEAR}: actives=${world.activeRikishiIds.size} ` +
          `phase=${phase} rss=${Math.round(rss / 1024 ** 2)}MiB`
      );
    }
  }
  console.log(`done — ${totalWeeks} weeks, seed ${seed}, label ${label}`);
}

await main();
