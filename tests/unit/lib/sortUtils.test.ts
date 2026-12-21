import { describe, it, expect } from "vitest";
import { compareBy } from "@/lib/sortUtils";

interface TestRow {
  name: string;
  age: number;
  score?: number;
}

const rows: TestRow[] = [
  { name: "Charlie", age: 30, score: 85 },
  { name: "Alice", age: 25, score: 92 },
  { name: "Bob", age: 35, score: undefined },
];

describe("compareBy", () => {
  it("sorts strings ascending", () => {
    const sorted = [...rows].sort((a, b) => compareBy(a, b, (r) => r.name, "asc"));
    expect(sorted[0].name).toBe("Alice");
    expect(sorted[1].name).toBe("Bob");
    expect(sorted[2].name).toBe("Charlie");
  });

  it("sorts strings descending", () => {
    const sorted = [...rows].sort((a, b) => compareBy(a, b, (r) => r.name, "desc"));
    expect(sorted[0].name).toBe("Charlie");
    expect(sorted[2].name).toBe("Alice");
  });

  it("sorts numbers ascending", () => {
    const sorted = [...rows].sort((a, b) => compareBy(a, b, (r) => r.age, "asc"));
    expect(sorted[0].age).toBe(25);
    expect(sorted[1].age).toBe(30);
    expect(sorted[2].age).toBe(35);
  });

  it("sorts numbers descending", () => {
    const sorted = [...rows].sort((a, b) => compareBy(a, b, (r) => r.age, "desc"));
    expect(sorted[0].age).toBe(35);
    expect(sorted[2].age).toBe(25);
  });

  it("treats undefined as last in ascending order", () => {
    const sorted = [...rows].sort((a, b) => compareBy(a, b, (r) => r.score, "asc"));
    expect(sorted[0].score).toBe(85);
    expect(sorted[1].score).toBe(92);
    expect(sorted[2].score).toBeUndefined();
  });

  it("treats undefined as last in descending order", () => {
    const sorted = [...rows].sort((a, b) => compareBy(a, b, (r) => r.score, "desc"));
    expect(sorted[0].score).toBe(92);
    expect(sorted[1].score).toBe(85);
    expect(sorted[2].score).toBeUndefined();
  });

  it("returns 0 for equal values", () => {
    const a: TestRow = { name: "Alice", age: 25, score: 90 };
    const b: TestRow = { name: "Bob", age: 25, score: 80 };
    expect(compareBy(a, b, (r) => r.age, "asc")).toBe(0);
  });

  it("preserves relative order of equal elements (stable)", () => {
    const data = [
      { name: "A", age: 10 },
      { name: "B", age: 10 },
      { name: "C", age: 10 },
    ];
    const sorted = [...data].sort((a, b) => compareBy(a, b, (r) => r.age, "asc"));
    expect(sorted.map((r) => r.name)).toEqual(["A", "B", "C"]);
  });

  // Direct comparator-sign pinning — mutation-testing remediation. Sort-level
  // integration cannot pin these: V8's sort never invokes the comparator for
  // every pair orientation, so sign/polarity mutants in the undefined-handling
  // branches survived despite the undefined-last sort tests above. These
  // unit-level assertions pin exact return values per orientation.
  describe("direct comparator contract (mutation remediation)", () => {
    const defined: TestRow = { name: "A", age: 25, score: 90 };
    const undef: TestRow = { name: "B", age: 30, score: undefined };

    it("undefined-first operand sorts after defined (positive)", () => {
      expect(compareBy(undef, defined, (r) => r.score, "asc")).toBe(1);
      expect(compareBy(undef, defined, (r) => r.score, "desc")).toBe(1);
    });

    it("undefined-second operand sorts after defined (negative)", () => {
      expect(compareBy(defined, undef, (r) => r.score, "asc")).toBe(-1);
      expect(compareBy(defined, undef, (r) => r.score, "desc")).toBe(-1);
    });

    it("both undefined compares equal regardless of direction", () => {
      expect(compareBy(undef, { ...undef }, (r) => r.score, "asc")).toBe(0);
      expect(compareBy(undef, { ...undef }, (r) => r.score, "desc")).toBe(0);
    });

    it("defined comparisons flip sign with direction exactly", () => {
      const low: TestRow = { name: "L", age: 20, score: 80 };
      const high: TestRow = { name: "H", age: 40, score: 95 };
      expect(compareBy(low, high, (r) => r.score, "asc")).toBe(-1);
      expect(compareBy(low, high, (r) => r.score, "desc")).toBe(1);
      expect(compareBy(high, low, (r) => r.score, "asc")).toBe(1);
      expect(compareBy(high, low, (r) => r.score, "desc")).toBe(-1);
    });
  });
});
