import { execFileSync } from "node:child_process";
import { accessSync, constants, existsSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  envDoctorExitCode,
  inspectEnvironment,
  type EnvDoctorInput,
} from "./lib/envDoctorCore";

interface CliOptions {
  format: "human" | "json";
  strict: boolean;
}

function usage(): string {
  return [
    "Usage: bun scripts/devin/envDoctor.ts [--format human|json] [--strict]",
    "Checks the local workflow environment without running test suites or launching browsers.",
  ].join("\n");
}

function parseArgs(args: string[]): CliOptions | null {
  const options: CliOptions = { format: "human", strict: false };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--strict") {
      options.strict = true;
    } else if (arg === "--format") {
      const value = args[index + 1];
      if (value !== "human" && value !== "json") return null;
      options.format = value;
      index += 1;
    } else if (arg.startsWith("--format=")) {
      const value = arg.slice("--format=".length);
      if (value !== "human" && value !== "json") return null;
      options.format = value;
    } else {
      return null;
    }
  }
  return options;
}

function executableState(path: string): { exists: boolean; executable: boolean } {
  const exists = existsSync(path);
  if (!exists) return { exists: false, executable: false };
  try {
    accessSync(path, constants.X_OK);
    return { exists: true, executable: true };
  } catch {
    return { exists: true, executable: false };
  }
}

function nodeModulesState(root: string): EnvDoctorInput["nodeModules"] {
  const path = join(root, "node_modules");
  if (!existsSync(path)) return { exists: false, isSymlink: false, realpath: null };
  try {
    const stats = lstatSync(path);
    const realpath = realpathSync(path);
    return { exists: true, isSymlink: stats.isSymbolicLink(), realpath };
  } catch {
    return { exists: true, isSymlink: false, realpath: null };
  }
}

function collectInput(root: string): EnvDoctorInput {
  const binaries: EnvDoctorInput["binaries"] = {
    typescript: executableState(join(root, "node_modules", "typescript", "bin", "tsc")),
    vitestPackage: executableState(join(root, "node_modules", "vitest", "vitest.mjs")),
    vitestBin: executableState(join(root, "node_modules", ".bin", "vitest")),
    playwrightBin: executableState(join(root, "node_modules", ".bin", "playwright")),
    playwrightCli: executableState(join(root, "node_modules", "@playwright", "test", "cli.js")),
    oxlint: executableState(join(root, "node_modules", ".bin", "oxlint")),
  };

  let packageJsonText: string | null;
  try {
    packageJsonText = readFileSync(join(root, "package.json"), "utf-8");
  } catch {
    packageJsonText = null;
  }

  let worktreeList: EnvDoctorInput["worktreeList"];
  try {
    worktreeList = {
      ok: true,
      output: execFileSync("git", ["worktree", "list", "--porcelain"], {
        cwd: root,
        encoding: "utf-8",
      }),
    };
  } catch (error) {
    worktreeList = {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }

  return {
    root,
    home: homedir(),
    now: new Date(),
    nodeModules: nodeModulesState(root),
    binaries,
    packageJsonText,
    worktreeList,
  };
}

function renderHuman(report: ReturnType<typeof inspectEnvironment>): string {
  const lines = [
    `Environment doctor — ${report.root}`,
    `generatedAt: ${report.generatedAt}`,
    "",
    "| check | status | message |",
    "|---|---|---|",
  ];
  for (const row of report.rows) {
    lines.push(`| ${row.id} | ${row.status} | ${row.message.replaceAll("|", "\\|")} |`);
    if (row.remediation) lines.push(`|  | remediation | ${row.remediation.replaceAll("|", "\\|")} |`);
  }
  lines.push(
    "",
    `summary: ok=${report.summary.ok} warn=${report.summary.warn} fail=${report.summary.fail} skip=${report.summary.skip}`
  );
  return `${lines.join("\n")}\n`;
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log(usage());
    return;
  }
  const options = parseArgs(args);
  if (!options) {
    console.error(usage());
    process.exitCode = 2;
    return;
  }

  const report = inspectEnvironment(collectInput(process.cwd()));
  if (options.format === "json") {
    console.log(JSON.stringify(report, null, 2));
  } else {
    process.stdout.write(renderHuman(report));
  }
  const baseExit = envDoctorExitCode(report);
  process.exitCode = options.strict && report.summary.warn > 0 ? 1 : baseExit;
}

main();
