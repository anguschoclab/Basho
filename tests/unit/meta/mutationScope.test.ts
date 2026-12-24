import { describe, expect, it } from "vitest";
import { rewriteMutateArray } from "../../../scripts/audit/lib/mutationScope";

/**
 * Contract tests for the stryker mutate-scope rewrite — extracted from the
 * inline `node -e` idiom duplicated across mutation-observe.yml and
 * mutation-shards.yml. The inline regex `/mutate: \[.*?\],/` cannot match a
 * multi-line array, so once a rewrite emits enough entries to wrap lines the
 * next rewrite silently no-ops — exactly the failure a PR gate cannot
 * tolerate (it would mutate the wrong scope while reporting green).
 */
describe("rewriteMutateArray", () => {
  it("replaces a single-line mutate array with quoted entries", () => {
    const source = `export default {\n  mutate: ["src/lib/sortUtils.ts"],\n  testRunner: "vitest",\n};\n`;
    const out = rewriteMutateArray(source, ["src/a.ts:3-5", "src/b.ts:7-7"]);
    expect(out).toContain('mutate: ["src/a.ts:3-5","src/b.ts:7-7"],');
    expect(out).not.toContain("sortUtils");
    // The rest of the config is untouched.
    expect(out).toContain('testRunner: "vitest"');
  });

  it("replaces multi-line mutate arrays — the re-rewrite case", () => {
    const source = `export default {\n  mutate: [\n    "src/a.ts:1-2",\n    "src/b.ts:3-3"\n  ],\n  testRunner: "vitest",\n};\n`;
    const out = rewriteMutateArray(source, ["src/c.ts:9-9"]);
    expect(out).toContain('mutate: ["src/c.ts:9-9"],');
    expect(out).not.toContain("src/a.ts");
  });

  it("empty entries produce an explicitly empty array", () => {
    const source = `export default {\n  mutate: ["src/lib/sortUtils.ts"],\n};\n`;
    const out = rewriteMutateArray(source, []);
    expect(out).toContain("mutate: [],");
  });

  it("fails loudly when no mutate array is present", () => {
    const source = `export default {\n  testRunner: "vitest",\n};\n`;
    expect(() => rewriteMutateArray(source, ["src/a.ts:1-1"])).toThrow(/mutate/);
  });

  it("does not match a commented-out or renamed lookalike key", () => {
    // The replacement must anchor on the real key at line start — a naive
    // substring match would hit `// mutate: [...]` comments or a
    // `legacyMutate` key first.
    const source = `export default {\n  // mutate: ["src/decoy.ts"],\n  mutate: ["src/real.ts"],\n};\n`;
    const out = rewriteMutateArray(source, ["src/new.ts:1-1"]);
    expect(out).toContain('mutate: ["src/new.ts:1-1"],');
    // The comment is untouched — only the real key was rewritten.
    expect(out).toContain("// mutate:");
  });
});
