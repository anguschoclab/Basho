/**
 * scratch-narrative-readset.ts — derive the EXACT input read-set of
 * generateBoutNarrative by deep-proxy instrumentation.
 *
 * Method: resolve real bouts across diverse scenarios, then re-run
 * generateBoutNarrative with (result, east, west, world) wrapped in
 * recursive read-logging proxies. The union of logged paths IS the
 * input-snapshot surface — no eyeballing 7,000 lines of beats required.
 *
 * Run: bun scripts/measure/scratch-narrative-readset.ts
 */
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import { resolveBout } from "@/engine/bout/boutResolver";
import { generateBoutNarrative } from "@/engine/bout/boutNarrative";
import type { BashoState } from "@/engine/types/basho";
import type { BoutContext } from "@/engine/bout/boutPhysics";
import type { Rikishi } from "@/engine/types/rikishi";

type ReadSet = Map<string, number>;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (v === null || typeof v !== "object") return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

/**
 * Recursive read-logging proxy. Maps/Sets/class instances pass through
 * unwrapped (their internal reads are opaque, recorded at the point the
 * container itself is accessed). Arrays and plain objects recurse.
 */
function wrapReadLogger<T>(obj: T, path: string, reads: ReadSet, depth = 0): T {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== "object" && typeof obj !== "function") return obj;
  if (obj instanceof Map || obj instanceof Set || obj instanceof Date) {
    reads.set(path, (reads.get(path) ?? 0) + 1);
    return obj;
  }
  if (depth > 12) return obj;

  return new Proxy(obj as object, {
    get(target, prop, receiver) {
      if (typeof prop === "symbol") return Reflect.get(target, prop, receiver);
      const childPath = path ? `${path}.${prop}` : prop;
      reads.set(childPath, (reads.get(childPath) ?? 0) + 1);
      const value = Reflect.get(target, prop, receiver);
      if (Array.isArray(value) || isPlainObject(value)) {
        return wrapReadLogger(value, childPath, reads, depth + 1);
      }
      if (value instanceof Map || value instanceof Set) {
        reads.set(`${childPath}[[container]]`, (reads.get(`${childPath}[[container]]`) ?? 0) + 1);
      }
      return value;
    },
  }) as T;
}

function makeBoutContext(east: Rikishi, west: Rikishi, day: number, id: string): BoutContext {
  return {
    id,
    rikishiEastId: east.id,
    rikishiWestId: west.id,
    day,
      } as BoutContext;
}

function scenario(
  world: ReturnType<typeof generateInitialWorld>,
  basho: BashoState,
  east: Rikishi,
  west: Rikishi,
  day: number,
  label: string,
  aggregate: ReadSet
): void {
  const boutId = `probe-${label}`;
  const bout = makeBoutContext(east, west, day, boutId);
  const { result } = resolveBout(bout, east, west, basho, undefined, world);

  const reads: ReadSet = new Map();
  const pResult = wrapReadLogger(result, "result", reads);
  const pEast = wrapReadLogger(east, "east", reads);
  const pWest = wrapReadLogger(west, "west", reads);
  const pWorld = wrapReadLogger(world, "world", reads);

  // Fresh result copy so mutation of pbpLines doesn't collide
  pResult.pbpLines = undefined;
  generateBoutNarrative(
    pResult,
    pEast,
    pWest,
    basho.bashoName,
    day,
    `${boutId}-pbp`,
    pWorld
  );

  for (const [k, v] of reads) aggregate.set(k, (aggregate.get(k) ?? 0) + v);
}

function main(): void {
  let world = generateInitialWorld("readset-probe");
  // Advance into the first active basho
  for (let i = 0; i < 60 && world.cyclePhase !== "active_basho"; i++) {
    world = advanceOneDay(world);
  }
  if (world.cyclePhase !== "active_basho") {
    console.error(`never reached active_basho — phase: ${world.cyclePhase}`);
    process.exit(1);
  }
  const basho = world.competition.basho as BashoState;
  if (!basho) {
    console.error("no basho state");
    process.exit(1);
  }
  const roster = [...world.rikishi.values()].filter((r) => !r.isRetired);
  const aggregate: ReadSet = new Map();

  // Diverse pairings — different divisions/days/seeds union the read branches
  const pairs: Array<[number, number, number, string]> = [
    [0, 1, 1, "day1"],
    [2, 3, 7, "day7"],
    [4, 5, 15, "senshuraku"],
    [10, 20, 8, "mid"],
    [30, 31, 3, "early"],
    [40, 41, 13, "late"],
    [50, 51, 9, "ninth"],
    [60, 61, 14, "fourteen"],
  ];
  for (const [ei, wi, day, label] of pairs) {
    const east = roster[ei % roster.length];
    const west = roster[wi % roster.length];
    if (!east || !west || east.id === west.id) continue;
    scenario(world, basho, east, west, day, label, aggregate);
  }

  const sorted = [...aggregate.keys()].sort();
  console.log(`total distinct paths read: ${sorted.length}`);
  const byRoot = new Map<string, string[]>();
  for (const p of sorted) {
    const root = p.split(".")[0];
    if (!byRoot.has(root)) byRoot.set(root, []);
    byRoot.get(root)?.push(p);
  }
  for (const [root, paths] of [...byRoot.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    console.log(`\n== ${root} (${paths.length} paths) ==`);
    for (const p of paths) console.log(`  ${p}`);
  }
}

main();
