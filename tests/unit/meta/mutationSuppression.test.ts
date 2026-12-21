import { describe, expect, it } from "vitest";
import { scanSuppressions } from "../../../scripts/audit/lib/mutationSuppression";

describe("mutationSuppression fixtures", () => {
  it("accepts a valid inline disable with mutator name and reason", () => {
    const result = scanSuppressions(
      `// stryker-disable-next-line ArithmeticOperator : equivalent — adding zero preserves ordering\nconst x = a + 0;`,
      "src/engine/tick/tickDaily.ts",
    );
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].mutatorNames).toContain("ArithmeticOperator");
    expect(result.entries[0].reason).toContain("equivalent");
    expect(result.errors).toEqual([]);
  });

  it("rejects inline disables without a reason", () => {
    const result = scanSuppressions(
      `// stryker-disable-next-line ArithmeticOperator\nconst x = a + 0;`,
      "src/engine/tick/tickDaily.ts",
    );
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0]).toMatch(/reason/i);
  });

  it("rejects unknown mutator names", () => {
    const result = scanSuppressions(
      `// stryker-disable-next-line NotARealMutator : some reason\nconst x = 1;`,
      "src/engine/tick/tickDaily.ts",
    );
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0]).toMatch(/unknown mutator/i);
  });

  it("recognizes block disable/restore forms", () => {
    const result = scanSuppressions(
      `// stryker-disable ArithmeticOperator : equivalent — commutative here\nconst x = a + b;\n// stryker-restore ArithmeticOperator`,
      "src/engine/tick/tickDaily.ts",
    );
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].form).toBe("block");
    expect(result.errors).toEqual([]);
  });

  it("flags unclosed block disables (file-wide unexplained suppression)", () => {
    const result = scanSuppressions(
      `// stryker-disable ArithmeticOperator : some reason\nconst x = a + b;\nconst y = c + d;`,
      "src/engine/tick/tickDaily.ts",
    );
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0]).toMatch(/unclosed|restore/i);
  });

  it("flags restore without matching disable", () => {
    const result = scanSuppressions(
      `// stryker-restore ArithmeticOperator`,
      "src/engine/tick/tickDaily.ts",
    );
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it("reports the line number for gate cross-referencing", () => {
    const result = scanSuppressions(
      `const a = 1;\n// stryker-disable-next-line EqualityOperator : equivalent — strictness immaterial\nconst x = a == b;`,
      "src/engine/tick/tickDaily.ts",
    );
    // next-line form targets the FOLLOWING line (line 3)
    expect(result.entries[0].line).toBe(3);
  });
});
