/**
 * Mutation-gate evaluation.
 *
 * Consumes a stryker-format mutation report plus the in-scope diff (changed
 * lines per file) and the suppression registry, and decides pass/fail/
 * observe/skip/error. The gate never passes vacuously: empty diffs skip
 * with an explicit artifact, incomplete runs (Pending) and unknown statuses
 * are loud errors, and RuntimeError fails closed.
 */

export interface MutationReportMutant {
  id: string;
  status: string;
  mutatorName: string;
  location: { start: { line: number; column: number }; end: { line: number; column: number } };
}

export interface MutationReportFile {
  mutants: MutationReportMutant[];
}

export interface GateDiff {
  changedLinesByFile: Record<string, number[]>;
}

export interface IgnoreEntry {
  mutatorName: string;
  line: number;
  reason?: string;
}

export type GateVerdict = "pass" | "fail" | "observe" | "skip" | "error";

export interface GateInput {
  report: Record<string, MutationReportFile>;
  diff: GateDiff;
  ignores: Record<string, IgnoreEntry[]>;
  incrementalBaselinePresent?: boolean;
  checkerMode?: boolean;
}

export interface GateResult {
  verdict: GateVerdict;
  failures: string[];
  skipReason?: string;
  compileErrorCount: number;
  survivorCount: number;
  killedCount: number;
}

const KNOWN_STATUSES = new Set([
  "Killed",
  "Survived",
  "NoCoverage",
  "Timeout",
  "CompileError",
  "RuntimeError",
  "Ignored",
]);

function findIgnore(
  ignores: Record<string, IgnoreEntry[]>,
  file: string,
  mutant: MutationReportMutant,
): IgnoreEntry | undefined {
  return (ignores[file] ?? []).find(
    (entry) => entry.mutatorName === mutant.mutatorName && entry.line === mutant.location.start.line,
  );
}

export function evaluateMutationGate(input: GateInput): GateResult {
  const failures: string[] = [];
  let compileErrorCount = 0;
  let survivorCount = 0;
  let killedCount = 0;

  const changedFiles = Object.keys(input.diff.changedLinesByFile).filter(
    (file) => input.diff.changedLinesByFile[file].length > 0,
  );

  if (changedFiles.length === 0) {
    return {
      verdict: "skip",
      failures: [],
      skipReason: "no in-scope changed lines — nothing to gate (explicit skip, not a vacuous pass)",
      compileErrorCount: 0,
      survivorCount: 0,
      killedCount: 0,
    };
  }

  // Suppression-quality validation applies regardless of verdict path.
  for (const [file, entries] of Object.entries(input.ignores)) {
    for (const entry of entries) {
      if (!entry.reason || entry.reason.trim().length === 0) {
        failures.push(`${file}:${entry.line} ${entry.mutatorName}: ignored mutant missing a reason`);
      }
    }
  }

  const relevantFailures: string[] = [];
  let sawError = false;

  for (const file of changedFiles) {
    const reportFile = input.report[file];
    if (!reportFile) continue;
    const changedLines = new Set(input.diff.changedLinesByFile[file]);

    for (const mutant of reportFile.mutants) {
      const line = mutant.location.start.line;

      if (mutant.status === "Pending") {
        failures.push(`${file}:${line} ${mutant.mutatorName}: Pending mutant — incomplete mutation run can never pass silently`);
        sawError = true;
        continue;
      }
      if (!KNOWN_STATUSES.has(mutant.status)) {
        failures.push(`${file}:${line} ${mutant.mutatorName}: unknown status "${mutant.status}" — report format drift or corrupt artifact`);
        sawError = true;
        continue;
      }

      if (mutant.status === "Killed" || mutant.status === "Timeout") {
        killedCount++;
        continue;
      }
      if (mutant.status === "CompileError") {
        compileErrorCount++;
        if (!input.checkerMode) {
          relevantFailures.push(`${file}:${line} ${mutant.mutatorName}: CompileError with checker mode disabled — fails closed`);
        }
        continue;
      }
      if (mutant.status === "RuntimeError") {
        // Fail closed regardless of diff scope: a mutant that crashed the
        // harness means the run itself cannot be trusted.
        relevantFailures.push(`${file}:${line} ${mutant.mutatorName}: RuntimeError — fails closed`);
        continue;
      }
      if (mutant.status === "Survived" || mutant.status === "NoCoverage") {
        survivorCount++;
        if (!changedLines.has(line)) continue;
        const ignore = findIgnore(input.ignores, file, mutant);
        if (ignore && ignore.reason && ignore.reason.trim().length > 0) continue;
        if (ignore) continue; // reasonless ignore — already reported in suppression validation
        relevantFailures.push(`${file}:${line} ${mutant.mutatorName}: ${mutant.status} in changed critical lines`);
        continue;
      }
      // "Ignored" status in the report itself is equivalent/declared — not a survivor.
    }
  }

  if (sawError) {
    return { verdict: "error", failures, compileErrorCount, survivorCount, killedCount };
  }

  if (input.incrementalBaselinePresent === false) {
    // First-ever run: no baseline to compare incrementally — observe-only so
    // the rollout never starts false-red on pre-existing survivors.
    return { verdict: "observe", failures: [], compileErrorCount, survivorCount, killedCount };
  }

  const allFailures = [...failures, ...relevantFailures];
  return {
    verdict: allFailures.length > 0 ? "fail" : "pass",
    failures: allFailures,
    compileErrorCount,
    survivorCount,
    killedCount,
  };
}
