/**
 * Lint positive control (zero-TS6 migration). Authored RED before oxlint is
 * adopted; must go green in Phase 2 and stay green.
 *
 * End-to-end proof that the lint configuration ACTUALLY FIRES — the silent
 * failure mode (V7: missing plugins declaration → zero findings on anything)
 * cannot be detected by a clean-tree gate. This test lints deliberate
 * violations and asserts the expected rule codes appear.
 *
 * Fixture placement design:
 * - `scripts/__lintcontrol__/`: covered by tsconfig.node.json's
 *   `scripts/**\/*.ts` include, so the type-aware backend analyzes them — a
 *   no-floating-promises hit proves tsrs is active, not just configured.
 * - the test-file-shape fixture lives in an `__tests__` subdirectory (matches
 *   the lint test override glob) but is NOT named `*.test.ts`, so vitest never
 *   collects it as an empty suite.
 * - fixtures are created in beforeAll and removed in afterAll. If a crash
 *   strands them, `rm -rf scripts/__lintcontrol__` restores the tree — the
 *   main lint gate will (correctly, visibly) fail on them until then.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFileSync } from "node:child_process";
import { writeFileSync, rmSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const PROJECT_ROOT = join(import.meta.dirname, "../../../");
const FIXTURE_DIR = join(PROJECT_ROOT, "scripts", "__lintcontrol__");

interface OxlintDiagnostic {
  message: string;
  code?: string;
  severity: string;
  filename: string;
}

interface OxlintOutput {
  diagnostics: OxlintDiagnostic[];
  number_of_rules: number;
}

function writeFixture(rel: string, content: string): void {
  const full = join(FIXTURE_DIR, rel);
  mkdirSync(join(full, ".."), { recursive: true });
  writeFileSync(full, content);
}

function lintTargets(targets: string[]): OxlintOutput {
  const args = [
    "oxlint",
    "--config",
    join(PROJECT_ROOT, ".oxlintrc.json"),
    "--type-aware",
    "--format",
    "json",
    ...targets,
  ];
  try {
    const stdout = execFileSync("bunx", args, {
      cwd: PROJECT_ROOT,
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
      timeout: 240_000,
    });
    return JSON.parse(stdout) as OxlintOutput;
  } catch (err: unknown) {
    const stdout = (err as { stdout?: string }).stdout ?? "";
    if (stdout.trim()) return JSON.parse(stdout) as OxlintOutput;
    throw err;
  }
}

beforeAll(() => {
  writeFixture(
    "__tests__/anyProbe.ts",
    `const fixture = {} as any;\nexport const x = fixture;\n`
  );
  writeFixture(
    "srcAnyProbe.ts",
    `const fixture = {} as any;\nexport const x = fixture;\n`
  );
  writeFixture(
    "floatingProbe.ts",
    `async function foo(): Promise<number> { return 1; }\nfoo();\nexport {};
`
  );
});

afterAll(() => {
  rmSync(FIXTURE_DIR, { recursive: true, force: true });
});

describe("lint positive control — rules provably fire", () => {
  it("no-explicit-any fires on explicit any in test-file shapes", () => {
    const out = lintTargets([join(FIXTURE_DIR, "__tests__", "anyProbe.ts")]);
    const codes = out.diagnostics.map((d) => d.code ?? "");
    expect(codes.some((c) => c.includes("no-explicit-any"))).toBe(true);
  });

  it("no-explicit-any fires on explicit any in production-file shapes", () => {
    const out = lintTargets([join(FIXTURE_DIR, "srcAnyProbe.ts")]);
    const codes = out.diagnostics.map((d) => d.code ?? "");
    expect(codes.some((c) => c.includes("no-explicit-any"))).toBe(true);
  });

  it("typescript/no-floating-promises fires (proves type-aware backend active)", () => {
    const out = lintTargets([join(FIXTURE_DIR, "floatingProbe.ts")]);
    const codes = out.diagnostics.map((d) => d.code ?? "");
    expect(codes.some((c) => c.includes("no-floating-promises"))).toBe(true);
  });

  it("the run reports a nonzero rule count (plugins active — V7 guard)", () => {
    const out = lintTargets([join(FIXTURE_DIR, "srcAnyProbe.ts")]);
    expect(out.number_of_rules).toBeGreaterThan(50);
  });
});
