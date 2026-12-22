/**
 * probe-write-volume.ts
 * =====================
 * Write-volume / patch-entry attribution harness — D6 step 3 of the deferred
 * backlog. No surviving script covered this; it answers two questions:
 *
 *   1. Which subsystems emit how many patch entries per weekly tick?
 *      Attribution is by `impact.metadata.source` (dotted labels aggregated
 *      to their subsystem prefix, with the top full labels broken out).
 *   2. What share of leaf writes are no-ops — leaf values that deep-equal
 *      the pre-resolution state and therefore contribute nothing but
 *      copy-on-resolve cost?
 *
 * Copy-on-resolve amplification context: every entity patch costs a shallow
 * entity clone plus Map reallocation in the resolver, and every impact costs
 * a world spread — regardless of whether the patch changes anything. A patch
 * whose leaves are ALL no-op could have been omitted entirely at zero
 * behavioral cost. The no-op share is therefore the direct measure of
 * removable resolver load.
 *
 * Methodology: installs the measurement-only observer hook in ImpactResolver
 * (zero-cost when unset), prepares the same long-interim steady-state
 * fixture as measure-culture-overhead.ts for comparability, then advances
 * one week (7 daily ticks) while the observer counts.
 *
 * Run: bun scripts/measure/probe-write-volume.ts [--weeks=1] [--seed=write-volume-v1] [--json]
 */

import { setupSimWorld } from "../lib/simSetup";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import { setImpactObserver } from "@/engine/core/ImpactResolver";
import {
  ENTITY_UPDATE_CONFIGS,
  resolveContainerPath,
} from "@/engine/core/impactFieldApplication";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { WorldState } from "@/engine/types/world";

// ── leaf flattening / deep equality ──────────────────────────────────────────

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Deep structural equality for measurement purposes. Handles primitives
 * (NaN-safe via Object.is), arrays element-wise, plain objects recursively,
 * Maps entry-wise. Class instances fall back to reference equality — anything
 * non-trivially structured in this engine is plain data. Conservative
 * direction: returning false overcounts real writes, never inflates the
 * no-op share.
 */
function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!deepEqual(a[i], b[i])) return false;
    return true;
  }
  if (a instanceof Map && b instanceof Map) {
    if (a.size !== b.size) return false;
    for (const [key, value] of a) {
      if (!b.has(key) || !deepEqual(value, b.get(key))) return false;
    }
    return true;
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const aKeys = Object.keys(a);
    const bKeys = Object.keys(b);
    if (aKeys.length !== bKeys.length) return false;
    for (const key of aKeys) {
      if (!(key in b) || !deepEqual(a[key], b[key])) return false;
    }
    return true;
  }
  return false;
}

/**
 * Flatten a patch object to leaf paths. Plain objects recurse; arrays, Maps,
 * class instances and primitives are leaves — matching resolver semantics,
 * where arrays and class instances wholesale-replace rather than merge.
 */
function flattenLeaves(
  patch: unknown,
  prefix: string[] = []
): Array<{ path: string[]; value: unknown }> {
  if (isPlainObject(patch)) {
    const keys = Object.keys(patch);
    if (keys.length === 0) return [{ path: prefix, value: patch }];
    return keys.flatMap((key) =>
      flattenLeaves((patch as Record<string, unknown>)[key], [...prefix, key])
    );
  }
  return [{ path: prefix, value: patch }];
}

