/**
 * probe-retention-decomposition.ts
 * ================================
 * D22-revisit measurement instrument — retention-class heap decomposition.
 *
 * The D26 memprobe anatomy measured live-heap growth of 40-122 MiB/yr
 * (pre-pruning) but could not attribute the mass: the counted collections
 * are only thousands of entries while the heap holds millions of strings
 * (1.1M at year 1 → 5.6M at year 4 — strings ARE the heap mass driver).
 * The D22 retention verdicts (cold rivalry pairs PRUNED, permanent
 * population RETAINED, durable events RETAINED-as-bounded) were made under
 * a ~10MB/yr projection; the register directs revisiting them with measured
 * numbers. Decisive experiment:
 *
 *   - run the faithful sim post-pruning at HEAD, same seed as the memprobe
 *     baseline for comparability with the pre-pruning anatomy
 *   - quarterly: force GC, capture heapStats + total string count
 *   - walk the world object graph attributing object/string/array mass to
 *     depth-2 segment paths (narrative.events, history.ledger, rikishi, …)
 *   - census the decision-relevant classes exactly: durable vs non-durable
 *     events, rivalry pairs total/both-active/dead, population masses
 *
 * Attribution check: walker string count vs heapStats string count — the
 * ratio bounds how much of the heap the world graph explains vs module-level
 * and transient retention.
 *
 * Usage: bun scripts/measure/probe-retention-decomposition.ts <years> <outfile>
 */
import { appendFileSync, writeFileSync } from "node:fs";
import { setupSimWorld } from "../lib/simSetup";
import { advanceDaysFaithful } from "../lib/faithfulAdvance";
import { isDurableEvent } from "@/engine/events/events";
import type { WorldState } from "@/engine/types/world";

interface HeapStats {
  heapSize: number;
  heapCapacity: number;
  extraMemorySize: number;
  objectCount: number;
  objectTypeCounts: Record<string, number>;
}
const heapStats = (process.getBuiltinModule("bun:jsc") as { heapStats: () => HeapStats }).heapStats;
const bunGc = (globalThis as { Bun?: { gc: (force: boolean) => void } }).Bun?.gc;

const years = Number(process.argv[2] ?? "4");
const outPath = process.argv[3] ?? "scratch/measure/d22/retention-decomp.jsonl";
writeFileSync(outPath, "");

interface SegmentMass {
  objects: number;
  arrays: number;
  strings: number;
  stringChars: number;
  mapEntries: number;
}

function newMass(): SegmentMass {
  return { objects: 0, arrays: 0, strings: 0, stringChars: 0, mapEntries: 0 };
}

/**
 * Iterative DFS over the world graph. Aggregates mass by path truncated to
 * `topKey` or `topKey.secondKey` for the segmented domains. Strings are
 * primitives — no reference-identity dedup is possible, so shared strings
 * are counted once per referencing slot (upper-bound semantics; the
 * heapStats cross-check quantifies the inflation).
 */
function walkWorld(world: WorldState): Record<string, SegmentMass> {
  const segments: Record<string, SegmentMass> = {};
  const seen = new WeakSet<object>();

  // Stack entries: [value, attributionPath]
  const stack: Array<[unknown, string]> = [];
  for (const [k, v] of Object.entries(world as unknown as Record<string, unknown>)) {
    stack.push([v, k]);
  }

  function massFor(path: string): SegmentMass {
    let m = segments[path];
    if (!m) {
      m = newMass();
      segments[path] = m;
    }
    return m;
  }

  // Depth-2 truncation: keep topKey or topKey.secondKey.
  function childPath(path: string, key: string): string {
    const depth = path.split(".").length;
    if (depth === 1) return `${path}.${key}`;
    return path; // deeper keys fold into the depth-2 bucket
  }

  let iterations = 0;
  while (stack.length > 0) {
    const popped = stack.pop();
    if (!popped) break;
    const [value, path] = popped;
    iterations++;
    if (value === null || value === undefined) continue;
    const t = typeof value;
    if (t === "string") {
      const m = massFor(path);
      m.strings++;
      m.stringChars += (value as string).length;
      continue;
    }
    if (t !== "object") continue; // numbers/booleans are unboxed or small-ion
    const obj = value as object;
    if (seen.has(obj)) continue;
    seen.add(obj);

    if (obj instanceof Map) {
      const m = massFor(path);
      m.mapEntries += obj.size;
      for (const [k, v] of obj) {
        stack.push([k, path]);
        stack.push([v, path]);
      }
      continue;
    }
    if (obj instanceof Set) {
      for (const v of obj) stack.push([v, path]);
      continue;
    }
    if (Array.isArray(obj)) {
      massFor(path).arrays++;
      for (const v of obj) stack.push([v, path]);
      continue;
    }
    // Plain-ish object (class instances included — their own enumerable
    // properties carry the mass).
    massFor(path).objects++;
    for (const [k, v] of Object.entries(obj)) {
      stack.push([v, childPath(path, k)]);
    }
  }
  segments.__meta = newMass();
  segments.__meta.objects = iterations;
  return segments;
}

