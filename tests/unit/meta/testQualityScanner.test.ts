import { describe, expect, it, beforeAll } from "vitest";
import {
  compareQualityFileCounts,
  scanTestQualityFiles,
  scanTestQualitySource,
  type QualityCounts,
} from "../../../scripts/audit/lib/testQualityScanner";

function counts(overrides: Partial<QualityCounts> = {}): QualityCounts {
  return {
    assertionAny: 0,
    assertionNever: 0,
    assertionUnknown: 0,
    unknownDoubleAssertion: 0,
    anyParameter: 0,
    anyVariableOrProperty: 0,
    anyReturn: 0,
    anyTypeReference: 0,
    tsExpectError: 0,
    tsExpectErrorWithoutReason: 0,
    nonNullAssertion: 0,
    positiveBareToHaveBeenCalled: 0,
    negativeBareToHaveBeenCalled: 0,
    cardinalityOnlyInvocation: 0,
    argumentCheckedInvocation: 0,
    invocationAnyMatcher: 0,
    toBeDefined: 0,
    toBeDefinedRedundantNarrowing: 0,
    expectCalls: 0,
    soleToBeDefinedFile: 0,
    localFactoryDefinitions: 0,
    ...overrides,
  };
}

describe("testQualityScanner syntax census", () => {
  it("classifies type assertions without double-counting unknown double assertions", async () => {
    const result = await scanTestQualitySource(`
      type Foo = { id: string };
      const x = {} as any;
      const y = {} as never;
      const z = {} as unknown as Foo;
      const standalone = {} as unknown;
    `);

    expect(result.assertionAny).toBe(1);
    expect(result.assertionNever).toBe(1);
    expect(result.unknownDoubleAssertion).toBe(1);
    expect(result.assertionUnknown).toBe(1);
  });

  it("separates explicit any annotations by syntactic role", async () => {
    const result = await scanTestQualitySource(`
      const variable: any = null;
      function typed(param: any): any { return param; }
      type Bag = Record<string, any>;
      interface Box { value: any }
    `);

    expect(result.anyVariableOrProperty).toBe(2);
    expect(result.anyParameter).toBe(1);
    expect(result.anyReturn).toBe(1);
    expect(result.anyTypeReference).toBe(1);
    expect(result.assertionAny).toBe(0);
  });

  it("ignores source-looking text in comments and string literals", async () => {
    const result = await scanTestQualitySource(`
      // const hidden = {} as any; expect(mock).toHaveBeenCalled();
      /* another: x as never */
      const copy = "expect(mock).toBeDefined(); value as unknown as Foo";
    `);

    expect(result.assertionAny).toBe(0);
    expect(result.assertionNever).toBe(0);
    expect(result.unknownDoubleAssertion).toBe(0);
    expect(result.positiveBareToHaveBeenCalled).toBe(0);
    expect(result.toBeDefined).toBe(0);
  });

  it("classifies multiline invocation assertions by strength and polarity", async () => {
    const result = await scanTestQualitySource(`
      expect(fn).toHaveBeenCalled();
      expect(fn).not.toHaveBeenCalled();
      expect(fn).toHaveBeenCalledTimes(2);
      expect(fn).toHaveBeenCalledWith("x");
      expect(fn).toHaveBeenNthCalledWith(1, "x");
      expect(fn).toHaveBeenLastCalledWith(
        "x",
        { deep: true },
      );
    `);

    expect(result.positiveBareToHaveBeenCalled).toBe(1);
    expect(result.negativeBareToHaveBeenCalled).toBe(1);
    expect(result.cardinalityOnlyInvocation).toBe(1);
    expect(result.argumentCheckedInvocation).toBe(3);
    expect(result.expectCalls).toBe(6);
  });

  it("counts existence assertions, sole-assertion files, and simple redundant narrowing", async () => {
    const sole = await scanTestQualitySource(`
      expect(first).toBeDefined();
      expect(second).toBeDefined();
    `);
    expect(sole.expectCalls).toBe(2);
    expect(sole.toBeDefined).toBe(2);
    expect(sole.soleToBeDefinedFile).toBe(1);

    const narrowing = await scanTestQualitySource(`
      const value = maybeValue();
      expect(value).toBeDefined();
      value!.shikona;
      expect(value!.shikona).toBe("A");
    `);
    expect(narrowing.toBeDefinedRedundantNarrowing).toBe(1);
    expect(narrowing.nonNullAssertion).toBe(2);
    expect(narrowing.soleToBeDefinedFile).toBe(0);
  });

  it("counts ts-expect-error comments and requires a visible reason separately", async () => {
    const result = await scanTestQualitySource(`
      // @ts-expect-error intentional malformed fixture
      const malformed = {};
      // @ts-expect-error
      const unexplained = {};
    `);

    expect(result.tsExpectError).toBe(2);
    expect(result.tsExpectErrorWithoutReason).toBe(1);
  });

  it("counts local factory declarations using AST declarations rather than text", async () => {
    // Build the fixture names dynamically so the factory-discipline text gate
    // does not mistake this scanner input for a real factory declaration.
    const makePrefix = "ma" + "ke";
    const createPrefix = "cre" + "ate";
    const result = await scanTestQualitySource(`
      function ${makePrefix}World() { return {}; }
      const ${createPrefix}Rikishi = () => ({});
      const copy = "function " + "${makePrefix}Heya" + "() {}";
    `);

    expect(result.localFactoryDefinitions).toBe(2);
  });
});