function readPath(root: unknown, path: string[]): unknown {
  let current = root;
  for (const key of path) {
    if (current === null || current === undefined) return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

// ── per-source accumulation ──────────────────────────────────────────────────

interface SourceStats {
  impacts: number;
  entityPatches: number;
  fullyRedundantEntityPatches: number;
  leafWrites: number;
  noOpLeaves: number;
  absentBaseLeaves: number;
  worldFieldKeys: number;
  noOpWorldFieldKeys: number;
  segmentKeys: number;
  noOpSegmentKeys: number;
  culturePatches: number;
  cultureLeaves: number;
  noOpCultureLeaves: number;
  events: number;
  arrayAppends: number;
  collectionOps: number;
  personIdentityUpserts: number;
}

function emptyStats(): SourceStats {
  return {
    impacts: 0,
    entityPatches: 0,
    fullyRedundantEntityPatches: 0,
    leafWrites: 0,
    noOpLeaves: 0,
    absentBaseLeaves: 0,
    worldFieldKeys: 0,
    noOpWorldFieldKeys: 0,
    segmentKeys: 0,
    noOpSegmentKeys: 0,
    culturePatches: 0,
    cultureLeaves: 0,
    noOpCultureLeaves: 0,
    events: 0,
    arrayAppends: 0,
    collectionOps: 0,
    personIdentityUpserts: 0,
  };
}

/**
 * Look up the base entity for a patch target using the production
 * ENTITY_UPDATE_CONFIGS dotted-path resolution — the harness measures
 * exactly what the resolver applies against, including segment-nested
 * containers (economy.sponsorPool.sponsors) and record-vs-Map differences.
 */
function lookupBaseEntity(
  preState: WorldState,
  config: (typeof ENTITY_UPDATE_CONFIGS)[number],
  id: string
): unknown {
  const container = resolveContainerPath(preState, config.worldField) as
    | Record<string, unknown>
    | undefined;
  if (!container) return undefined;
  const collection = config.nestedField ? container[config.nestedField] : container;
  if (!collection) return undefined;
  if (config.isRecord) return (collection as Record<string, unknown>)[id];
  return (collection as Map<string, unknown>).get?.(id);
}

/** Segment channels → the WorldState segment object they patch key-wise. */
const SEGMENT_CHANNELS: Array<{ channel: keyof StateImpact; segment: string }> = [
  { channel: "runtimeUpdates", segment: "runtime" },
  { channel: "recruitmentUpdates", segment: "recruitment" },
  { channel: "economyUpdates", segment: "economy" },
  { channel: "historyUpdates", segment: "history" },
  { channel: "trainingUpdates", segment: "training" },
  { channel: "competitionUpdates", segment: "competition" },
  { channel: "decisionsUpdates", segment: "decisions" },
  { channel: "narrativeUpdates", segment: "narrative" },
];

function subsystemPrefix(source: string): string {
  const dot = source.indexOf(".");
  return dot === -1 ? source : source.slice(0, dot);
}

function attributeImpact(
  preState: WorldState,
  impact: StateImpact,
  bySubsystem: Map<string, SourceStats>,
  byFullSource: Map<string, SourceStats>
): void {
  const source = impact.metadata?.source ?? "<no-source>";
  const prefix = subsystemPrefix(source);
  if (!bySubsystem.has(prefix)) bySubsystem.set(prefix, emptyStats());
  if (!byFullSource.has(source)) byFullSource.set(source, emptyStats());
  const subsystem = bySubsystem.get(prefix);
  const full = byFullSource.get(source);
  if (!subsystem || !full) throw new Error("stats bucket missing after initialization");

  for (const stats of [subsystem, full]) {
    stats.impacts += 1;
    stats.events += impact.events?.length ?? 0;
    stats.arrayAppends += impact.arrayAppends?.length ?? 0;
    stats.personIdentityUpserts += impact.personIdentityUpserts?.size ?? 0;
    if (impact.collections) {
      stats.collectionOps += Object.values(impact.collections).reduce(
        (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
        0
      );
    }
  }

  // ── entity update channels: leaf-level no-op analysis, using the
  //    production channel configs so container resolution matches the
  //    resolver exactly ──
  for (const config of ENTITY_UPDATE_CONFIGS) {
    const updates = impact.entities?.[
      config.impactField as keyof NonNullable<StateImpact["entities"]>
    ] as Map<string, Record<string, unknown>> | undefined;
    if (!updates?.size) continue;
    for (const [id, patch] of updates) {
      const leaves = flattenLeaves(patch);
      let noOp = 0;
      let absent = 0;
      const base = lookupBaseEntity(preState, config, id);
      for (const leaf of leaves) {
        const baseValue = base === undefined ? undefined : readPath(base, leaf.path);
        if (base === undefined) {
          absent += 1;
        } else if (deepEqual(leaf.value, baseValue)) {
          noOp += 1;
        }
      }
      for (const stats of [subsystem, full]) {
        stats.entityPatches += 1;
        stats.leafWrites += leaves.length;
        stats.noOpLeaves += noOp;
        stats.absentBaseLeaves += absent;
        if (base !== undefined && leaves.length > 0 && noOp === leaves.length) {
          stats.fullyRedundantEntityPatches += 1;
        }
      }
    }
  }

  // ── historical rikishi updates: full replacements, counted at entry
  //    granularity (they are wholesale writes, not leaf merges) ──
  const histUpdates = impact.entities?.historicalRikishiUpdates;
  if (histUpdates?.size) {
    for (const [id, value] of histUpdates) {
      const base = (preState.historicalRikishi as Map<string, unknown> | undefined)?.get(id);
      const isNoOp = base !== undefined && deepEqual(value, base);
      for (const stats of [subsystem, full]) {
        stats.entityPatches += 1;
        stats.leafWrites += 1;
        if (isNoOp) {
          stats.noOpLeaves += 1;
          stats.fullyRedundantEntityPatches += 1;
        }
      }
    }
  }

  // ── worldFields: key-level comparison against top-level world state ──
  if (impact.worldFields) {
    for (const [key, value] of Object.entries(impact.worldFields)) {
      if (value === undefined) continue;
      const baseValue = (preState as unknown as Record<string, unknown>)[key];
      const isNoOp = deepEqual(value, baseValue);
      for (const stats of [subsystem, full]) {
        stats.worldFieldKeys += 1;
        if (isNoOp) stats.noOpWorldFieldKeys += 1;
      }
    }
  }

  // ── segment channels: key-level against the segment object ──
  for (const { channel, segment } of SEGMENT_CHANNELS) {
    const updates = impact[channel] as Record<string, unknown> | undefined;
    if (!updates) continue;
    const baseSegment = (preState as unknown as Record<string, unknown>)[segment] as
      | Record<string, unknown>
      | undefined;
    for (const [key, value] of Object.entries(updates)) {
      if (value === undefined) continue;
      // Nested objects within a segment key merge shallowly at key level, so
      // the key is the write granularity here — matching resolver semantics.
      const baseValue = baseSegment?.[key];
      const isNoOp = deepEqual(value, baseValue);
      for (const stats of [subsystem, full]) {
        stats.segmentKeys += 1;
        if (isNoOp) stats.noOpSegmentKeys += 1;
      }
    }
  }

  // ── culture patches: leaf-level against per-heya culture state ──
  if (impact.culturePatches?.size) {
    const baseHeyas = (preState.narrative as { culture?: { heyas?: Record<string, unknown> } })
      ?.culture?.heyas;
    for (const [heyaId, patch] of impact.culturePatches) {
      const leaves = flattenLeaves(patch);
      const base = baseHeyas?.[heyaId];
      let noOp = 0;
      for (const leaf of leaves) {
        if (base !== undefined && deepEqual(leaf.value, readPath(base, leaf.path))) noOp += 1;
      }
      for (const stats of [subsystem, full]) {
        stats.culturePatches += 1;
        stats.cultureLeaves += leaves.length;
        stats.noOpCultureLeaves += noOp;
      }
    }
  }
}

// ── measurement driver ───────────────────────────────────────────────────────

function numericArg(name: string, fallback: number): number {
  const prefix = `--${name}=`;
  const arg = process.argv.find((value) => value.startsWith(prefix));
  if (!arg) return fallback;
  const parsed = Number(arg.slice(prefix.length));
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`Invalid ${name}: ${arg}`);
  return Math.floor(parsed);
}

function stringArg(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  return process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length) ?? fallback;
}

function pct(part: number, whole: number): string {
  if (whole === 0) return "-";
  return `${((part / whole) * 100).toFixed(1)}%`;
}

async function main(): Promise<void> {
  const weeks = numericArg("weeks", 1);
  const seed = stringArg("seed", "write-volume-v1");
  const asJson = process.argv.includes("--json");

  let world = await setupSimWorld(seed, { player: "first" });
  // Same long-interim steady-state fixture as measure-culture-overhead.ts:
  // hold a long interim, then warm 14 untimed days so sparring/mentor
  // assignments exist and the measured week is genuinely steady-state.
  world = {
    ...world,
    cyclePhase: "interim",
    runtime: {
      ...world.runtime,
      interimDaysRemaining: 60 + weeks * 7,
      postBashoDays: undefined,
    },
  };
  for (let i = 0; i < 14; i += 1) world = advanceOneDay(world);

  const bySubsystem = new Map<string, SourceStats>();
  const byFullSource = new Map<string, SourceStats>();
  let impactCount = 0;
  setImpactObserver((preState, impact) => {
    impactCount += 1;
    attributeImpact(preState, impact, bySubsystem, byFullSource);
  });
  try {
    for (let day = 0; day < weeks * 7; day += 1) world = advanceOneDay(world);
  } finally {
    setImpactObserver(null);
  }

  // ── aggregate totals across subsystems ──
  const totals = emptyStats();
  for (const stats of bySubsystem.values()) {
    for (const key of Object.keys(totals) as Array<keyof SourceStats>) {
      totals[key] += stats[key];
    }
  }

  const report = {
    seed,
    weeks,
    daysMeasured: weeks * 7,
    impactsResolved: impactCount,
    totals: {
      ...totals,
      entityLeafNoOpShare: totals.leafWrites === 0 ? 0 : totals.noOpLeaves / totals.leafWrites,
      fullyRedundantShare:
        totals.entityPatches === 0 ? 0 : totals.fullyRedundantEntityPatches / totals.entityPatches,
    },
    subsystems: [...bySubsystem.entries()]
      .map(([name, stats]) => ({ name, ...stats }))
      .sort((a, b) => b.leafWrites - a.leafWrites),
    topFullSources: [...byFullSource.entries()]
      .map(([name, stats]) => ({ name, ...stats }))
      .sort((a, b) => b.leafWrites - a.leafWrites)
      .slice(0, 15),
  };

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log(`=== write-volume attribution: ${weeks} week(s), seed ${seed} ===`);
  console.log(
    `impacts resolved: ${impactCount} | entity patches: ${totals.entityPatches} | ` +
      `leaf writes: ${totals.leafWrites} | no-op leaves: ${totals.noOpLeaves} ` +
      `(${pct(totals.noOpLeaves, totals.leafWrites)})`
  );
  console.log(
    `fully-redundant entity patches: ${totals.fullyRedundantEntityPatches}/${totals.entityPatches} ` +
      `(${pct(totals.fullyRedundantEntityPatches, totals.entityPatches)}) — ` +
      `patches whose every leaf already matches state`
  );
  console.log(
    `worldField keys: ${totals.worldFieldKeys} (no-op ${pct(totals.noOpWorldFieldKeys, totals.worldFieldKeys)}) | ` +
      `segment keys: ${totals.segmentKeys} (no-op ${pct(totals.noOpSegmentKeys, totals.segmentKeys)}) | ` +
      `culture leaves: ${totals.cultureLeaves} (no-op ${pct(totals.noOpCultureLeaves, totals.cultureLeaves)})`
  );
  console.log(
    `events: ${totals.events} | arrayAppends: ${totals.arrayAppends} | collection ops: ${totals.collectionOps}\n`
  );

  console.log("--- per subsystem (sorted by leaf writes) ---");
  console.log(
    "subsystem".padEnd(28) +
      "impacts".padStart(8) +
      "patches".padStart(9) +
      "leaves".padStart(9) +
      "noop%".padStart(8) +
      "redundant".padStart(11)
  );
  for (const row of report.subsystems) {
    if (row.leafWrites === 0 && row.impacts < 5) continue;
    console.log(
      row.name.padEnd(28) +
        String(row.impacts).padStart(8) +
        String(row.entityPatches).padStart(9) +
        String(row.leafWrites).padStart(9) +
        pct(row.noOpLeaves, row.leafWrites).padStart(8) +
        `${row.fullyRedundantEntityPatches}/${row.entityPatches}`.padStart(11)
    );
  }

  console.log("\n--- top full source labels ---");
  for (const row of report.topFullSources.slice(0, 10)) {
    console.log(
      `  ${row.name}: ${row.leafWrites} leaves (${pct(row.noOpLeaves, row.leafWrites)} no-op), ` +
        `${row.fullyRedundantEntityPatches}/${row.entityPatches} redundant patches`
    );
  }
}

main().catch((err) => {
  console.error("probe-write-volume failed:", err);
  process.exit(1);
});
