/**
 * sourceWalk.ts
 * =============
 * Shared source-tree walker for the scripts/audit/* tools. Replaces the
 * seven hand-rolled readdirSync/statSync recursions that had drifted into
 * slightly different shapes.
 *
 * Uses `Bun.Glob` when running under Bun; falls back to a readdir DFS under
 * tsx/node (the orphan-audit vitest harness shells out via `npx tsx`).
 *
 * ORDERING CONTRACT: results are sorted segment-wise, which reproduces the
 * exact DFS-with-sorted-directory-entries order the old walkers produced.
 * audit-orphans.ts assigns ORPH-#### ids in scan order — do not change the
 * sort without regenerating baseline-orphans.json and every ORPH citation
 * in unreferenced-exports.test.ts.
 */
import { existsSync, readdirSync, statSync } from "fs";
import { join } from "path";

export interface WalkSourcesOptions {
  /** Extensions including the dot. Default: [".ts", ".tsx"] */
  extensions?: readonly string[];
  /** Directory basenames to prune. Default: ["node_modules"]. Pass [] to walk everything. */
  skipDirs?: readonly string[];
  /** Yield ONLY *.test.ts / *.test.tsx files. */
  onlyTestFiles?: boolean;
  /** Skip *.test.ts / *.test.tsx files. */
  excludeTestFiles?: boolean;
  /** Skip *.d.ts declaration files. */
  excludeDeclarations?: boolean;
}

interface BunGlobScanOptions {
  cwd: string;
  absolute: boolean;
  onlyFiles: boolean;
  dot: boolean;
}

interface BunLike {
  Glob?: new (pattern: string) => {
    scanSync(options: BunGlobScanOptions): Iterable<string>;
  };
}

const DEFAULT_EXTENSIONS = [".ts", ".tsx"] as const;
const DEFAULT_SKIP = ["node_modules"] as const;
const TEST_FILE_RE = /\.test\.tsx?$/;

/** Segment-wise comparison reproducing sorted-DFS order: directory "a"
 * sorts before file "a.ts" (its segment is a prefix), so a/'s subtree
 * precedes a.ts — identical to readdirSync().sort() recursion. */
function segCmp(a: string, b: string): number {
  const as = a.split("/");
  const bs = b.split("/");
  const n = Math.min(as.length, bs.length);
  for (let i = 0; i < n; i++) {
    if (as[i] !== bs[i]) return as[i] < bs[i] ? -1 : 1;
  }
  return as.length - bs.length;
}

function globPattern(extensions: readonly string[]): string {
  const stems = extensions.map((e) => e.replace(/^\./, ""));
  return stems.length === 1 ? `**/*.${stems[0]}` : `**/*.{${stems.join(",")}}`;
}

function collect(dir: string, pattern: string): string[] {
  const bun = (globalThis as { Bun?: BunLike }).Bun;
  if (bun?.Glob) {
    const glob = new bun.Glob(pattern);
    return [
      ...glob.scanSync({ cwd: dir, absolute: true, onlyFiles: true, dot: false }),
    ];
  }
  // Node/tsx fallback — same result set, sorted later by the caller.
  const out: string[] = [];
  const stack = [dir];
  let current = stack.pop();
  while (current) {
    for (const entry of readdirSync(current)) {
      const full = join(current, entry);
      if (statSync(full).isDirectory()) {
        if (!entry.startsWith(".")) stack.push(full);
      } else {
        out.push(full.replace(/\\/g, "/"));
      }
    }
    current = stack.pop();
  }
  return out;
}

export function* walkSources(
  dir: string,
  opts: WalkSourcesOptions = {}
): Generator<string> {
  if (!existsSync(dir)) return;
  const extensions = opts.extensions ?? DEFAULT_EXTENSIONS;
  const skip = new Set(opts.skipDirs ?? DEFAULT_SKIP);
  const normalized = dir.replace(/\\/g, "/");

  const files = collect(normalized, globPattern(extensions));
  files.sort(segCmp);

  for (const path of files) {
    const rel = path.slice(normalized.length).replace(/\\/g, "/");
    const segs = rel.split("/").filter(Boolean);
    let skipPath = false;
    for (const s of segs) {
      if (skip.has(s) || s.startsWith(".")) {
        skipPath = true;
        break;
      }
    }
    if (skipPath) continue;

    const name = segs[segs.length - 1];
    // Extension check lives here (not just the glob pattern) because the
    // node/tsx fallback collects every file — the two backends must agree.
    if (!extensions.some((e) => name.endsWith(e))) continue;
    const isTest = TEST_FILE_RE.test(name);
    if (opts.onlyTestFiles && !isTest) continue;
    if (opts.excludeTestFiles && isTest) continue;
    if (opts.excludeDeclarations && name.endsWith(".d.ts")) continue;
    yield path;
  }
}
