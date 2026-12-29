import { execFileSync } from "node:child_process";
import {
  buildLanePreflightReport,
  parseGitStatusPorcelainV2Z,
  renderLanePreflightHuman,
} from "./lib/gitStatus";

interface CliOptions {
  lane: string | null;
  ownPrefixes: string[];
  format: "human" | "json";
}

function usage(): string {
  return [
    "Usage: bun scripts/devin/lanePreflight.ts [--lane <lane>] --own <path> [--own <path>...] [--format human|json]",
    "Classifies the live shared tree before staging or committing. Paths are repository-root-relative.",
  ].join("\n");
}

function parseArgs(args: string[]): CliOptions | null {
  const options: CliOptions = { lane: null, ownPrefixes: [], format: "human" };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--lane") {
      const value = args[index + 1];
      if (!value) return null;
      options.lane = value;
      index += 1;
    } else if (arg.startsWith("--lane=")) {
      options.lane = arg.slice("--lane=".length);
    } else if (arg === "--own") {
      const value = args[index + 1];
      if (!value) return null;
      options.ownPrefixes.push(value);
      index += 1;
    } else if (arg.startsWith("--own=")) {
      const value = arg.slice("--own=".length);
      if (!value) return null;
      options.ownPrefixes.push(value);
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

  try {
    const statusOutput = execFileSync(
      "git",
      ["status", "--porcelain=v2", "-z", "--branch"],
      { encoding: "utf-8", maxBuffer: 16 * 1024 * 1024 }
    );
    const parsed = parseGitStatusPorcelainV2Z(statusOutput);
    const report = buildLanePreflightReport(parsed, {
      lane: options.lane,
      ownPrefixes: options.ownPrefixes,
      now: new Date(),
    });
    if (options.format === "json") {
      console.log(JSON.stringify(report, null, 2));
    } else {
      process.stdout.write(renderLanePreflightHuman(report));
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

main();
