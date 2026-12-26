/**
 * probe-veteran-longevity.ts
 * ==========================
 * D26 measurement instrument — salaried-veteran longevity and decline-shape
 * evidence. Measurement-only: reads production state through the faithful
 * tick pipeline, never mutates it.
 *
 * Two artifacts:
 *  - basho-end texture rows (6/year): age/division occupancy, per-age stat
 *    distributions, division-floor masking counts, win rates by age/division
 *  - outcome rows flushed AT DETECTION (never batched to basho end):
 *    retirements and salaried→unsalaried demotions with pre-demotion stat
 *    evidence from the prior daily observation
 *
 * Harness contract: setupSimWorld(seed) + repeated advanceDaysFaithful(world,
 * 7, { onDay }). The daily observer carries outcome detection and basho
 * identity tracking; weekly boundaries carry basho-end texture emission.
 * Basho end is exactly the first weekly sample satisfying
 * phase === "post_basho" && priorSamplePhase !== "post_basho" — valid because
 * postBashoDays starts at 7 and the transition check reads the pre-decrement
 * value, so the phase survives the seventh daily decrement and cannot be
 * skipped by a 7-day grid. Publication fires at the post_basho→interim
 * boundary, so the basho object is still attached at detection.
 *
 * Usage: bun scripts/measure/probe-veteran-longevity.ts [years=20] [seed]
 *        [outDir=scratch/measure/d26] [label=pre]
 */

import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setupSimWorld } from "../lib/simSetup";
import { advanceDaysFaithful } from "../lib/faithfulAdvance";
import { isEphemeralMaezumoEntrant } from "@/engine/basho/maezumoPrelims";
import { getEffectiveCeiling } from "@/engine/training/TrainingMath";
import { DIVISION_FLOOR_MAKUUCHI, DIVISION_FLOOR_JURYO } from "@/constants/engine/training";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Division } from "@/engine/types/banzuke";

const years = Number(process.argv[2] ?? 20);
const seed = process.argv[3] ?? "d26-alpha";
const outDir = process.argv[4] ?? "scratch/measure/d26";
const label = process.argv[5] ?? "pre";
const WEEKS_PER_YEAR = 52;
const RSS_LIMIT_BYTES = 4 * 1024 ** 3;
const SALARIED: ReadonlySet<string> = new Set(["makuuchi", "juryo"]);

mkdirSync(outDir, { recursive: true });
const texturePath = join(outDir, `veteran-longevity-${seed}-${label}.jsonl`);
const outcomesPath = join(outDir, `veteran-longevity-outcomes-${seed}-${label}.jsonl`);
writeFileSync(texturePath, "");
writeFileSync(outcomesPath, "");

