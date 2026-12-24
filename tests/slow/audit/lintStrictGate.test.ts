import { describe, it, expect, beforeAll } from "vitest";
import { execSync } from "child_process";
import { readFileSync } from "node:fs";
import { join } from "path";
import { findFiles, REPO_ROOT } from "@tests/helpers/fsScan";

const PROJECT_ROOT = join(import.meta.dirname, "../../../");

interface OxlintDiagnostic {
  severity: "error" | "warning" | (string & {});
}

interface OxlintOutput {
  diagnostics: OxlintDiagnostic[];
}

describe("L4.5: lint CI gate — zero errors", () => {
  // Zero-TS6 migration: the gate now runs oxlint (type-aware) instead of
  // eslint. One `oxlint --type-aware . --format json` pass answers the
  // zero-error assertion; the zero-suppressions invariant is a direct source
  // scan (the tree carries no suppression comments at all, so scanning is
  // stronger and simpler than parsing reporter output).
  let exitCode = 0;
  let stderr = "";
  let output: OxlintOutput = { diagnostics: [] };

  beforeAll(() => {
    let stdout = "";
    try {
      stdout = execSync("bunx oxlint --type-aware . --format json", {
        cwd: PROJECT_ROOT,
        encoding: "utf-8",
        stdio: ["pipe", "pipe", "pipe"],
        timeout: 240_000,
      });
    } catch (err: unknown) {
      exitCode = (err as { status?: number }).status ?? 1;
      stderr = (err as { stderr?: string }).stderr ?? "";
      stdout = (err as { stdout?: string }).stdout ?? "";
    }
    if (stdout.trim()) {
      try {
        output = JSON.parse(stdout) as OxlintOutput;
      } catch {
        output = { diagnostics: [] };
      }
    }
  }, 300_000);

  it("oxlint passes with zero errors (warnings allowed)", () => {
    const errorCount = output.diagnostics.filter((d) => d.severity === "error").length;
    expect(exitCode, `oxlint exited with ${exitCode}:\n${stderr}`).toBe(0);
    expect(errorCount).toBe(0);
  });

  it("no lint suppression comments remain in the codebase", () => {
    const offenders: string[] = [];
    for (const root of ["src", "scripts", "tests", "electron"]) {
      for (const file of findFiles(join(REPO_ROOT, root), { exts: [".ts", ".tsx", ".js", ".mjs"] })) {
        if (file.includes("lintStrictGate.test")) continue; // self-match guard
        const text = readFileSync(file, "utf-8");
        // anchored to actual comment syntax — string-literal references in
        // audit logic (e.g. importBoundary's comment filter) are not suppressions
        if (/(\/\/|\/\*)\s*(eslint|oxlint)-disable/.test(text)) offenders.push(file);
      }
    }
    expect(
      offenders,
      `Found lint suppression comments — all suppressions must be removed:\n${offenders.join("\n")}`
    ).toEqual([]);
  });
});
