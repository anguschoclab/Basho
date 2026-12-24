import { describe, expect, it } from "vitest";
import {
  evaluateMutationGate,
  type MutationReportFile,
  type GateDiff,
} from "../../../scripts/audit/lib/mutationGate";

interface MutantSpec {
  id?: string;
  status?: string;
  line?: number;
  mutatorName?: string;
}

function reportWith(mutants: MutantSpec[]): Record<string, MutationReportFile> {
  return {
    "src/engine/tick/tickDaily.ts": {
      mutants: mutants.map((m, i) => ({
        id: m.id ?? `m${i}`,
        status: m.status ?? "Survived",
        mutatorName: m.mutatorName ?? "ArithmeticOperator",
        location: { start: { line: m.line ?? 10, column: 0 }, end: { line: m.line ?? 10, column: 5 } },
      })),
    },
  };
}

const diffTickLines = (lines: number[]): GateDiff => ({
  changedLinesByFile: { "src/engine/tick/tickDaily.ts": lines },
});

describe("mutationGate fixtures", () => {
  it("unignored Survived mutants in changed critical lines fail the gate", () => {
    const result = evaluateMutationGate({
      report: reportWith([{ status: "Survived", line: 10 }]),
      diff: diffTickLines([10]),
      ignores: {},
    });
    expect(result.verdict).toBe("fail");
    expect(result.failures[0]).toContain("Survived");
  });

  it("unignored NoCoverage mutants in changed critical lines fail the gate", () => {
    const result = evaluateMutationGate({
      report: reportWith([{ status: "NoCoverage", line: 10 }]),
      diff: diffTickLines([10]),
      ignores: {},
    });
    expect(result.verdict).toBe("fail");
    expect(result.failures[0]).toContain("NoCoverage");
  });

  it("killed and timeout mutants pass the gate", () => {
    const result = evaluateMutationGate({
      report: reportWith([
        { status: "Killed", line: 10 },
        { status: "Timeout", line: 11, id: "m1b" },
      ]),
      diff: diffTickLines([10, 11]),
      ignores: {},
    });
    expect(result.verdict).toBe("pass");
  });

  it("validly ignored mutants do not count as survivors", () => {
    const result = evaluateMutationGate({
      report: reportWith([{ status: "Survived", line: 10, id: "m0", mutatorName: "ArithmeticOperator" }]),
      diff: diffTickLines([10]),
      ignores: {
        "src/engine/tick/tickDaily.ts": [
          { mutatorName: "ArithmeticOperator", line: 10, reason: "equivalent: x+0 identity is invariant-preserving here" },
        ],
      },
    });
    expect(result.verdict).toBe("pass");
  });

  it("ignored mutants without a reason fail suppression-quality validation", () => {
    const result = evaluateMutationGate({
      report: reportWith([{ status: "Survived", line: 10, id: "m0", mutatorName: "ArithmeticOperator" }]),
      diff: diffTickLines([10]),
      ignores: {
        "src/engine/tick/tickDaily.ts": [
          { mutatorName: "ArithmeticOperator", line: 10 },
        ],
      },
    });
    expect(result.verdict).toBe("fail");
    expect(result.failures.join(" ")).toMatch(/reason/i);
  });

  it("survivors outside the changed lines do not fail the incremental gate", () => {
    const result = evaluateMutationGate({
      report: reportWith([{ status: "Survived", line: 90 }]),
      diff: diffTickLines([10]),
      ignores: {},
    });
    expect(result.verdict).toBe("pass");
  });

  it("missing incremental baseline starts observe-only, not false-red", () => {
    const result = evaluateMutationGate({
      report: reportWith([{ status: "Survived", line: 10 }]),
      diff: diffTickLines([10]),
      ignores: {},
      incrementalBaselinePresent: false,
    });
    expect(result.verdict).toBe("observe");
    expect(result.failures).toEqual([]);
  });

  it("empty in-scope diff skips with an explicit artifact rather than vacuously passing", () => {
    const result = evaluateMutationGate({
      report: reportWith([{ status: "Survived", line: 10 }]),
      diff: { changedLinesByFile: {} },
      ignores: {},
    });
    expect(result.verdict).toBe("skip");
    expect(result.skipReason).toBeTruthy();
  });

  it("unknown statuses fail loudly", () => {
    const result = evaluateMutationGate({
      report: reportWith([{ status: "Exploded", line: 10 }]),
      diff: diffTickLines([10]),
      ignores: {},
    });
    expect(result.verdict).toBe("error");
    expect(result.failures.join(" ")).toMatch(/unknown status/i);
  });

  it("Pending mutants fail loudly (incomplete run never passes silently)", () => {
    const result = evaluateMutationGate({
      report: reportWith([{ status: "Pending", line: 10 }]),
      diff: diffTickLines([10]),
      ignores: {},
    });
    expect(result.verdict).toBe("error");
  });

  it("RuntimeError fails closed", () => {
    const result = evaluateMutationGate({
      report: reportWith([{ status: "RuntimeError", line: 10 }]),
      diff: diffTickLines([10]),
      ignores: {},
    });
    expect(result.verdict).toBe("fail");
  });

  it("CompileError is counted but excluded from test-gap failure when checker mode is enabled", () => {
    const result = evaluateMutationGate({
      report: reportWith([{ status: "CompileError", line: 10 }]),
      diff: diffTickLines([10]),
      ignores: {},
      checkerMode: true,
    });
    expect(result.verdict).toBe("pass");
    expect(result.compileErrorCount).toBe(1);
  });

  it("CompileError fails closed when checker mode is disabled", () => {
    const result = evaluateMutationGate({
      report: reportWith([{ status: "CompileError", line: 10 }]),
      diff: diffTickLines([10]),
      ignores: {},
      checkerMode: false,
    });
    expect(result.verdict).toBe("fail");
  });
});

