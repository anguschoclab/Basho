/**
 * unifiedDiff.ts — parse `git diff --unified=0` output into per-file changed
 * line numbers (NEW-file numbering — mutation ranges apply to the post-change
 * tree). This is the producer half of the mutation-gate pipeline: the gate
 * CLI consumes `[{file, changedLines}]` JSON, and this is what builds it.
 *
 * Scope semantics: mutation testing only ever gates production logic under
 * src/, so non-src and test-file paths drop silently. Malformed structure in
 * what remains fails loudly — a silently-misparsed diff would gate the wrong
 * lines, which is worse than no gate at all.
 */

import type { DiffLineEntry } from "./mutationShards";

const HUNK_HEADER_RE = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

function isInScope(file: string): boolean {
  if (!file.startsWith("src/")) return false;
  if (/\.(test|spec)\.(ts|tsx|js|jsx)$/.test(file)) return false;
  return true;
}

/**
 * Parse unified-diff text (zero-context format) into per-file changed lines.
 * Repeated file sections merge their line sets. Deletion-only hunks
 * contribute nothing — the lines are gone from the post-change tree.
 */
export function parseUnifiedDiffChangedLines(diffText: string): DiffLineEntry[] {
  const byFile = new Map<string, Set<number>>();
  let currentFile: string | null = null;
  let sawPlusPlus = false;

  for (const line of diffText.split("\n")) {
    if (line.startsWith("diff --git ")) {
      currentFile = null;
      sawPlusPlus = false;
      continue;
    }
    if (line.startsWith("+++ ")) {
      // The +++ line is authoritative for the post-change path — it handles
      // renames uniformly. "/dev/null" means deletion: no in-scope entry.
      const target = line.slice(4).trim();
      currentFile = target.startsWith("b/") ? target.slice(2) : null;
      sawPlusPlus = true;
      continue;
    }
    if (line.startsWith("@@")) {
      if (!sawPlusPlus) {
        // A hunk before any +++ header means the input is not well-formed
        // unified diff — fail loudly rather than guess.
        throw new Error(`malformed unified diff: hunk header without preceding +++ file header: ${line}`);
      }
      if (currentFile === null) continue; // deleted file or unparseable target — nothing to gate
      const match = HUNK_HEADER_RE.exec(line);
      if (!match) {
        throw new Error(`malformed hunk header: ${line}`);
      }
      const newStart = Number(match[3]);
      const newCount = match[4] === undefined ? 1 : Number(match[4]);
      if (newCount === 0 || !isInScope(currentFile)) continue;
      const lines = byFile.get(currentFile) ?? new Set<number>();
      for (let i = 0; i < newCount; i++) lines.add(newStart + i);
      byFile.set(currentFile, lines);
      continue;
    }
  }

  return [...byFile.entries()]
    .map(([file, lines]) => ({ file, changedLines: [...lines].sort((a, b) => a - b) }))
    .sort((a, b) => a.file.localeCompare(b.file));
}
