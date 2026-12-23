/**
 * Regenerate docs/audit/test-quality-baseline.json pinned to HEAD content.
 *
 * The ratchet's `--update` path scans the dirty worktree, baking foreign
 * in-flight edits into the baseline (which then fails CI scanning committed
 * truth). This script instead scans `git show HEAD:<path>` content for every
 * test-owned file, with explicit exceptions for owned worktree files whose
 * improvements are committed in the same wave as the rebaseline.
 *
 *   bun scripts/audit/rebaseline-quality-headpinned.ts [--worktree-file <rel>...]
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  scanTestQualityFiles,
  scanTestQualitySource,
  type QualityCounts,
} from "./lib/testQualityScanner";

const ROOT = join(import.meta.dirname, "..", "..");
const OUT = join(ROOT, "docs/audit/test-quality-baseline.json");

const args = process.argv.slice(2);
const worktreeExceptions = new Set<string>();
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--worktree-file" && args[i + 1]) {
    worktreeExceptions.add(args[i + 1]);
    i++;
  }
}

// Enumerate the file set exactly as the production scanner does, then scan
// HEAD content per file.
const worktreeScan = await scanTestQualityFiles(ROOT);
const files: Record<string, QualityCounts> = {};
const totals: Record<string, number> = {};
let headPinned = 0;
let worktreePinned = 0;
const missingInHead: string[] = [];

function addCounts(target: Record<string, number>, counts: QualityCounts): void {
  for (const [key, value] of Object.entries(counts)) {
    if (typeof value === "number") target[key] = (target[key] ?? 0) + value;
  }
}

for (const rel of Object.keys(worktreeScan.files).sort()) {
  if (worktreeExceptions.has(rel)) {
    files[rel] = worktreeScan.files[rel];
    worktreePinned++;
  } else {
    let headContent: string;
    try {
      headContent = execFileSync("git", ["show", `HEAD:${rel}`], {
        cwd: ROOT,
        encoding: "utf8",
        maxBuffer: 32 * 1024 * 1024,
      });
    } catch {
      missingInHead.push(rel);
      continue;
    }
    files[rel] = await scanTestQualitySource(headContent, rel);
    headPinned++;
  }
  addCounts(totals, files[rel]);
}

if (missingInHead.length > 0) {
  console.error(
    `Files absent from HEAD (untracked — excluded from baseline, will report NEW):\n  ${missingInHead.join("\n  ")}`,
  );
}

const stored = {
  schemaVersion: 1 as const,
  scope: { root: "tests" as const, fileCount: Object.keys(files).length },
  totals,
  files,
  generatedAt: new Date().toISOString(),
};
writeFileSync(OUT, `${JSON.stringify(stored, null, 2)}\n`);
console.log(
  `Wrote HEAD-pinned baseline: ${headPinned} HEAD files + ${worktreePinned} worktree exceptions` +
    `${missingInHead.length ? `, ${missingInHead.length} untracked excluded` : ""}`,
);