interface EventsCensus {
  total: number;
  durable: number;
  nonDurable: number;
  titleChars: number;
  summaryChars: number;
  dataJsonChars: number;
}

function censusEvents(world: WorldState): EventsCensus {
  const log = world.narrative?.events?.log ?? [];
  const c: EventsCensus = {
    total: log.length,
    durable: 0,
    nonDurable: 0,
    titleChars: 0,
    summaryChars: 0,
    dataJsonChars: 0,
  };
  for (const e of log) {
    const ev = e as { category: string; importance: string; title?: string; summary?: string; data?: unknown };
    if (isDurableEvent(ev as never)) c.durable++;
    else c.nonDurable++;
    c.titleChars += ev.title?.length ?? 0;
    c.summaryChars += ev.summary?.length ?? 0;
    if (ev.data !== undefined) c.dataJsonChars += JSON.stringify(ev.data)?.length ?? 0;
  }
  return c;
}

interface PairCensus {
  totalPairs: number;
  bothActive: number;
  dead: number;
  totalMeetings: number;
}

function censusPairs(world: WorldState): PairCensus {
  // Exact pruning semantics from phase01_week_rivalries: a pair is dead when
  // either member is missing from world.rikishi or isRetired.
  const pairs = world.narrative?.rivalriesState?.pairs as
    | Record<string, { aId: string; bId: string; meetings?: number }>
    | undefined;
  const c: PairCensus = { totalPairs: 0, bothActive: 0, dead: 0, totalMeetings: 0 };
  if (!pairs) return c;
  const rikishi = world.rikishi as Map<string, { isRetired?: boolean }> | undefined;
  for (const p of Object.values(pairs)) {
    c.totalPairs++;
    c.totalMeetings += p.meetings ?? 0;
    const a = rikishi?.get(p.aId);
    const b = rikishi?.get(p.bId);
    if (!a || a.isRetired || !b || b.isRetired) c.dead++;
    else c.bothActive++;
  }
  return c;
}

function snapshot(world: WorldState, simWeek: number): void {
  bunGc?.(true);
  const hs = heapStats();
  const counts = hs.objectTypeCounts as Record<string, number>;
  const segments = walkWorld(world);

  // Compact serialization: masses as [objects, arrays, strings, chars, mapEntries]
  const seg: Record<string, number[]> = {};
  let totStrings = 0;
  let totChars = 0;
  for (const [k, m] of Object.entries(segments)) {
    if (k === "__meta") continue;
    if (m.strings + m.objects + m.arrays + m.mapEntries === 0) continue;
    seg[k] = [m.objects, m.arrays, m.strings, m.stringChars, m.mapEntries];
    totStrings += m.strings;
    totChars += m.stringChars;
  }

  const row = {
    tag: "quarterly",
    simWeek,
    // Transient-state annotation: competition.basho mass is live tournament
    // state (accepted cost — D4 closure ruled frozen prose the game's soul),
    // present only when the snapshot lands inside active_basho. Retention
    // attribution must treat that segment as transient noise, not growth.
    cyclePhase: (world as { cyclePhase?: string }).cyclePhase ?? "unknown",
    bashoDay: ((world as { competition?: { basho?: { day?: number } } }).competition?.basho?.day) ?? 0,
    rssMiB: Math.round(process.memoryUsage().rss / 1048576),
    heapSizeMiB: Math.round(hs.heapSize / 1048576),
    heapCapacityMiB: Math.round(hs.heapCapacity / 1048576),
    heapStrings: counts.string ?? -1,
    heapObjects: counts.Object ?? -1,
    heapArrays: counts.Array ?? -1,
    walkerStrings: totStrings,
    walkerStringChars: totChars,
    events: censusEvents(world),
    pairs: censusPairs(world),
    segments: seg,
  };
  appendFileSync(outPath, JSON.stringify(row) + "\n");
}

async function main(): Promise<void> {
  let world = await setupSimWorld("memprobe");
  const totalWeeks = years * 52;
  snapshot(world, 0);
  for (let w = 0; w < totalWeeks; w++) {
    world = advanceDaysFaithful(world, 7);
    const simWeek = w + 1;
    if (simWeek % 13 === 0) {
      snapshot(world, simWeek);
    }
    if (simWeek % 52 === 0) {
      console.error(
        `year ${simWeek / 52}: rss=${Math.round(process.memoryUsage().rss / 1048576)}MiB`,
      );
    }
  }
  console.error("done");
}

await main();
