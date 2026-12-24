/**
 * check-mutation-gate.ts — evaluate the mutation gate over a stryker report.
 *
 * Usage:
 *   bun scripts/audit/check-mutation-gate.ts --report <mutation-report.json> --diff <diff.json> [--no-baseline] [--checker]
 *
 * Exit codes: 0 pass, 1 fail, 2 error/malformed, 3 skip (explicit, not vacuous),
 * 4 observe-only (no incremental baseline yet).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { evaluateMutationGate, type GateDiff, type IgnoreEntry, type MutationReportFile } from "./lib/mutationGate";
import { scanSuppressions } from "./lib/mutationSuppression";
import { collectSourceFilesWithSuppressions } from "./lib/mutationGateIo";

const ROOT = join(import.meta.dirname, "..", "..");

function argValue(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

function main(): void {
  const args = process.argv.slice(2);
  const reportPath = argValue(args, "--report");
  const diffPath = argValue(args, "--diff");
  if (!reportPath || !diffPath) {
    console.error("usage: check-mutation-gate.ts --report <json> --diff <json> [--no-baseline] [--checker]");
    process.exit(2);
  }
  if (!existsSync(reportPath) || !existsSync(diffPath)) {
    console.error("report or diff file not found");
    process.exit(2);
  }

  let reportRaw: unknown;
  let diffRaw: unknown;
  try {
    reportRaw = JSON.parse(readFileSync(reportPath, "utf8"));
    diffRaw = JSON.parse(readFileSync(diffPath, "utf8"));
  } catch (error) {
    console.error(`malformed JSON input: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(2);
  }

  const reportFiles = (reportRaw as { files?: Record<string, MutationReportFile> }).files;
  if (!reportFiles) {
    console.error("mutation report lacks a top-level files map — unrecognized format");
    process.exit(2);
  }

  const diffEntries = diffRaw as Array<{ file: string; changedLines: number[] }>;
  const diff: GateDiff = { changedLinesByFile: {} };
  for (const entry of diffEntries) {
    diff.changedLinesByFile[entry.file] = entry.changedLines;
  }

  // Build the ignore registry from inline suppressions across the source tree.
  const ignores: Record<string, IgnoreEntry[]> = {};
  for (const { file, source } of collectSourceFilesWithSuppressions(ROOT)) {
    const scan = scanSuppressions(source, file);
    if (scan.entries.length > 0) {
      ignores[file] = scan.entries.flatMap((entry) =>
        entry.mutatorNames.map((mutatorName) => ({
          mutatorName,
          line: entry.line,
          reason: entry.reason,
        })),
      );
    }
    for (const error of scan.errors) {
      console.error(`suppression error: ${error}`);
    }
  }

  const result = evaluateMutationGate({
    report: reportFiles,
    diff,
    ignores,
    incrementalBaselinePresent: !args.includes("--no-baseline"),
    checkerMode: args.includes("--checker"),
  });

  console.log(`mutation gate verdict: ${result.verdict}`);
  console.log(`killed: ${result.killedCount}, survivors: ${result.survivorCount}, compileErrors: ${result.compileErrorCount}`);
  for (const failure of result.failures) console.log(`  FAIL: ${failure}`);
  for (const line of result.nonBlocking) console.log(`  NONBLOCK: ${line}`);
  if (result.skipReason) console.log(`  SKIP: ${result.skipReason}`);

  process.exit(
    result.verdict === "pass"
      ? 0
      : result.verdict === "fail"
        ? 1
        : result.verdict === "skip"
          ? 3
          : result.verdict === "observe"
            ? 4
            : 2,
  );
}

main();