describe("mutationGate mutator-class filtering", () => {
  it("Survived StringLiteral mutants in changed lines do not block the gate", () => {
    // Measured design (docs/audit/mutation-testing-spike.md): 29% of worker-
    // shard survivors were StringLiteral/ObjectLiteral noise in wiring-shaped
    // payload assembly — bard owns wording. These classes are observe-only.
    const result = evaluateMutationGate({
      report: reportWith([{ status: "Survived", line: 10, mutatorName: "StringLiteral" }]),
      diff: diffTickLines([10]),
      ignores: {},
    });
    expect(result.verdict).toBe("pass");
    expect(result.failures).toEqual([]);
  });

  it.each([
    "ConditionalExpression",
    "LogicalOperator",
    "EqualityOperator",
    "ArithmeticOperator",
    "BlockStatement",
  ])("Survived %s mutants in changed lines DO block the gate", (mutatorName) => {
    const result = evaluateMutationGate({
      report: reportWith([{ status: "Survived", line: 10, mutatorName }]),
      diff: diffTickLines([10]),
      ignores: {},
    });
    expect(result.verdict).toBe("fail");
    expect(result.failures[0]).toContain(mutatorName);
  });

  it.each(["ObjectLiteral", "ArrowFunction", "BooleanLiteral", "StringLiteral"])(
    "Survived %s mutants are non-blocking but still counted and printed",
    (mutatorName) => {
      const result = evaluateMutationGate({
        report: reportWith([{ status: "Survived", line: 10, mutatorName }]),
        diff: diffTickLines([10]),
        ignores: {},
      });
      expect(result.verdict).toBe("pass");
      // Visibility is not suppression — the noise class stays measurable.
      expect(result.nonBlocking.length).toBeGreaterThan(0);
      expect(result.nonBlocking.join(" ")).toContain(mutatorName);
    }
  );

  it("NoCoverage mutants of non-blocking classes are non-blocking", () => {
    const result = evaluateMutationGate({
      report: reportWith([{ status: "NoCoverage", line: 10, mutatorName: "StringLiteral" }]),
      diff: diffTickLines([10]),
      ignores: {},
    });
    expect(result.verdict).toBe("pass");
  });

  it("mixed blocking and non-blocking mutants produce the union verdict", () => {
    const result = evaluateMutationGate({
      report: reportWith([
        { status: "Survived", line: 10, mutatorName: "StringLiteral" },
        { status: "Survived", line: 11, mutatorName: "ConditionalExpression", id: "m1x" },
      ]),
      diff: diffTickLines([10, 11]),
      ignores: {},
    });
    expect(result.verdict).toBe("fail");
    // Exactly the blocking-class failure — the noise class does not appear
    // in the blocking channel.
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]).toContain("ConditionalExpression");
    expect(result.nonBlocking.join(" ")).toContain("StringLiteral");
  });

  it("reasonless-ignore suppression validation still fails regardless of mutator class", () => {
    const result = evaluateMutationGate({
      report: reportWith([{ status: "Survived", line: 10, mutatorName: "StringLiteral" }]),
      diff: diffTickLines([10]),
      ignores: {
        "src/engine/tick/tickDaily.ts": [{ mutatorName: "StringLiteral", line: 10 }],
      },
    });
    expect(result.verdict).toBe("fail");
    expect(result.failures.join(" ")).toMatch(/reason/i);
  });

  it("non-blocking mutants outside changed lines are not reported at all", () => {
    const result = evaluateMutationGate({
      report: reportWith([{ status: "Survived", line: 90, mutatorName: "StringLiteral" }]),
      diff: diffTickLines([10]),
      ignores: {},
    });
    expect(result.verdict).toBe("pass");
    expect(result.nonBlocking).toEqual([]);
  });

  it("RuntimeError fails closed even for non-blocking mutator classes", () => {
    const result = evaluateMutationGate({
      report: reportWith([{ status: "RuntimeError", line: 10, mutatorName: "StringLiteral" }]),
      diff: diffTickLines([10]),
      ignores: {},
    });
    expect(result.verdict).toBe("fail");
  });
});
