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
