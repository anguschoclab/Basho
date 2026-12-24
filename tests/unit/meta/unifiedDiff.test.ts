import { describe, expect, it } from "vitest";
import { parseUnifiedDiffChangedLines } from "../../../scripts/audit/lib/unifiedDiff";

/**
 * Contract tests for the unified-diff emitter — the missing producer half of
 * the mutation-gate pipeline. The gate CLI consumes `[{file, changedLines}]`
 * JSON; nothing produced it until now. The emitter parses `git diff
 * --unified=0` output into exactly that shape, with NEW-file line numbers
 * (mutation ranges apply to the post-change tree).
 *
 * Filtering is scope semantics, not convenience: mutation testing only ever
 * gates production logic under src/, so non-src and test-file paths drop
 * silently, while malformed structure in what remains fails loudly — a
 * silently-misparsed diff would gate the wrong lines.
 */

const SIMPLE_DIFF = `diff --git a/src/engine/bout/foo.ts b/src/engine/bout/foo.ts
index 1234567..abcdefg 100644
--- a/src/engine/bout/foo.ts
+++ b/src/engine/bout/foo.ts
@@ -10,0 +11,4 @@ export function x(
+added one
+added two
+added three
+added four
`;

describe("parseUnifiedDiffChangedLines", () => {
  it("extracts added-line ranges using NEW-file line numbers", () => {
    const entries = parseUnifiedDiffChangedLines(SIMPLE_DIFF);
    expect(entries).toEqual([{ file: "src/engine/bout/foo.ts", changedLines: [11, 12, 13, 14] }]);
  });

  it("deletion-only hunks contribute nothing", () => {
    const diff = `diff --git a/src/engine/bout/foo.ts b/src/engine/bout/foo.ts
--- a/src/engine/bout/foo.ts
+++ b/src/engine/bout/foo.ts
@@ -30,2 +35,0 @@
-removed one
-removed two
`;
    expect(parseUnifiedDiffChangedLines(diff)).toEqual([]);
  });

  it("multi-hunk files merge all changed lines into one entry", () => {
    const diff = `diff --git a/src/engine/bout/foo.ts b/src/engine/bout/foo.ts
--- a/src/engine/bout/foo.ts
+++ b/src/engine/bout/foo.ts
@@ -10,0 +11,2 @@
+added one
+added two
@@ -40,0 +45,1 @@
+added three
`;
    const entries = parseUnifiedDiffChangedLines(diff);
    expect(entries).toHaveLength(1);
    expect(entries[0].changedLines).toEqual([11, 12, 45]);
  });

  it("omitted counts in hunk headers mean one line", () => {
    const diff = `diff --git a/src/engine/bout/foo.ts b/src/engine/bout/foo.ts
--- a/src/engine/bout/foo.ts
+++ b/src/engine/bout/foo.ts
@@ -5 +5 @@
-removed
+added
`;
    expect(parseUnifiedDiffChangedLines(diff)).toEqual([
      { file: "src/engine/bout/foo.ts", changedLines: [5] },
    ]);
  });

  it("renames map to the new path", () => {
    const diff = `diff --git a/src/engine/bout/old.ts b/src/engine/bout/new.ts
similarity index 90%
rename from src/engine/bout/old.ts
rename to src/engine/bout/new.ts
--- a/src/engine/bout/old.ts
+++ b/src/engine/bout/new.ts
@@ -3,0 +4,2 @@
+added one
+added two
`;
    const entries = parseUnifiedDiffChangedLines(diff);
    expect(entries).toEqual([{ file: "src/engine/bout/new.ts", changedLines: [4, 5] }]);
  });

  it("drops non-src and test-file paths silently", () => {
    const diff = `diff --git a/electron/main.ts b/electron/main.ts
--- a/electron/main.ts
+++ b/electron/main.ts
@@ -3,0 +4,1 @@
+added
diff --git a/src/engine/bout/foo.test.ts b/src/engine/bout/foo.test.ts
--- a/src/engine/bout/foo.test.ts
+++ b/src/engine/bout/foo.test.ts
@@ -3,0 +4,1 @@
+added
diff --git a/tests/unit/meta/x.test.ts b/tests/unit/meta/x.test.ts
--- a/tests/unit/meta/x.test.ts
+++ b/tests/unit/meta/x.test.ts
@@ -3,0 +4,1 @@
+added
diff --git a/scripts/audit/x.ts b/scripts/audit/x.ts
--- a/scripts/audit/x.ts
+++ b/scripts/audit/x.ts
@@ -3,0 +4,1 @@
+added
`;
    expect(parseUnifiedDiffChangedLines(diff)).toEqual([]);
  });

  it("empty diff produces empty output", () => {
    expect(parseUnifiedDiffChangedLines("")).toEqual([]);
  });

  it("malformed hunk headers fail loudly", () => {
    const diff = `diff --git a/src/engine/bout/foo.ts b/src/engine/bout/foo.ts
--- a/src/engine/bout/foo.ts
+++ b/src/engine/bout/foo.ts
@@ this is not a hunk header
+added
`;
    expect(() => parseUnifiedDiffChangedLines(diff)).toThrow(/hunk/i);
  });

  it("new-file diffs count every added line", () => {
    const diff = `diff --git a/src/engine/bout/brand-new.ts b/src/engine/bout/brand-new.ts
new file mode 100644
--- /dev/null
+++ b/src/engine/bout/brand-new.ts
@@ -0,0 +1,3 @@
+line one
+line two
+line three
`;
    expect(parseUnifiedDiffChangedLines(diff)).toEqual([
      { file: "src/engine/bout/brand-new.ts", changedLines: [1, 2, 3] },
    ]);
  });
});
