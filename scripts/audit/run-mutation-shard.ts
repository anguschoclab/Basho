/**
 * run-mutation-shard.ts — resolve shard membership and emit mutation ranges
 * for changed lines, then (when stryker is installed) run the shard.
 *
 * Usage:
 *   bun scripts/audit/run-mutation-shard.ts <shard> [--diff <diff-json>] [--print-only]
 *
 * --diff points at a JSON file of shape:
 *   [{ "file": "src/engine/tick/tickDaily.ts", "changedLines": [10, 11] }]
 * --print-only emits membership + ranges without invoking stryker (the
 * spike-until-validated mode: shard resolution is contract-tested, the
 * stryker invocation is not).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  mutationRangesForDiff,
  shardMembership,
  type DiffLineEntry,
  type ShardName,
} from "./lib/mutationShards";

const ROOT = join(import.meta.dirname, "..", "..");

function collectProductionFiles(): string[] {
  return execFileSync("git", ["ls-files", "src/"], { cwd: ROOT })
    .toString()
    .split("\n")
    .filter((line) => line.length > 0);
}

function main(): void {
  const args = process.argv.slice(2);
  const shard = args[0] as ShardName | undefined;
  if (!shard) {
    console.error("usage: run-mutation-shard.ts <shard> [--diff <json>] [--print-only]");
    process.exit(2);
  }
  const diffIndex = args.indexOf("--diff");
  const printOnly = args.includes("--print-only");

  const allFiles = collectProductionFiles();
  const members = shardMembership(shard, allFiles);
  console.log(`shard "${shard}": ${members.length} production modules in scope`);

  if (diffIndex !== -1) {
    const diffPath = args[diffIndex + 1];
    if (!existsSync(diffPath)) {
      console.error(`diff file not found: ${diffPath}`);
      process.exit(2);
    }
    const entries = JSON.parse(readFileSync(diffPath, "utf8")) as DiffLineEntry[];
    const ranges = mutationRangesForDiff(entries, { shard, candidateFiles: allFiles });
    console.log(`mutation ranges: ${JSON.stringify(ranges, null, 2)}`);
  }

  if (printOnly) {
    for (const member of members) console.log(`  ${member}`);
    return;
  }

  if (!existsSync(join(ROOT, "stryker.config.mjs"))) {
    console.error(
      "stryker.config.mjs does not exist yet — the Phase 5B spike has not validated the runner. " +
        "Re-run with --print-only, or complete the spike first.",
    );
    process.exit(2);
  }

  console.log("stryker invocation is enabled only after the spike validates the config — see docs/audit/mutation-testing-spike.md");
}

main();
