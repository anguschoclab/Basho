/**
 * write-mutation-scope.ts — assemble the range-scoped stryker mutate array
 * for a shard + diff and rewrite stryker.config.mjs in place.
 *
 * Usage:
 *   bun scripts/audit/write-mutation-scope.ts <shard> --diff <diff-json>
 *
 * The pipeline: diff entries → shard-scoped mutation ranges (internal "N"/
 * "start-end" canonical form) → flattened stryker entries ("file:start-end",
 * one range per entry) → rewriteMutateArray. Replaces the inline `node -e`
 * rewrite idiom duplicated across the mutation workflows — the third copy
 * would have been unmaintainable, and the multi-line re-rewrite bug in the
 * inline regex is exactly the failure a blocking PR gate cannot tolerate.
 *
 * Exit codes: 0 rewritten (scope non-empty), 2 error, 5 empty in-scope diff
 * (the caller should skip the stryker invocation entirely and take the
 * gate's explicit-skip path — running stryker with an empty mutate array
 * would burn minutes bootstrapping a sandbox that mutates nothing).
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  mutationRangesForDiff,
  strykerMutateEntries,
  type DiffLineEntry,
  type ShardName,
} from "./lib/mutationShards";
import { rewriteMutateArray } from "./lib/mutationScope";

const ROOT = join(import.meta.dirname, "..", "..");

function main(): void {
  const args = process.argv.slice(2);
  const shard = args[0] as ShardName | undefined;
  const diffIndex = args.indexOf("--diff");
  if (!shard || diffIndex === -1) {
    console.error("usage: write-mutation-scope.ts <shard> --diff <diff-json>");
    process.exit(2);
  }
  const diffPath = args[diffIndex + 1];
  const entries = JSON.parse(readFileSync(diffPath, "utf8")) as DiffLineEntry[];

  const allFiles = execFileSync("git", ["ls-files", "src/"], { cwd: ROOT })
    .toString()
    .split("\n")
    .filter((line) => line.length > 0);

  const ranges = mutationRangesForDiff(entries, { shard, candidateFiles: allFiles });
  const mutateEntries = strykerMutateEntries(ranges);

  if (mutateEntries.length === 0) {
    console.error(`no in-scope changed lines for shard "${shard}" — skip stryker entirely (explicit-skip path)`);
    process.exit(5);
  }

  const configPath = join(ROOT, "stryker.config.mjs");
  const source = readFileSync(configPath, "utf8");
  writeFileSync(configPath, rewriteMutateArray(source, mutateEntries));
  console.log(`stryker mutate scope rewritten: ${mutateEntries.length} range entries across ${Object.keys(ranges).length} files`);
  for (const entry of mutateEntries) console.log(`  ${entry}`);
}

main();
