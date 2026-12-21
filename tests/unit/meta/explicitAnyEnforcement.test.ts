import { describe, expect, it } from "vitest";
import { ESLint } from "eslint";
import { join } from "node:path";

/**
 * Phase 6A contract: @typescript-eslint/no-explicit-any must FIRE on inline
 * explicit-any inside test fixtures — the historical blanket exemption for
 * `*.test.*` files is removed because the type-erasure closeout already
 * drove real usage to zero — and must NOT false-fire on the approved
 * centralized boundary helpers (malformedInput & co.), which are how tests
 * honestly lie at external seams.
 *
 * Measured cost: one in-process ESLint construction plus two tiny lintText
 * calls — no subprocess, no full-repo scan.
 */

const ROOT = join(import.meta.dirname, "..", "..", "..");

async function lintSnippet(code: string, filePath: string) {
  const eslint = new ESLint({ cwd: ROOT });
  const results = await eslint.lintText(code, { filePath: join(ROOT, filePath) });
  return results[0].messages.filter((m) => m.ruleId === "@typescript-eslint/no-explicit-any");
}

describe("no-explicit-any enforcement on test files", () => {
  it("fires on inline explicit any inside a test file", async () => {
    const messages = await lintSnippet(
      `const fixture = {} as any;\nexport const x = fixture;\n`,
      "tests/unit/meta/__fixtures__/anyProbe.test.ts",
    );
    expect(messages.length).toBeGreaterThan(0);
  });

  it("fires on typed-any annotations in test files", async () => {
    const messages = await lintSnippet(
      `function probe(param: any): any { return param; }\nexport const x = probe;\n`,
      "tests/unit/meta/__fixtures__/anyProbe.test.ts",
    );
    expect(messages.length).toBeGreaterThan(0);
  });

  it("does not fire on centralized boundary helpers or clean fixture code", async () => {
    const messages = await lintSnippet(
      `import { malformedInput } from "@tests/helpers/utils/malformedInput";\n` +
        `const worker = malformedInput<Worker>({ postMessage: () => {} }, "test seam");\n` +
        `export const x = worker;\n`,
      "tests/unit/meta/__fixtures__/cleanProbe.test.ts",
    );
    expect(messages).toEqual([]);
  });

  it("still fires inside production src files (rule was never exempt there)", async () => {
    const messages = await lintSnippet(
      `const value = {} as any;\nexport const x = value;\n`,
      "src/engine/core/__fixtures__/anyProbe.ts",
    );
    expect(messages.length).toBeGreaterThan(0);
  });
});
