/**
 * Verify or regenerate the exact test-owned-code quality baseline.
 *
 *   bun scripts/audit/report-test-quality.ts           # verify
 *   bun scripts/audit/report-test-quality.ts --update  # intentional rebaseline
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import {
  compareQualityFileCounts,
  scanTestQualityFiles,
  type QualityCounts,
  type TestQualityScan,
} from "./lib/testQualityScanner";

const ROOT = join(import.meta.dirname, "..", "..");
const OUT = join(ROOT, "docs/audit/test-quality-baseline.json");

interface StoredBaseline extends TestQualityScan {
  generatedAt: string;
  files: Record<string, QualityCounts>;
}

function loadBaseline(): StoredBaseline | null {
  if (!existsSync(OUT)) return null;
  return JSON.parse(readFileSync(OUT, "utf8")) as StoredBaseline;
}

function printDiff(diff: ReturnType<typeof compareQualityFileCounts>): void {
  const lines = [
    ...diff.increases.map((d) => `INCREASE ${d.file} ${d.key}: ${d.before} -> ${d.after}`),
    ...diff.decreases.map(
      (d) => `DECREASE ${d.file} ${d.key}: ${d.before} -> ${d.after} (review, then rebaseline)`,
    ),
    ...diff.newFiles.map((file) => `NEW ${file}`),
    ...diff.missingFiles.map((file) => `STALE ${file}`),
  ];
  console.error(lines.slice(0, 120).join("\n"));
  if (lines.length > 120) console.error(`… ${lines.length - 120} more differences`);
}

const update = process.argv.includes("--update");
const current = await scanTestQualityFiles(ROOT);

if (update) {
  const stored: StoredBaseline = { ...current, generatedAt: new Date().toISOString() };
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(stored, null, 2)}\n`);
  console.log(
    `Wrote ${relative(ROOT, OUT)} — ${current.scope.fileCount} files, ` +
      `${current.totals.assertionAny} as-any, ${current.totals.positiveBareToHaveBeenCalled} positive bare calls`,
  );
  process.exit(0);
}

const baseline = loadBaseline();
if (!baseline) {
  console.error(
    `${relative(ROOT, OUT)} is missing. Generate it intentionally with \`bun run test:quality:update\`.`,
  );
  process.exit(1);
}

const diff = compareQualityFileCounts(baseline.files, current.files);
const mismatch =
  diff.increases.length + diff.decreases.length + diff.newFiles.length + diff.missingFiles.length;
if (mismatch > 0) {
  console.error(`test-quality baseline mismatch (${mismatch} differences):`);
  printDiff(diff);
  process.exit(1);
}

console.log(
  `test-quality baseline OK — ${current.scope.fileCount} files, ` +
    `${current.totals.assertionAny} as-any, ${current.totals.positiveBareToHaveBeenCalled} positive bare calls`,
);
