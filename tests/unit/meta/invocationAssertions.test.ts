import { describe, expect, it } from "vitest";
import { extractInvocationAssertions } from "../../../scripts/audit/lib/invocationAssertions";

describe("invocationAssertions extractor fixtures", () => {
  it("reports file, line, matcher form, polarity, and callee expression", async () => {
    const report = await extractInvocationAssertions(
      `
      it("does not write on failure", async () => {
        expect(writeSpy).not.toHaveBeenCalled();
      });
      `,
      "tests/unit/example.test.ts",
    );

    expect(report.occurrences).toHaveLength(1);
    const occ = report.occurrences[0];
    expect(occ.file).toBe("tests/unit/example.test.ts");
    expect(occ.line).toBeGreaterThan(1);
    expect(occ.matcher).toBe("toHaveBeenCalled");
    expect(occ.negative).toBe(true);
    expect(occ.calleeText).toBe("writeSpy");
    expect(occ.testName).toBe("does not write on failure");
  });

  it("captures cardinality-only invocations distinctly from negative-bare", async () => {
    const report = await extractInvocationAssertions(
      `
      it("writes exactly twice", async () => {
        expect(writeSpy).toHaveBeenCalledTimes(2);
      });
      `,
      "tests/unit/example.test.ts",
    );

    expect(report.occurrences).toHaveLength(1);
    expect(report.occurrences[0].form).toBe("cardinality-only");
    const negative = await extractInvocationAssertions(
      `it("x", async () => { expect(s).not.toHaveBeenCalled(); });`,
      "tests/unit/example.test.ts",
    );
    expect(negative.occurrences[0].form).toBe("negative-bare");
  });

  it("extracts sibling assertions within the same logical test block only", async () => {
    const report = await extractInvocationAssertions(
      `
      it("first test", async () => {
        expect(writeSpy).not.toHaveBeenCalled();
        expect(state.funds).toBe(100);
        expect(otherSpy).toHaveBeenCalledWith("exact");
      });
      it("second test", async () => {
        expect(unrelatedSpy).toHaveBeenCalled();
      });
      `,
      "tests/unit/example.test.ts",
    );

    const occ = report.occurrences[0];
    expect(occ.siblingMatchers.length).toBe(2);
    const names = occ.siblingMatchers.map((s) => s.matcher);
    expect(names).toContain("toBe");
    expect(names).toContain("toHaveBeenCalledWith");
    expect(names).not.toContain("toHaveBeenCalled");
  });

  it("classifies companion evidence: exact-args, positive control, and wrong-target control", async () => {
    const withExactArgs = await extractInvocationAssertions(
      `
      it("writes exactly", async () => {
        expect(writeSpy).not.toHaveBeenCalled();
        expect(writeSpy).toHaveBeenCalledTimes(0);
        expect(readSpy).toHaveBeenCalledWith("exact-path");
      });
      `,
      "tests/unit/example.test.ts",
    );
    const occ = withExactArgs.occurrences[0];
    expect(occ.companions.positiveControl).toBe(true);

    const wrongTarget = await extractInvocationAssertions(
      `
      it("targets the right spy", async () => {
        expect(femaleSpy).not.toHaveBeenCalled();
        expect(maleSpy).toHaveBeenCalled();
      });
      `,
      "tests/unit/example.test.ts",
    );
    expect(wrongTarget.occurrences[0].companions.positiveControl).toBe(true);

    const alone = await extractInvocationAssertions(
      `
      it("bare negative", async () => {
        expect(writeSpy).not.toHaveBeenCalled();
      });
      `,
      "tests/unit/example.test.ts",
    );
    expect(alone.occurrences[0].companions.positiveControl).toBe(false);
    expect(alone.occurrences[0].companions.siblingAssertionCount).toBe(0);
  });

  it("detects state-diff companion evidence from non-mock sibling assertions", async () => {
    const report = await extractInvocationAssertions(
      `
      it("state unchanged on rejection", async () => {
        const result = dispatch(bad);
        expect(result).toBe(false);
        expect(world.funds).toBe(before);
        expect(writeSpy).not.toHaveBeenCalled();
      });
      `,
      "tests/unit/example.test.ts",
    );

    const occ = report.occurrences[0];
    expect(occ.companions.stateEvidence).toBe(true);
  });

  it("flags expect.any and expect.anything inside invocation assertion arguments", async () => {
    const report = await extractInvocationAssertions(
      `
      it("weak seam", async () => {
        expect(writeSpy).toHaveBeenCalledWith(expect.any(Object));
      });
      `,
      "tests/unit/example.test.ts",
    );

    expect(report.anyMatcherOccurrences).toHaveLength(1);
    expect(report.anyMatcherOccurrences[0].matcher).toBe("toHaveBeenCalledWith");
    expect(report.anyMatcherOccurrences[0].line).toBeGreaterThan(1);
  });

  it("records parameterized test structure for it.each enclosures", async () => {
    const report = await extractInvocationAssertions(
      `
      it.each(["a", "b"])("rejects %s", (bad) => {
        expect(writeSpy).not.toHaveBeenCalled();
      });
      `,
      "tests/unit/example.test.ts",
    );

    expect(report.occurrences[0].parameterized).toBe(true);
    expect(report.occurrences[0].testName).toContain("rejects");
  });

  it("does not report argument-checked invocations as weak occurrences", async () => {
    const report = await extractInvocationAssertions(
      `
      it("strong seam", async () => {
        expect(writeSpy).toHaveBeenCalledWith("exact", 42);
        expect(writeSpy).toHaveBeenCalledTimes(2);
      });
      `,
      "tests/unit/example.test.ts",
    );

    // only the cardinality one is a weak-form occurrence
    expect(report.occurrences).toHaveLength(1);
    expect(report.occurrences[0].matcher).toBe("toHaveBeenCalledTimes");
  });

  it("produces deterministic ordering across runs", async () => {
    const source = `
      it("b", async () => { expect(s2).not.toHaveBeenCalled(); });
      it("a", async () => { expect(s1).toHaveBeenCalledTimes(1); });
      `;
    const first = await extractInvocationAssertions(source, "tests/unit/example.test.ts");
    const second = await extractInvocationAssertions(source, "tests/unit/example.test.ts");
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });

  it("detects negative-control companion evidence for positive cardinality assertions", async () => {
    const report = await extractInvocationAssertions(
      `
      it("fires selectively", async () => {
        fire("Enter");
        expect(action).toHaveBeenCalledTimes(1);
        fire("Tab");
        expect(action).not.toHaveBeenCalledTimes(2);
        expect(otherSpy).not.toHaveBeenCalled();
      });
      `,
      "tests/unit/example.test.ts",
    );

    const occ = report.occurrences.find((o) => o.form === "cardinality-only");
    expect(occ!.companions.negativeControl).toBe(true);

    const bare = await extractInvocationAssertions(
      `it("x", async () => { expect(s).toHaveBeenCalledTimes(1); });`,
      "tests/unit/example.test.ts",
    );
    expect(bare.occurrences[0].companions.negativeControl).toBe(false);
  });
});