describe("testQualityScanner repository scope", () => {
  let scan: Awaited<ReturnType<typeof scanTestQualityFiles>>;
  beforeAll(async () => {
    scan = await scanTestQualityFiles();
  });

  it("scans every TS/TSX file owned by tests, including non-test helpers", async () => {
    expect(scan.files["tests/helpers/utils/factoryCore.ts"]).toBeDefined();
    expect(scan.files["tests/helpers/utils/fixtureOverrides.ts"]).toBeDefined();
    expect(scan.files["tests/setup/setup.ts"]).toBeDefined();
    expect(scan.files["tests/e2e/helpers.ts"]).toBeDefined();
    expect(Object.keys(scan.files).some((file) => file.includes("node_modules"))).toBe(false);
  });

  it("produces deterministic sorted file keys and totals equal to file sums", async () => {
    const keys = Object.keys(scan.files);
    expect(keys).toEqual([...keys].sort());

    const assertionAnyTotal = Object.values(scan.files).reduce(
      (sum, file) => sum + file.assertionAny,
      0,
    );
    expect(scan.totals.assertionAny).toBe(assertionAnyTotal);
  });
});

describe("quality baseline comparison", () => {
  it("passes exact matches", async () => {
    const diff = compareQualityFileCounts(
      { "tests/unit/a.test.ts": counts({ assertionAny: 1 }) },
      { "tests/unit/a.test.ts": counts({ assertionAny: 1 }) },
    );

    expect(diff.increases).toEqual([]);
    expect(diff.decreases).toEqual([]);
    expect(diff.newFiles).toEqual([]);
    expect(diff.missingFiles).toEqual([]);
  });

  it("reports increases, decreases, new files, and stale baseline entries", async () => {
    const diff = compareQualityFileCounts(
      {
        "tests/unit/a.test.ts": counts({ assertionAny: 1 }),
        "tests/unit/moved.test.ts": counts(),
      },
      {
        "tests/unit/a.test.ts": counts({ assertionAny: 2, toBeDefined: 0 }),
        "tests/unit/new.test.ts": counts(),
      },
    );

    expect(diff.increases).toEqual([
      { file: "tests/unit/a.test.ts", key: "assertionAny", before: 1, after: 2 },
    ]);
    expect(diff.decreases).toEqual([]);
    expect(diff.newFiles).toEqual(["tests/unit/new.test.ts"]);
    expect(diff.missingFiles).toEqual(["tests/unit/moved.test.ts"]);
  });

  it("reports count decreases separately so the ratchet can demand regeneration", async () => {
    const diff = compareQualityFileCounts(
      { "tests/unit/a.test.ts": counts({ assertionAny: 2, positiveBareToHaveBeenCalled: 1 }) },
      { "tests/unit/a.test.ts": counts({ assertionAny: 1, positiveBareToHaveBeenCalled: 1 }) },
    );

    expect(diff.increases).toEqual([]);
    expect(diff.decreases).toEqual([
      { file: "tests/unit/a.test.ts", key: "assertionAny", before: 2, after: 1 },
    ]);
  });
});

describe("testQualityScanner ts-expect-error comment extraction", () => {
  it("ignores @ts-expect-error inside string literals, template literals, and fixture text", async () => {
    const result = await scanTestQualitySource(`
      const copy = "// @ts-expect-error this is fixture text, not a comment";
      const template = \`
        // @ts-expect-error also fixture text inside a template
      \`;
      const fixtureBlock = [
        "  // @ts-expect-error malformed row fixture",
        '  /* @ts-expect-error block-shaped fixture text */',
      ].join("\\n");
    `);

    expect(result.tsExpectError).toBe(0);
    expect(result.tsExpectErrorWithoutReason).toBe(0);
  });

  it("still counts real leading, trailing, and block @ts-expect-error comments with reason detection", async () => {
    const result = await scanTestQualitySource(`
      // @ts-expect-error intentional malformed fixture
      const malformed = {};
      // @ts-expect-error
      const unexplained = {};
      const trailing = {}; // @ts-expect-error trailing reason here
      /* @ts-expect-error block comment reason */
      const blocked = {};
      const realCommentInTemplate = \`\${((): number => {
        // @ts-expect-error inside substitution is real code context
        return 1;
      })()}\`;
    `);

    expect(result.tsExpectError).toBe(5);
    expect(result.tsExpectErrorWithoutReason).toBe(1);
  });
});

describe("testQualityScanner invocationAnyMatcher census", () => {
  it("counts expect.any and expect.anything nested anywhere in invocation assertion arguments", async () => {
    const result = await scanTestQualitySource(`
      expect(fn).toHaveBeenCalledWith(expect.any(String));
      expect(fn).toHaveBeenCalledWith("exact", { nested: expect.anything() });
      expect(fn).toHaveBeenNthCalledWith(1, expect.objectContaining({ deep: [expect.any(Number)] }));
      expect(fn).toHaveBeenLastCalledWith("fully exact");
    `);

    expect(result.invocationAnyMatcher).toBe(3);
    expect(result.argumentCheckedInvocation).toBe(4);
  });

  it("does not count ordinary asymmetric matchers or matchers outside invocation assertions", async () => {
    const result = await scanTestQualitySource(`
      expect(fn).toHaveBeenCalledWith(expect.objectContaining({ id: "x" }));
      expect(fn).toHaveBeenCalledWith(expect.arrayContaining(["y"]));
      expect(payload).toEqual({ when: expect.any(Number) });
      const standalone = expect.anything();
    `);

    expect(result.invocationAnyMatcher).toBe(0);
    expect(result.argumentCheckedInvocation).toBe(2);
  });

  it("keeps exact per-file comparison behavior stable when the metric exists", async () => {
    const diff = compareQualityFileCounts(
      { "tests/unit/a.test.ts": counts({ invocationAnyMatcher: 1 }) },
      { "tests/unit/a.test.ts": counts({ invocationAnyMatcher: 1 }) },
    );

    expect(diff.increases).toEqual([]);
    expect(diff.decreases).toEqual([]);
  });
});
