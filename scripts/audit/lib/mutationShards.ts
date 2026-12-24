/**
 * Mutation-testing shard membership and mutation-range emission.
 *
 * Shards partition the production logic worth mutation-testing. Membership
 * is deterministic — output is always sorted, independent of input ordering.
 * Tests, declarations, generated files, JSON, and narrative/template assets
 * are excluded: mutating them measures nothing about test quality.
 */

export const KNOWN_SHARDS = ["worker", "tick", "bout", "economy", "presenter"] as const;
export type ShardName = (typeof KNOWN_SHARDS)[number];

const SHARD_PREFIXES: Record<ShardName, readonly string[]> = {
  worker: ["src/engine/worker/"],
  tick: ["src/engine/tick/"],
  bout: ["src/engine/bout/"],
  economy: ["src/engine/economy/"],
  presenter: ["src/presenters/"],
};

function normalize(file: string): string {
  return file.replaceAll("\\", "/");
}

function isExcluded(file: string): boolean {
  const f = normalize(file);
  if (f.endsWith(".json")) return true;
  if (f.endsWith(".d.ts")) return true;
  if (/\.(test|spec)\.(ts|tsx|js|jsx)$/.test(f)) return true;
  if (f.includes("/__tests__/")) return true;
  if (f.includes("/generated/") || f.includes("src/generated/")) return true;
  // Narrative/template assets are data-shaped code — mutation results there
  // measure template wording, not logic correctness.
  if (f.includes("src/engine/bard/domains/")) return true;
  return false;
}

function inShard(shard: ShardName, file: string): boolean {
  const f = normalize(file);
  return SHARD_PREFIXES[shard].some((prefix) => f.startsWith(prefix));
}

/** Sorted, deterministic shard membership for the given candidate files. */
export function shardMembership(shard: ShardName, files: readonly string[]): string[] {
  if (!(KNOWN_SHARDS as readonly string[]).includes(shard)) {
    throw new Error(`unknown shard "${shard}" — known shards: ${KNOWN_SHARDS.join(", ")}`);
  }
  return files
    .filter((file) => inShard(shard, file) && !isExcluded(file))
    .map(normalize)
    .sort();
}

export interface DiffLineEntry {
  file: string;
  changedLines: number[];
}

/**
 * Emit mutation-range strings ("N" or "start-end") per file, collapsing
 * contiguous changed lines. When `shard`/`candidateFiles` are given, files
 * outside the shard membership are rejected silently (out of scope).
 */
export function mutationRangesForDiff(
  entries: readonly DiffLineEntry[],
  opts?: { shard?: ShardName; candidateFiles?: readonly string[] },
): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const entry of entries) {
    const file = normalize(entry.file);
    if (opts?.shard !== undefined) {
      const members = shardMembership(opts.shard, opts.candidateFiles ?? [entry.file]);
      if (!members.includes(file)) continue;
    }
    const sorted = [...entry.changedLines].sort((a, b) => a - b);
    const ranges: string[] = [];
    let start: number | null = null;
    let prev: number | null = null;
    for (const line of sorted) {
      if (start === null) {
        start = line;
        prev = line;
      } else if (line === (prev as number) + 1) {
        prev = line;
      } else {
        ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
        start = line;
        prev = line;
      }
    }
    if (start !== null) {
      ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
    }
    if (ranges.length > 0) result[file] = ranges;
  }
  return result;
}

/**
 * Flatten per-file mutation ranges into stryker mutate-array entries.
 *
 * Stryker's range syntax is `file.ts:start-end` with exactly ONE range per
 * entry — the range regex requires a dash, so single-line ranges expand to
 * "N-N", and a file with disjoint ranges contributes multiple entries.
 * Input is the internal canonical form from mutationRangesForDiff ("N" or
 * "start-end" per file); output is sorted deterministically by file then
 * start line.
 */
export function strykerMutateEntries(ranges: Record<string, readonly string[]>): string[] {
  const entries: Array<{ file: string; start: number; entry: string }> = [];
  for (const [file, fileRanges] of Object.entries(ranges)) {
    for (const range of fileRanges) {
      const match = /^(\d+)(?:-(\d+))?$/.exec(range);
      if (!match) {
        throw new Error(`malformed mutation range "${range}" for ${file} — expected "N" or "start-end"`);
      }
      const start = Number(match[1]);
      const end = match[2] === undefined ? start : Number(match[2]);
      entries.push({ file, start, entry: `${file}:${start}-${end}` });
    }
  }
  entries.sort((a, b) => a.file.localeCompare(b.file) || a.start - b.start);
  return entries.map((e) => e.entry);
}
