/**
 * probe-narrative-cost.ts
 * =======================
 * Measures the per-bout narrative-generation cost and the specific scan
 * patterns the bout-narrative beats perform, in a realistic mid-basho world.
 *
 * Run: bunx tsx scripts/measure/probe-narrative-cost.ts [outPath]
 *
 * Two measurement layers:
 *   1. End-to-end: time generateBoutNarrative per bout over a real day's card
 *      (day 1 and day 15 — the days whose beats hit the scans being fixed).
 *   2. Micro: time the individual scan patterns (world-rikishi scans, event-log
 *      forward finds, capped-history forward filters / reverse copies) so the
 *      ceiling of the BoutDayContext fix is quantified independently.
 *
 * Read-only: resolveBout/generateBoutNarrative do not mutate the world, and
 * the world is never advanced past probe setup.
 */

import { setupSimWorld } from "../lib/simSetup";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import { generateBoutNarrative } from "@/engine/bout/boutNarrative";
import { resolveBout } from "@/engine/bout/boutResolver";
import type { WorldState } from "@/engine/types/world";
import type { BashoState, BoutResult, MatchSchedule } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";
import { performance } from "node:perf_hooks";
import { writeFileSync } from "node:fs";

const SEED = "probe-narrative-cost-v1";
const NARRATIVE_REPS = 3;

