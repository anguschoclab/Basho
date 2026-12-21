import { describe, expect, it } from "vitest";
import {
  classifyOccurrence,
  mergeClassification,
  type ClassificationOverlay,
} from "../../../scripts/audit/lib/invocationClassification";
import type { InvocationOccurrence } from "../../../scripts/audit/lib/invocationAssertions";

function occurrence(overrides: Partial<InvocationOccurrence> = {}): InvocationOccurrence {
  return {
    file: "tests/unit/example.test.ts",
    line: 10,
    form: "negative-bare",
    matcher: "toHaveBeenCalled",
    negative: true,
    calleeText: "writeSpy",
    testName: "sample test",
    parameterized: false,
    siblingMatchers: [],
    companions: {
      positiveControl: false,
      negativeControl: false,
      stateEvidence: false,
      exactArgs: false,
      siblingAssertionCount: 0,
    },
    ...overrides,
  };
}

describe("invocationClassification fixtures", () => {
  it("mechanically classifies positive-control companions as companion-present", () => {
    const occ = occurrence({
      companions: { positiveControl: true, negativeControl: false, stateEvidence: false, exactArgs: false, siblingAssertionCount: 2 },
    });
    expect(classifyOccurrence(occ, {}).classification).toBe("companion-present");
  });

  it("mechanically classifies state-evidence companions as companion-present", () => {
    const occ = occurrence({
      companions: { positiveControl: false, negativeControl: false, stateEvidence: true, exactArgs: false, siblingAssertionCount: 1 },
    });
    expect(classifyOccurrence(occ, {}).classification).toBe("companion-present");
  });

  it("mechanically classifies exact-args companions as companion-present", () => {
    const occ = occurrence({
      companions: { positiveControl: false, negativeControl: false, stateEvidence: false, exactArgs: true, siblingAssertionCount: 1 },
    });
    expect(classifyOccurrence(occ, {}).classification).toBe("companion-present");
  });

  it("marks isolated occurrences review-needed without an overlay entry", () => {
    const result = classifyOccurrence(occurrence(), {});
    expect(result.classification).toBe("review-needed");
  });

  it("overlay entries override the mechanical classification with justification", () => {
    const overlay: ClassificationOverlay = {
      entries: {
        "tests/unit/example.test.ts::sample test::writeSpy": {
          classification: "legitimate-zero-arg-contract",
          justification: "preventDefault takes no arguments; wrong-target control present",
        },
      },
    };
    const result = classifyOccurrence(occurrence(), overlay);
    expect(result.classification).toBe("legitimate-zero-arg-contract");
    expect(result.justification).toContain("preventDefault");
  });

  it("keying is line-independent: file + testName + callee", () => {
    const key = "tests/unit/example.test.ts::sample test::writeSpy";
    const overlay: ClassificationOverlay = {
      entries: {
        [key]: { classification: "upgraded", justification: "now exact-args" },
      },
    };
    const moved = occurrence({ line: 999 });
    expect(classifyOccurrence(moved, overlay).classification).toBe("upgraded");
  });

  it("flags stale overlay entries whose occurrence no longer exists", () => {
    const overlay: ClassificationOverlay = {
      entries: {
        "tests/unit/gone.test.ts::deleted test::ghostSpy": {
          classification: "upgraded",
          justification: "was upgraded",
        },
      },
    };
    const merged = mergeClassification([], overlay);
    expect(merged.staleOverlayKeys).toEqual(["tests/unit/gone.test.ts::deleted test::ghostSpy"]);
  });

  it("legitimate classifications require a justification", () => {
    const overlay: ClassificationOverlay = {
      entries: {
        "tests/unit/example.test.ts::sample test::writeSpy": {
          classification: "legitimate-zero-arg-contract",
        },
      },
    };
    const merged = mergeClassification([occurrence()], overlay);
    expect(merged.errors.length).toBeGreaterThan(0);
    expect(merged.errors[0]).toContain("justification");
  });

  it("merge reports per-classification totals", () => {
    const occurrences = [
      occurrence({ calleeText: "a", companions: { positiveControl: true, negativeControl: false, stateEvidence: false, exactArgs: false, siblingAssertionCount: 1 } }),
      occurrence({ calleeText: "b" }),
    ];
    const overlay: ClassificationOverlay = {
      entries: {
        "tests/unit/example.test.ts::sample test::b": {
          classification: "legitimate-cardinality-contract",
          justification: "cache semantics are cardinality semantics",
        },
      },
    };
    const merged = mergeClassification(occurrences, overlay);
    expect(merged.totals["companion-present"]).toBe(1);
    expect(merged.totals["legitimate-cardinality-contract"]).toBe(1);
    expect(merged.totals["review-needed"] ?? 0).toBe(0);
  });
});
