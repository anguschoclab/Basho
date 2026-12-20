import { describe, it, expect } from "vitest";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import { deepMerge, mergeEntityPatch, setNestedField } from "@/engine/utils/objectMerge";

describe("objectMerge", () => {
  describe("deepMerge", () => {
    it("merges flat objects", () => {
      const target = { a: 1, b: 2 };
      const source = { b: 3, c: 4 };
      expect(deepMerge(target, source)).toEqual({ a: 1, b: 3, c: 4 });
    });

    it("deep merges nested objects", () => {
      const target = { a: { x: 1, y: 2 } };
      const source = { a: { y: 3, z: 4 } };
      expect(deepMerge(target, source)).toEqual({ a: { x: 1, y: 3, z: 4 } });
    });

    it("does not mutate target", () => {
      const target = { a: { x: 1 } };
      const source = { a: { y: 2 } };
      deepMerge(target, source);
      expect(target).toEqual({ a: { x: 1 } });
    });

    it("replaces arrays, not merges them", () => {
      const target = { arr: [1, 2, 3] };
      const source = { arr: [4, 5] };
      expect(deepMerge(target, source)).toEqual({ arr: [4, 5] });
    });

    it("returns source when target is not an object", () => {
      expect(
        deepMerge(malformedInput<Record<string, unknown>>(null, "defensive null-target path is pinned behavior"), { a: 1 })
      ).toEqual({ a: 1 });
    });

    it("returns source when source is not an object", () => {
      expect(
        deepMerge({ a: 1 }, malformedInput<Record<string, unknown>>(null, "defensive null-source path is pinned behavior"))
      ).toEqual(null);
    });

    it("handles deeply nested structures", () => {
      const target = { a: { b: { c: { d: 1 } } } };
      const source = { a: { b: { c: { e: 2 } } } };
      expect(deepMerge(target, source)).toEqual({ a: { b: { c: { d: 1, e: 2 } } } });
    });

    it("overwrites primitive with object", () => {
      const target = { a: 1 };
      const source = { a: { b: 2 } };
      expect(deepMerge(target, source)).toEqual({ a: { b: 2 } });
    });

    // ── Batch-composition hardening pins (Wave: §3 defect-class extinction) ──
    // deepMerge backs cross-impact entity composition. Non-plain objects must
    // REPLACE, never recurse — the naive object check corrupts them:
    // `{...map}` spreads a Map into `{}` because entries are not own enumerable
    // properties. basho.standings and runtime.preBashoAssessment carry nested
    // Maps reachable through segment channels, so this guard is load-bearing.

    it("replaces Maps wholesale instead of corrupting them into empty plain objects", () => {
      const target = { standings: new Map([["r1", { wins: 3 }]]) };
      const source = { standings: new Map([["r2", { wins: 5 }]]) };
      const merged = deepMerge(target, source) as { standings: Map<string, { wins: number }> };
      expect(merged.standings).toBeInstanceOf(Map);
      expect(merged.standings.get("r2")).toEqual({ wins: 5 });
      // Replacement, not union — the target's entries do not survive.
      expect(merged.standings.has("r1")).toBe(false);
    });

    it("installs a Map when only the source carries one", () => {
      const target = { a: 1 };
      const source = { pool: new Map([["x", 1]]) };
      const merged = deepMerge(target, source) as { pool: Map<string, number> };
      expect(merged.pool).toBeInstanceOf(Map);
      expect(merged.pool.get("x")).toBe(1);
    });

    it("replaces a Map with a plain object when the source carries one", () => {
      const target = { field: new Map([["x", 1]]) };
      const source = { field: { y: 2 } };
      const merged = deepMerge(target, source) as { field: unknown };
      expect(merged.field).toEqual({ y: 2 });
      expect(merged.field).not.toBeInstanceOf(Map);
    });

    it("replaces Sets wholesale", () => {
      const target = { ids: new Set(["a", "b"]) };
      const source = { ids: new Set(["c"]) };
      const merged = deepMerge(target, source) as { ids: Set<string> };
      expect(merged.ids).toBeInstanceOf(Set);
      expect([...merged.ids]).toEqual(["c"]);
    });

    it("replaces class instances wholesale instead of spreading them into plain objects", () => {
      class Fixture {
        constructor(public n: number) {}
        double() {
          return this.n * 2;
        }
      }
      const target = { rng: new Fixture(2) };
      const source = { rng: new Fixture(5) };
      const merged = deepMerge(target, source) as { rng: Fixture };
      expect(merged.rng).toBeInstanceOf(Fixture);
      expect(merged.rng.double()).toBe(10);
    });

    it("undefined source values overwrite — the explicit-clearing idiom", () => {
      const target = { a: 1, b: { c: 2 } };
      const source = { b: undefined };
      expect(deepMerge(target, source)).toEqual({ a: 1, b: undefined });
    });

    it("recursion is confined to plain objects — objects with null prototype still merge", () => {
      const nestedTarget = Object.create(null) as Record<string, number>;
      nestedTarget.x = 1;
      const target = { a: nestedTarget };
      const source = { a: { y: 2 } };
      expect(deepMerge(target, source)).toEqual({ a: { x: 1, y: 2 } });
    });
  });

  describe("mergeEntityPatch", () => {
    it("applies a typed deep partial while preserving the concrete entity type", () => {
      interface Entity {
        stats: { power: number; speed: number };
        nested: { record: Record<string, { wins: number; losses: number }> };
      }
      const base: Entity = {
        stats: { power: 50, speed: 50 },
        nested: { record: { opponent: { wins: 1, losses: 2 } } },
      };

      const merged = mergeEntityPatch<Entity>(base, {
        stats: { power: 80 },
        nested: { record: { opponent: { wins: 2 } } },
      });

      expect(merged).toEqual({
        stats: { power: 80, speed: 50 },
        nested: { record: { opponent: { wins: 2, losses: 2 } } },
      });
      expect(base.stats.power).toBe(50);
    });
  });

  describe("setNestedField", () => {
    it("sets a top-level field", () => {
      const obj = { a: 1 };
      expect(setNestedField(obj, "b", 2)).toEqual({ a: 1, b: 2 });
    });

    it("sets a nested field", () => {
      const obj = { a: { b: 1 } };
      expect(setNestedField(obj, "a.c", 2)).toEqual({ a: { b: 1, c: 2 } });
    });

    it("sets a deeply nested field", () => {
      const obj = { a: { b: { c: 1 } } };
      expect(setNestedField(obj, "a.b.d", 2)).toEqual({ a: { b: { c: 1, d: 2 } } });
    });

    it("creates intermediate objects when missing", () => {
      const obj = {};
      expect(setNestedField(obj, "a.b.c", 1)).toEqual({ a: { b: { c: 1 } } });
    });

    it("does not mutate input", () => {
      const obj = { a: { b: 1 } };
      setNestedField(obj, "a.c", 2);
      expect(obj).toEqual({ a: { b: 1 } });
    });

    it("overwrites existing nested value", () => {
      const obj = { a: { b: 1 } };
      expect(setNestedField(obj, "a.b", 2)).toEqual({ a: { b: 2 } });
    });
  });
});