interface BoutSample {
  day: number;
  division: string;
  narrativeMs: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

function summarize(samples: number[]): { p50: number; p95: number; mean: number; n: number } {
  const sorted = [...samples].sort((a, b) => a - b);
  return {
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
    mean: samples.reduce((a, b) => a + b, 0) / Math.max(1, samples.length),
    n: samples.length,
  };
}

/** Advance into an active basho and stop on the morning of `targetDay`. */
function reachBashoDay(world: WorldState, targetDay: number): WorldState {
  let w = world;
  let guard = 0;
  while (guard++ < 200) {
    const basho = w.competition.basho;
    if (w.cyclePhase === "active_basho" && basho && basho.day === targetDay) return w;
    w = advanceDaysFast(w, 1, { autonomous: true });
  }
  throw new Error(`never reached active basho day ${targetDay}`);
}

/** Resolve one day-`day` card read-only and time narrative generation per bout. */
function sampleDay(world: WorldState, basho: BashoState, day: number): BoutSample[] {
  const out: BoutSample[] = [];
  const card = (basho.matches ?? []).filter((m) => m.day === day && !m.result);
  for (const match of card) {
    const east = world.rikishi.get(match.eastRikishiId);
    const west = world.rikishi.get(match.westRikishiId);
    if (!east || !west) continue;
    const bout = {
      id: match.boutId ?? `probe-d${day}`,
      day,
      rikishiEastId: east.id,
      rikishiWestId: west.id,
      division: east.division,
      playerSide: undefined,
      scheduleMatch: match as Partial<MatchSchedule>,
    };
    const { result } = resolveBout(bout, east, west, basho, undefined, world);
    if (!result) continue;
    // Time repeated narrative generation over the SAME resolved bout — the
    // seeded streams make each invocation deterministic, so this isolates
    // pure execution cost rather than content variance.
    let best = Infinity;
    for (let rep = 0; rep < NARRATIVE_REPS; rep++) {
      const copy: BoutResult = { ...result, pbpLines: undefined };
      const t0 = performance.now();
      generateBoutNarrative(
        copy,
        east,
        west,
        basho.bashoName ?? basho.name,
        day,
        `${result.boutId}-pbp`,
        world
      );
      best = Math.min(best, performance.now() - t0);
    }
    out.push({ day, division: east.division ?? "unknown", narrativeMs: best });
  }
  return out;
}

/** Micro-benchmark the scan patterns the beats perform today. */
function microbenchScans(world: WorldState): Record<string, number> {
  const REPS = 200;
  const results: Record<string, number> = {};

  // 1. demotion-watch floor scan — full world.rikishi iteration per bout.
  {
    const t0 = performance.now();
    for (let i = 0; i < REPS; i++) {
      let floor = 0;
      for (const other of world.rikishi.values()) {
        if (other.division !== "makuuchi" || other.rank !== "maegashira") continue;
        if ((other.rankNumber ?? 0) > floor) floor = other.rankNumber ?? 0;
      }
      if (floor < 0) throw new Error("unreachable");
    }
    results.floorScanUs = ((performance.now() - t0) / REPS) * 1000;
  }

  // 2. event-log forward find — miss case (no matching event), full traversal.
  {
    const log = world.narrative.events?.log ?? [];
    const t0 = performance.now();
    for (let i = 0; i < REPS; i++) {
      const ev = log.find(
        (e) =>
          e.data?.status === "sansho_conditional" &&
          e.data?.rikishiId === "probe-nonexistent-id" &&
          e.day === 15
      );
      if (ev) throw new Error("unreachable");
    }
    results.eventLogFindMissUs = ((performance.now() - t0) / REPS) * 1000;
    results.eventLogLength = log.length;
  }

  // 3. history reverse-copy + find (beatCollapseShadow shape), veteran history.
  {
    let veteran: Rikishi | undefined;
    for (const r of world.rikishi.values()) {
      if (!veteran || (r.history?.length ?? 0) > (veteran.history?.length ?? 0)) veteran = r;
    }
    const history = veteran?.history ?? [];
    const bashoId = "probe-basho";
    const t0 = performance.now();
    for (let i = 0; i < REPS; i++) {
      const prev = [...history].reverse().find((h) => h.bashoId !== bashoId)?.bashoId;
      if (prev === "") throw new Error("unreachable");
    }
    results.historyReverseCopyUs = ((performance.now() - t0) / REPS) * 1000;
    results.maxHistoryLength = history.length;
  }

  // 4. history forward filter for current basho (beatWeekTwoSurge shape).
  {
    let veteran: Rikishi | undefined;
    for (const r of world.rikishi.values()) {
      if (!veteran || (r.history?.length ?? 0) > (veteran.history?.length ?? 0)) veteran = r;
    }
    const history = veteran?.history ?? [];
    const t0 = performance.now();
    for (let i = 0; i < REPS; i++) {
      const bouts = history.filter((h) => h.bashoId === "probe-basho");
      if (bouts.length === -1) throw new Error("unreachable");
    }
    results.historyForwardFilterUs = ((performance.now() - t0) / REPS) * 1000;
  }

  results.rikishiCount = world.rikishi.size;
  return results;
}

async function main() {
  const outPath = process.argv[2];
  let world = await setupSimWorld(SEED, { player: "first" });

  // Reach day 2 of a basho — the autonomous tick resolves day-1 bouts in
  // the same tick the basho starts, so no resting world exists at day-1
  // morning. Day 2 carries the same beat mix minus the day-1-only scans.
  world = reachBashoDay(world, 2);
  const day1World = world;
  const day1Basho = world.competition.basho;
  if (!day1Basho) throw new Error("no basho at day 1");
  const day1Samples = sampleDay(day1World, day1Basho, 2);

  world = reachBashoDay(world, 15);
  const day15Basho = world.competition.basho;
  if (!day15Basho) throw new Error("no basho at day 15");
  const day15Samples = sampleDay(world, day15Basho, 15);

  const micro = microbenchScans(world);

  const report = {
    seed: SEED,
    cardinalities: {
      rikishi: micro.rikishiCount,
      eventLogLength: micro.eventLogLength,
      maxHistoryLength: micro.maxHistoryLength,
      day1Bouts: day1Samples.length,
      day15Bouts: day15Samples.length,
    },
    narrativePerBoutMs: {
      day1: summarize(day1Samples.map((s) => s.narrativeMs)),
      day15: summarize(day15Samples.map((s) => s.narrativeMs)),
    },
    scanCostMicroseconds: {
      floorScan: micro.floorScanUs,
      eventLogFindMiss: micro.eventLogFindMissUs,
      historyReverseCopy: micro.historyReverseCopyUs,
      historyForwardFilter: micro.historyForwardFilterUs,
    },
  };

  console.log(JSON.stringify(report, null, 2));
  if (outPath) {
    writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log(`written to ${outPath}`);
  }
}

void main();
