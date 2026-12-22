/**
 * generateEventCorpus.ts
 * =======================================================
 * Deterministic in-vivo event corpus generation for the D4 narrative-relocation
 * test gates. Drives the INTERACTIVE production path — advanceOneDay through
 * basho days, the explicit end-basho transition at senshuraku (mirroring
 * bashoSlice END_BASHO: endBasho + publishBanzukeUpdate + resolveImpacts),
 * then through the offseason weeks into the second basho.
 *
 * Events are captured DURING generation (the live log is capped at
 * MAX_LIVE_EVENT_LOG and non-durable events roll off — reading the final log
 * would silently drop early-window events).
 *
 * The corpus is the characterization oracle for Phase 1 of the relocation:
 * frozen title/summary strings are pinned per event, grouped by
 * (type, status) combo, with per-combo counts and order-sensitive hash chains
 * so the golden stays compact while remaining sensitive to drift in any
 * instance, not just the sampled ones.
 */

import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import { endBasho, publishBanzukeUpdate } from "@/engine/core/world";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { WorldState } from "@/engine/types/world";
import type { EngineEvent } from "@/engine/types/events";
import { resolveEventText } from "@/presenters/eventText";

export const BASHO_FINAL_DAY = 15;

/** Seeds composing the corpus — two worlds for producer-path diversity. */
export const CORPUS_SEEDS = ["event-corpus-alpha", "event-corpus-beta"] as const;

/** Stop once this deep into the second basho — offseason coverage complete. */
const SECOND_BASHO_TARGET_DAY = 3;
const MAX_DAYS = 400;

/** One captured event — the pre-relocation frozen record. */
export interface CorpusEvent {
  /** Capture sequence within the whole corpus run (across seeds, in order). */
  seq: number;
  seed: string;
  id: string;
  type: string;
  status: string;
  category: string;
  importance: string;
  heyaId?: string;
  rikishiId?: string;
  /** Frozen text — present only on pre-relocation captures and hand-writer
   *  events. Central-resolution events carry no frozen text by design (D4
   *  phase 1); the committed golden pins the pre-relocation reference strings. */
  title?: string;
  summary?: string;
  /** The producer-supplied data payload exactly as stored on the event. */
  data: Record<string, unknown>;
}

/** Fully-pinned sample of one combo — first-K instances in log order. */
export interface ComboSample {
  title: string;
  summary: string;
  dataJson: string;
  heyaId?: string;
  rikishiId?: string;
  importance: string;
}

export interface ComboGolden {
  count: number;
  /** FNV-1a hash chaining every instance's `title|summary` in log order. */
  chain: string;
  samples: ComboSample[];
}

export interface CorpusGolden {
  formatVersion: 1;
  seeds: readonly string[];
  generatedAtNote: string;
  totalEvents: number;
  /** combo key = `${type}/${status}` */
  combos: Record<string, ComboGolden>;
}

/** How many instances per combo are pinned fully (title/summary/data). */
export const SAMPLES_PER_COMBO = 4;

/** status key for grouping — events without a string status group under "-". */
export function comboKeyOf(type: string, data: Record<string, unknown> | undefined): string {
  const status = typeof data?.status === "string" ? (data.status as string) : "-";
  return `${type}/${status}`;
}

/**
 * FNV-1a 32-bit — small, deterministic across platforms, collision-resistant
 * enough for drift detection over a few thousand chained items.
 */
