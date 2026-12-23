/**
 * Contract test for the reimplemented JSDoc auditor (zero-TS6 migration).
 * Authored RED before implementation; green since the TS7-adapter-based
 * `scripts/audit/lib/jsdocAudit.ts` landed in Phase 3.
 *
 * Context: the ts-morph checker was silently broken — its discovery scanned
 * zero files and it reported "0 issues in 0 files" unconditionally. These
 * fixtures therefore DEFINE the contract fresh, faithful to the evident
 * intent of the original:
 *   1. @param names that match no real parameter → param-mismatch
 *   2. auto-generated boilerplate (@returns The result. / @param x - The X.)
 *   3. completely empty JSDoc bodies → empty-jsdoc
 *   4. allowances: dotted names (options.foo), destructured patterns, rest
 *      params — and undocumented functions are never flagged.
 *
 * The scanner is async because the TS7 worker protocol is async-only under
 * Bun (the sync API depends on node-internal stream handles).
 */
import { describe, it, expect } from "vitest";
import { scanJsdocIssues } from "../../../scripts/audit/lib/jsdocAudit";

async function kinds(source: string): Promise<string[]> {
  const issues = await scanJsdocIssues(source, "fixture.ts");
  return issues.map((i) => i.kind);
}

describe("jsdocAudit — param-mismatch", () => {
  it("flags @param names absent from the signature", async () => {
    const src = [
      "/**",
      " * Does a thing.",
      " * @param wrongName the input",
      " */",
      "export function f(realName: string): void {}",
    ].join("\n");
    const issues = await scanJsdocIssues(src, "fixture.ts");
    expect(issues.some((i) => i.kind === "param-mismatch")).toBe(true);
    const hit = issues.find((i) => i.kind === "param-mismatch")!;
    expect(hit.detail).toContain("wrongName");
    expect(hit.detail).toContain("realName");
  });

  it("accepts @param names that match the signature", async () => {
    const src = [
      "/**",
      " * Does a thing.",
      " * @param realName the input",
      " */",
      "export function f(realName: string): void {}",
    ].join("\n");
    expect(await kinds(src)).not.toContain("param-mismatch");
  });

  it("allows dotted names for object parameters (options.foo)", async () => {
    const src = [
      "/**",
      " * Does a thing.",
      " * @param options the options bag",
      " * @param options.foo the foo member",
      " */",
      "export function f(options: { foo: string }): void {}",
    ].join("\n");
    expect(await kinds(src)).not.toContain("param-mismatch");
  });

  it("never mismatches destructured-only signatures", async () => {
    const src = [
      "/**",
      " * Does a thing.",
      " * @param a the a member",
      " * @param b the b member",
      " */",
      "export function f({ a, b }: { a: string; b: string }): void {}",
    ].join("\n");
    expect(await kinds(src)).not.toContain("param-mismatch");
  });

  it("matches rest parameters by their declared name", async () => {
    const good = [
      "/**",
      " * Variadic.",
      " * @param args the args",
      " */",
      "export function f(...args: string[]): void {}",
    ].join("\n");
    expect(await kinds(good)).not.toContain("param-mismatch");
  });

  it("scans methods, arrow functions, and accessors — not just declarations", async () => {
    const src = [
      "class C {",
      "  /**",
      "   * Method.",
      "   * @param nope bad",
      "   */",
      "  m(real: string): void {}",
      "}",
      "/**",
      " * Arrow.",
      " * @param nope bad",
      " */",
      "export const g = (real: string): void => {};",
    ].join("\n");
    const issues = await scanJsdocIssues(src, "fixture.ts");
    const mismatches = issues.filter((i) => i.kind === "param-mismatch");
    expect(mismatches.length).toBe(2);
  });

  it("never flags undocumented functions", async () => {
    const src = "export function f(realName: string): void {}";
    expect(await scanJsdocIssues(src, "fixture.ts")).toEqual([]);
  });
});

describe("jsdocAudit — boilerplate detection", () => {
  it("flags '@returns The result.'", async () => {
    const src = [
      "/**",
      " * Computes.",
      " * @returns The result.",
      " */",
      "export function f(): number { return 1; }",
    ].join("\n");
    expect(await kinds(src)).toContain("boilerplate-returns");
  });

  it("flags '@param x - The x.' boilerplate", async () => {
    const src = [
      "/**",
      " * Computes.",
      " * @param x - The x.",
      " */",
      "export function f(x: number): void {}",
    ].join("\n");
    expect(await kinds(src)).toContain("boilerplate-param");
  });

  it("accepts substantive descriptions", async () => {
    const src = [
      "/**",
      " * Computes the division quota for a heya.",
      " * @param heyaId stable identifier used for roster lookup",
      " * @returns headcount cap after sponsor modifiers",
      " */",
      "export function f(heyaId: string): number { return 1; }",
    ].join("\n");
    expect(await scanJsdocIssues(src, "fixture.ts")).toEqual([]);
  });
});

describe("jsdocAudit — empty-jsdoc", () => {
  it("flags a completely empty doc block", async () => {
    const src = ["/** */", "export function f(): void {}"].join("\n");
    expect(await kinds(src)).toContain("empty-jsdoc");
  });

  it("does not flag docs with body text or tags", async () => {
    const src = ["/**", " * Has content.", " */", "export function f(): void {}"].join("\n");
    expect(await kinds(src)).not.toContain("empty-jsdoc");
  });
});

describe("jsdocAudit — issue shape", () => {
  it("reports file, line, kind, detail on every issue", async () => {
    const src = [
      "/**",
      " * @param wrong bad",
      " */",
      "export function f(real: string): void {}",
    ].join("\n");
    const [issue] = await scanJsdocIssues(src, "fixture.ts");
    expect(issue.file).toBe("fixture.ts");
    expect(typeof issue.line).toBe("number");
    expect(issue.line).toBeGreaterThan(0);
    expect(issue.kind).toBe("param-mismatch");
    expect(typeof issue.detail).toBe("string");
  });
});
