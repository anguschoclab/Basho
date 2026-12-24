/**
 * mutationScope.ts — pure core of the stryker mutate-scope rewrite.
 *
 * Extracted from the inline `node -e` idiom duplicated across
 * mutation-observe.yml and mutation-shards.yml. The inline regex
 * `/mutate: \[.*?\],/` cannot match a multi-line array — once a rewrite
 * emits enough entries to wrap, the next rewrite silently no-ops and the
 * run mutates the WRONG scope while reporting green. This version matches
 * multi-line arrays and anchors on the real key at line start so commented
 * lookalikes are untouched.
 */

/**
 * Replace the mutate array in stryker config source with the given entries
 * (already in stryker range-entry form). Throws when no real mutate key is
 * present — a silent no-op rewrite is worse than a loud failure.
 */
export function rewriteMutateArray(configSource: string, entries: readonly string[]): string {
  // Anchored at line start (multiline) so commented-out `// mutate:` lines
  // and renamed lookalike keys do not match. [\s\S] because entries wrap.
  const pattern = /^(\s*)mutate:\s*\[[\s\S]*?\],/m;
  const match = pattern.exec(configSource);
  if (!match) {
    throw new Error("no mutate array found in stryker config source — refusing to no-op the rewrite");
  }
  const indent = match[1];
  const joined = entries.map((entry) => `"${entry}"`).join(",");
  return configSource.replace(pattern, `${indent}mutate: [${joined}],`);
}