function emit(path: string, row: unknown): void {
  appendFileSync(path, JSON.stringify(row) + "\n");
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

function ageOf(world: WorldState, r: { birthYear: number }): number {
  return world.year - r.birthYear;
}

function divisionFloor(division: string): number | null {
  if (division === "makuuchi") return DIVISION_FLOOR_MAKUUCHI;
  if (division === "juryo") return DIVISION_FLOOR_JURYO;
  return null;
}

function ageBand(age: number): string {
  if (age < 25) return "u25";
  if (age <= 28) return "25_28";
  if (age <= 32) return "29_32";
  if (age <= 36) return "33_36";
  if (age <= 39) return "37_39";
  return "40_plus";
}

// ─── outcome detection (daily observer) ───

let prevWorld: WorldState | null = null;

function scanOutcomes(world: WorldState, probeDay: number): void {
  if (!prevWorld) return;
  const detectedSimWeek = Math.floor((probeDay - 1) / 7) + 1;
  const detectedElapsedYear = Math.floor((detectedSimWeek - 1) / WEEKS_PER_YEAR) + 1;

  for (const id of prevWorld.activeRikishiIds) {
    if (world.activeRikishiIds.has(id)) {
      // ── present in both: salaried→unsalaried demotion detection ──
      const prevR = prevWorld.rikishi.get(id);
      const nowR = world.rikishi.get(id);
      if (!prevR || !nowR) continue;
      if (SALARIED.has(prevR.division) && !SALARIED.has(nowR.division)) {
        // Payload evidence is the PRIOR daily observation — pre-publication,
        // before publication aftermath or later training can alter it. The
        // cached world must flow into getEffectiveCeiling: omitting it makes
        // the helper assume age 25.
        const wins = prevR.currentBashoWins ?? 0;
        const losses = prevR.currentBashoLosses ?? 0;
        emit(outcomesPath, {
          schemaVersion: 1,
          kind: "salaried_demotion_outcome",
          seed,
          label,
          rikishiId: id,
          detectedProbeDay: probeDay,
          detectedSimWeek,
          detectedElapsedYear,
          age: ageOf(world, prevR),
          from: prevR.division,
          to: nowR.division,
          power: prevR.stats?.power ?? 0,
          speed: prevR.stats?.speed ?? 0,
          technique: prevR.stats?.technique ?? 0,
          mental: prevR.stats?.mental ?? 0,
          powerEffectiveCeiling: getEffectiveCeiling(prevR, "power", prevWorld),
          speedEffectiveCeiling: getEffectiveCeiling(prevR, "speed", prevWorld),
          techniqueEffectiveCeiling: getEffectiveCeiling(prevR, "technique", prevWorld),
          mentalEffectiveCeiling: getEffectiveCeiling(prevR, "mental", prevWorld),
          priorBashoWinRate: wins + losses > 0 ? wins / (wins + losses) : -1,
        });
      }
      continue;
    }

    // ── absent now: retirement detection ──
    const archived = world.historicalRikishi?.get(id);
    if (!archived) {
      const prevR = prevWorld.rikishi.get(id);
      if (prevR && isEphemeralMaezumoEntrant(prevR)) continue; // scheduling-artifact cleanup, not career population
      throw new Error(
        `artifact validation failure: ${id} left activeRikishiIds without historical archival ` +
          `(probeDay ${probeDay}) — neither retirement nor ephemeral filler cleanup`
      );
    }
    const reason = (archived as { retirementReason?: unknown }).retirementReason;
    if (typeof reason !== "string") {
      throw new Error(
        `artifact validation failure: ${id} archived without a string retirementReason ` +
          `(probeDay ${probeDay}) — no "Unknown" probe fallback permitted`
      );
    }
    const prevR = prevWorld.rikishi.get(id);
    const birthYear = (archived as { birthYear?: number }).birthYear ?? prevR?.birthYear ?? world.year;
    const division = prevR?.division ?? "jonokuchi";
    // Full records carry careerPeakDivision (fall back to division); compact
    // RetiredRikishiSummary records carry peakDivision instead.
    const asFull = archived as { careerPeakDivision?: Division; division?: Division };
    const asSummary = archived as { peakDivision?: Division };
    const careerPeakDivision = asFull.careerPeakDivision ?? asFull.division ?? asSummary.peakDivision ?? division;
    emit(outcomesPath, {
      schemaVersion: 1,
      kind: "retirement_outcome",
      seed,
      label,
      rikishiId: id,
      detectedProbeDay: probeDay,
      detectedSimWeek,
      detectedElapsedYear,
      age: world.year - birthYear,
      division,
      careerPeakDivision,
      reason,
    });
  }
}

// ─── basho identity tracking ───
// The probe tracks (world.competition.basho.year, .bashoName) while a basho
// object exists. Publication clears the object at the post_basho→interim
// boundary — always after the post_basho sample that measures it. If the
// identity rolls or the object clears without an intervening post-basho
// sample, that is instrumentation failure, never silent gap-filling.

let trackedIdentityKey: string | null = null;
let trackedIdentityRowEmitted = false;

function trackBashoIdentity(world: WorldState): void {
  const basho = world.competition.basho;
  const key = basho ? `${basho.year}:${basho.bashoName}` : null;
  if (key === trackedIdentityKey) return; // no change — same object identity or both absent
  // A transition happened: creation (null → key), publication clear (key →
  // null), or atomic roll (key1 → key2). In every case the OUTGOING identity,
  // if there was one, must already have been measured at its post-basho
  // sample — otherwise a basho end escaped measurement.
  if (trackedIdentityKey !== null && !trackedIdentityRowEmitted) {
    throw new Error(
      `instrumentation failure: basho identity ${trackedIdentityKey} cleared or rolled to ` +
        `${key ?? "absent"} without an intervening post-basho sample — a basho end was never measured`
    );
  }
  trackedIdentityKey = key;
  trackedIdentityRowEmitted = false;
}

// ─── basho-end texture rows ───

function textureRow(world: WorldState, simWeek: number, bashoOrdinal: number) {
  const basho = world.competition.basho;
  if (!basho) {
    throw new Error(
      "instrumentation failure: post_basho sample with no basho object attached — " +
        "identity cannot be read at detection"
    );
  }
  // Validate and partition the career population.
  let ephemeral = 0;
  const career: Rikishi[] = [];
  for (const id of world.activeRikishiIds) {
    const r = world.rikishi.get(id);
    if (!r) {
      throw new Error(
        `probe/world integrity failure: active id ${id} has no world.rikishi record ` +
          `at basho-end sample week ${simWeek}`
      );
    }
    if (isEphemeralMaezumoEntrant(r)) ephemeral++;
    else career.push(r);
  }

  const bands: Record<string, number> = { u25: 0, "25_28": 0, "29_32": 0, "33_36": 0, "37_39": 0, "40_plus": 0 };
  const salaried37Plus: string[] = [];
  let salaried = 0;
  let unsalaried = 0;
  let unsalaried30Plus = 0;
  let activeAge45 = 0;
  let activeOver45 = 0;

  interface Bucket {
    n: number;
    power: number[];
    speed: number[];
    technique: number[];
    mental: number[];
    balance: number[];
    powerFloorBoundCount: number;
    powerCeilingBelowFloorCount: number;
  }
  const statBuckets = new Map<string, Bucket>();
  const winBuckets = new Map<string, { n: number; wins: number; losses: number }>();

  for (const r of career) {
    const age = ageOf(world, r);
    const isSalaried = SALARIED.has(r.division);
    const salary = isSalaried ? "salaried" : "unsalaried";
    if (isSalaried) {
      salaried++;
      bands[ageBand(age)]++;
      if (age >= 37) salaried37Plus.push(r.id);
    } else {
      unsalaried++;
      if (age >= 30) unsalaried30Plus++;
    }
    if (age === 45) activeAge45++;
    if (age > 45) activeOver45++;

    const key = `${age}:${salary}`;
    let bucket = statBuckets.get(key);
    if (!bucket) {
      bucket = {
        n: 0, power: [], speed: [], technique: [], mental: [], balance: [],
        powerFloorBoundCount: 0, powerCeilingBelowFloorCount: 0,
      };
      statBuckets.set(key, bucket);
    }
    bucket.n++;
    const power = r.stats?.power ?? 0;
    bucket.power.push(power);
    bucket.speed.push(r.stats?.speed ?? 0);
    bucket.technique.push(r.stats?.technique ?? 0);
    bucket.mental.push(r.stats?.mental ?? 0);
    bucket.balance.push(r.stats?.balance ?? 0);

    const floor = divisionFloor(r.division);
    if (floor !== null) {
      const ceiling = getEffectiveCeiling(r, "power", world);
      if (power === floor && ceiling < floor) bucket.powerFloorBoundCount++;
      if (ceiling < floor) bucket.powerCeilingBelowFloorCount++;
    }

    const wins = r.currentBashoWins ?? 0;
    const losses = r.currentBashoLosses ?? 0;
    if (wins + losses > 0) {
      const wKey = `${age}:${r.division}`;
      const wb = winBuckets.get(wKey) ?? { n: 0, wins: 0, losses: 0 };
      wb.n++;
      wb.wins += wins;
      wb.losses += losses;
      winBuckets.set(wKey, wb);
    }
  }

  const statAgeSamples = [...statBuckets.entries()]
    .map(([key, b]) => {
      const [ageStr, salary] = key.split(":");
      return {
        age: Number(ageStr),
        salary,
        n: b.n,
        power: distributionSummary(b.power),
        speed: distributionSummary(b.speed),
        technique: distributionSummary(b.technique),
        mental: distributionSummary(b.mental),
        balance: distributionSummary(b.balance),
        powerFloorBoundCount: b.powerFloorBoundCount,
        powerCeilingBelowFloorCount: b.powerCeilingBelowFloorCount,
      };
    })
    .sort((a, b) => a.age - b.age || (a.salary < b.salary ? -1 : 1));

  const winRateByAgeDivision = [...winBuckets.entries()]
    .map(([key, wb]) => {
      const [ageStr, division] = key.split(":");
      return {
        age: Number(ageStr),
        division,
        n: wb.n,
        wins: wb.wins,
        losses: wb.losses,
        winRate: wb.wins / (wb.wins + wb.losses),
      };
    })
    .sort((a, b) => a.age - b.age || (a.division < b.division ? -1 : 1));

  return {
    schemaVersion: 1,
    kind: "basho_end",
    seed,
    label,
    simYear: world.year,
    simWeek,
    elapsedYear: Math.floor((simWeek - 1) / WEEKS_PER_YEAR) + 1,
    bashoOrdinal,
    bashoYear: basho.year,
    bashoName: basho.bashoName,
    active: {
      total: world.activeRikishiIds.size,
      ephemeralMaezumo: ephemeral,
      careerActive: career.length,
      salaried,
      unsalaried,
      salariedAgeBands: bands,
      salaried37PlusRikishiIds: [...new Set(salaried37Plus)],
      unsalaried30Plus,
      activeAge45,
      activeOver45,
    },
    statAgeSamples,
    winRateByAgeDivision,
  };
}

// ─── main loop ───

async function main() {
  let world: WorldState = await setupSimWorld(seed);
  console.log(`═══ VETERAN-LONGEVITY PROBE (${years} years, seed ${seed}, label ${label}) ═══`);
  console.log(`initial actives: ${world.activeRikishiIds.size}`);

  // Genesis is the prior observation for day 1 — outcomes on the very first
  // day are detectable rather than invisible.
  prevWorld = world;
  trackBashoIdentity(world);
  let probeDay = 0;
  const onDay = (w: WorldState) => {
    probeDay++;
    scanOutcomes(w, probeDay);
    trackBashoIdentity(w);
    prevWorld = w;
  };

  let priorSamplePhase = world.cyclePhase;
  let bashoOrdinal = 0;

  const totalWeeks = years * WEEKS_PER_YEAR;
  for (let w = 0; w < totalWeeks; w++) {
    world = advanceDaysFaithful(world, 7, { onDay });
    const simWeek = w + 1;

    // Weekly forced GC — behavior-transparent (no WeakRef/FinalizationRegistry
    // semantics anywhere in the engine; WeakMap caches recompute). The memprobe
    // experiment (scratch/memprobe.jsonl) showed this halves probe RSS: JSC
    // ratchets heap capacity to the high-water mark and never returns it, so
    // collecting weekly keeps the mark near live state. 10y/20y feasibility
    // depends on it. (Bun.gc is untyped under the repo's node-types tsconfig,
    // hence the globalThis access.)
    (globalThis as { Bun?: { gc: (force: boolean) => void } }).Bun?.gc(true);

    // Basho end: first weekly sample inside post_basho after leaving it.
    const isBashoEnd = world.cyclePhase === "post_basho" && priorSamplePhase !== "post_basho";
    priorSamplePhase = world.cyclePhase;

    if (isBashoEnd) {
      bashoOrdinal++;
      emit(texturePath, textureRow(world, simWeek, bashoOrdinal));
      trackedIdentityRowEmitted = true;
    }

    if (simWeek % 52 === 0) {
      console.log(
        `year ${simWeek / 52}: actives=${world.activeRikishiIds.size} bashoOrd=${bashoOrdinal} ` +
          `probeDay=${probeDay} rss=${Math.round(process.memoryUsage().rss / 1024 / 1024)}MiB`
      );
    }

    // Memory guard — after rows due at this boundary have flushed.
    if (process.memoryUsage().rss > RSS_LIMIT_BYTES) {
      console.error(`RSS budget exceeded at simWeek ${simWeek} — exiting 42 with valid prefix artifact`);
      process.exit(42);
    }
  }
  console.log(`done — ${totalWeeks} weeks, ${bashoOrdinal} basho ends, probeDay ${probeDay}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