export function fnv1a(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Chain-update helper: fold one instance's text pair into the running hash. */
export function chainFold(chain: number, title: string, summary: string): number {
  return fnv1a(`${chain.toString(16)}::${title}::${summary}`);
}

/**
 * Drive one seed through the full window, capturing every event as it appears.
 * Exported separately so the equivalence test can regenerate the identical
 * stream post-relocation and resolve each event through the render path.
 */
export function generateCorpusEvents(seed: string): CorpusEvent[] {
  let world: WorldState = generateInitialWorld(seed);
  const seen = new Set<string>();
  const out: CorpusEvent[] = [];
  let seq = 0;

  const capture = () => {
    const log = world.narrative?.events?.log ?? [];
    for (const e of log) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      out.push(captureEvent(e, seed, seq++));
    }
  };

  let bashoCount = 0;
  let days = 0;
  while (days < MAX_DAYS) {
    const prevDayIndex = world.dayIndexGlobal;
    world = advanceOneDay(world);
    capture();
    if (world.dayIndexGlobal === prevDayIndex) {
      // Stalled — past senshuraku in active_basho the tick consumes no day.
      // Mirror the interactive END_BASHO sequence exactly.
      if (world.cyclePhase === "active_basho" && (world.competition.basho?.day ?? 0) > BASHO_FINAL_DAY) {
        world = endBasho(world);
        const banzukeImpact = publishBanzukeUpdate(world);
        world = resolveImpacts(world, [banzukeImpact]);
        capture();
        bashoCount++;
        continue;
      }
      break;
    }
    days++;
    if (
      bashoCount >= 1 &&
      world.cyclePhase === "active_basho" &&
      (world.competition.basho?.day ?? 0) >= SECOND_BASHO_TARGET_DAY
    ) {
      capture();
      break;
    }
  }
  capture();
  return out;
}

function captureEvent(e: EngineEvent, seed: string, seq: number): CorpusEvent {
  const data = (e.data ?? {}) as Record<string, unknown>;
  // Post-relocation the event carries no frozen central text — the corpus pins
  // the RESOLVED player-facing text (what the render path produces), making
  // the golden a drift tripwire over sim structure + enrichment + resolution
  // combined. Bit-exactness correctness vs the pre-relocation pipeline is
  // proven separately by the matrix oracle (eventResolutionMatrix.test.ts).
  const resolved = resolveEventText(e);
  return {
    seq,
    seed,
    id: e.id,
    type: e.type,
    status: typeof data.status === "string" ? data.status : "-",
    category: e.category,
    importance: e.importance,
    heyaId: e.heyaId,
    rikishiId: e.rikishiId,
    title: resolved.title,
    summary: resolved.summary,
    data,
  };
}

/** Aggregate a captured event stream into the compact golden shape. */
export function aggregateGolden(events: CorpusEvent[], seeds: readonly string[]): CorpusGolden {
  const combos = new Map<string, { count: number; chain: number; samples: ComboSample[] }>();
  for (const e of events) {
    const key = comboKeyOf(e.type, e.data);
    let agg = combos.get(key);
    if (!agg) {
      agg = { count: 0, chain: 0x811c9dc5, samples: [] };
      combos.set(key, agg);
    }
    agg.count++;
    agg.chain = chainFold(agg.chain, e.title ?? "", e.summary ?? "");
    if (agg.samples.length < SAMPLES_PER_COMBO) {
      agg.samples.push({
        title: e.title ?? "",
        summary: e.summary ?? "",
        dataJson: stableJson(e.data),
        heyaId: e.heyaId,
        rikishiId: e.rikishiId,
        importance: e.importance,
      });
    }
  }
  const combosObj: Record<string, ComboGolden> = {};
  for (const [key, agg] of [...combos.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    combosObj[key] = {
      count: agg.count,
      chain: agg.chain.toString(16),
      samples: agg.samples,
    };
  }
  return {
    formatVersion: 1,
    seeds,
    generatedAtNote:
      "Deterministic regeneration — content is a pure function of the seeds and engine code. Regenerate with UPDATE_EVENT_CORPUS=1.",
    totalEvents: events.length,
    combos: combosObj,
  };
}

/** Deterministic JSON serialization — object keys sorted recursively. */
export function stableJson(value: unknown): string {
  return JSON.stringify(sortKeysDeep(value));
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortKeysDeep((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

/** Generate the full multi-seed corpus stream, concatenated in seed order. */
export function generateFullCorpus(seeds: readonly string[] = CORPUS_SEEDS): CorpusEvent[] {
  const all: CorpusEvent[] = [];
  let seqBase = 0;
  for (const seed of seeds) {
    const events = generateCorpusEvents(seed);
    for (const e of events) {
      e.seq = seqBase++;
      all.push(e);
    }
  }
  return all;
}
