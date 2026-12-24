/**
 * emit-pr-diff.ts — the producer half of the mutation-gate pipeline.
 *
 * Reads `git diff --unified=0` output from stdin and writes the gate-format
 * diff JSON (`[{file, changedLines}]`, NEW-file line numbering) to stdout:
 *
 *   git diff --unified=0 origin/main...HEAD | bun scripts/audit/emit-pr-diff.ts > /tmp/diff.json
 *
 * stdin rather than a direct git invocation: the parsing logic stays pure
 * and contract-tested (tests/unit/meta/unifiedDiff.test.ts), and the caller
 * controls exactly which ref comparison the diff represents.
 */
import { parseUnifiedDiffChangedLines } from "./lib/unifiedDiff";

async function main(): Promise<void> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  const input = Buffer.concat(chunks).toString("utf8");
  const entries = parseUnifiedDiffChangedLines(input);
  process.stdout.write(`${JSON.stringify(entries, null, 2)}\n`);
}

main().catch((error) => {
  console.error(`emit-pr-diff failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(2);
});
