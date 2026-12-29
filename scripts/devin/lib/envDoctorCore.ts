import { join, sep } from "node:path";

export type EnvStatus = "ok" | "warn" | "fail" | "skip";

export interface EnvCheckRow {
  id: string;
  status: EnvStatus;
  message: string;
  remediation: string | null;
}

export interface EnvDoctorReport {
  schemaVersion: 1;
  generatedAt: string;
  root: string;
  rows: EnvCheckRow[];
  summary: {
    ok: number;
    warn: number;
    fail: number;
    skip: number;
  };
}

export type EnvBinaryKey =
  | "typescript"
  | "vitestPackage"
  | "vitestBin"
  | "playwrightBin"
  | "playwrightCli"
  | "oxlint";

export interface EnvDoctorInput {
  root: string;
  home: string;
  now: Date;
  nodeModules: {
    exists: boolean;
    isSymlink: boolean;
    realpath: string | null;
  };
  binaries: Record<EnvBinaryKey, { exists: boolean; executable: boolean }>;
  packageJsonText: string | null;
  worktreeList: { ok: true; output: string } | { ok: false; error: string };
}

const CANONICAL_TYPECHECK = "node node_modules/typescript/bin/tsc --build --force";

function row(id: string, status: EnvStatus, message: string, remediation: string | null = null): EnvCheckRow {
  return { id, status, message, remediation };
}

export function parseWorktreeListPorcelain(output: string): string[] {
  return output
    .split(/\r?\n/)
    .filter((line) => line.startsWith("worktree "))
    .map((line) => line.slice("worktree ".length));
}

function insideDocuments(root: string, home: string): boolean {
  const documents = join(home, "Documents");
  return root === documents || root.startsWith(`${documents}${sep}`);
}

function executableState(state: { exists: boolean; executable: boolean }): boolean {
  return state.exists && state.executable;
}

function binaryRow(
  id: string,
  states: Array<{ exists: boolean; executable: boolean }>,
  paths: string[]
): EnvCheckRow {
  const ok = states.every(executableState);
  return row(
    id,
    ok ? "ok" : "fail",
    ok ? `${id} executable` : `${id} missing or non-executable: ${paths.join(", ")}`,
    ok ? null : "Run bun install and verify the external node_modules symlink layout"
  );
}

function isTemporaryWorktree(path: string): boolean {
  return (
    path === "/tmp" ||
    path.startsWith("/tmp/") ||
    path === "/private/tmp" ||
    path.startsWith("/private/tmp/")
  );
}

export function inspectEnvironment(input: EnvDoctorInput): EnvDoctorReport {
  const rows: EnvCheckRow[] = [];

  rows.push(
    input.nodeModules.exists
      ? row("node_modules.presence", "ok", "node_modules exists")
      : row(
          "node_modules.presence",
          "fail",
          "node_modules is missing",
          "Create ~/local-node-modules/sumo-manager-pro/node_modules, link it here, then run bun install"
        )
  );

  if (!insideDocuments(input.root, input.home)) {
    rows.push(row("node_modules.layout", "skip", "repo is outside ~/Documents; iCloud symlink rule not applicable"));
  } else {
    const expected = join(input.home, "local-node-modules", "sumo-manager-pro", "node_modules");
    const realpath = input.nodeModules.realpath;
    const hasNodeModulesComponent = realpath?.split(sep).includes("node_modules") ?? false;
    const ok =
      input.nodeModules.exists &&
      input.nodeModules.isSymlink &&
      realpath === expected &&
      hasNodeModulesComponent;
    rows.push(
      row(
        "node_modules.layout",
        ok ? "ok" : "fail",
        ok
          ? `node_modules symlink resolves to ${expected}`
          : `node_modules must be a symlink to ${expected}; actual realpath=${realpath ?? "none"}`,
        ok ? null : "Preserve the external ~/local-node-modules symlink; do not create a real node_modules directory inside iCloud"
      )
    );
  }

  rows.push(binaryRow("typescript.binary", [input.binaries.typescript], ["node_modules/typescript/bin/tsc"]));
  rows.push(
    binaryRow(
      "vitest.binary",
      [input.binaries.vitestPackage, input.binaries.vitestBin],
      ["node_modules/vitest/vitest.mjs", "node_modules/.bin/vitest"]
    )
  );
  rows.push(
    binaryRow(
      "playwright.binary",
      [input.binaries.playwrightBin, input.binaries.playwrightCli],
      ["node_modules/.bin/playwright", "node_modules/@playwright/test/cli.js"]
    )
  );
  rows.push(binaryRow("oxlint.binary", [input.binaries.oxlint], ["node_modules/.bin/oxlint"]));

  let typecheckValue: string | null = null;
  let packageError: string | null = null;
  if (input.packageJsonText === null) {
    packageError = "package.json is unreadable or missing";
  } else {
    try {
      const parsed = JSON.parse(input.packageJsonText) as { scripts?: Record<string, unknown> };
      const value = parsed.scripts?.["type-check"];
      if (typeof value === "string") typecheckValue = value;
    } catch (error) {
      packageError = error instanceof Error ? error.message : String(error);
    }
  }
  const typecheckOk = packageError === null && typecheckValue === CANONICAL_TYPECHECK;
  rows.push(
    row(
      "typecheck.script",
      typecheckOk ? "ok" : "fail",
      typecheckOk
        ? "type-check script is canonical"
        : packageError !== null
          ? `cannot parse package.json: ${packageError}`
          : `type-check must exactly be ${CANONICAL_TYPECHECK}`,
      typecheckOk ? null : "Restore the canonical native-tsc build command in package.json"
    )
  );

  if (!input.worktreeList.ok) {
    rows.push(
      row(
        "worktree.tmp",
        "fail",
        `cannot inspect git worktrees: ${input.worktreeList.error}`,
        "Verify git is available and the current directory is inside a repository"
      )
    );
  } else {
    const worktrees = parseWorktreeListPorcelain(input.worktreeList.output);
    const temporary = worktrees.filter(isTemporaryWorktree);
    rows.push(
      temporary.length === 0
        ? row("worktree.tmp", "ok", "no /tmp worktrees detected")
        : row(
            "worktree.tmp",
            "warn",
            `temporary worktrees detected: ${temporary.join(", ")}`,
            "Close or prune stale temporary worktrees when their owning lane is finished"
          )
    );
  }

  const summary = { ok: 0, warn: 0, fail: 0, skip: 0 };
  for (const candidate of rows) summary[candidate.status] += 1;
  return {
    schemaVersion: 1,
    generatedAt: input.now.toISOString(),
    root: input.root,
    rows,
    summary,
  };
}

export function envDoctorExitCode(report: EnvDoctorReport): 0 | 1 {
  return report.rows.some((candidate) => candidate.status === "fail") ? 1 : 0;
}
