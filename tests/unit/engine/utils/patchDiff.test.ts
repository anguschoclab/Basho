import { describe, it, expect } from "vitest";

import { diffToPatch, deepContentEqual } from "@/engine/utils/patchDiff";

// Pure-algebra pins for the minimal-patch differ (D6 write-volume arc).
// The behavioral verifier of record is the byte-equivalence harness; these
// pin the edge-case algebra directly — undefined clears, array atomics,
// nested recursion — where in-vivo coverage is incidental.

describe("diffToPatch", () => {
  it("returns undefined for content-identical inputs", () => {
    const base = { a: 1, nested: { x: "s", arr: [1, 2] } };
    expect(diffToPatch({ a: 1, nested: { x: "s", arr: [1, 2] } }, base)).toBeUndefined();
  });

  it("returns undefined for the exact same reference", () => {
    const obj = { a: 1 };
    expect(diffToPatch(obj, obj)).toBeUndefined();
  });

  it("writes changed scalar leaves only, dropping unchanged siblings", () => {
    const patch = diffToPatch({ a: 1, b: 2, c: 3 }, { a: 1, b: 99, c: 3 });
    expect(patch).toEqual({ b: 2 });
  });

  it("recurses into nested plain objects with minimal leaf patches", () => {
    const patch = diffToPatch(
      { memory: { observations: [1], coreDirectives: ["x"], tick: 5 }, mood: "calm" },
      { memory: { observations: [1], coreDirectives: ["x"], tick: 4 }, mood: "calm" }
    );
    expect(patch).toEqual({ memory: { tick: 5 } });
  });

  it("treats arrays as wholesale-replace atoms — content-equal fresh arrays skip", () => {
    // Rebuild pipelines mint fresh array references for identical content;
    // content comparison must skip them despite reference inequality.
    expect(diffToPatch({ arr: [1, 2, 3] }, { arr: [1, 2, 3] })).toBeUndefined();
    // Any content difference writes the whole array, not an element diff.
    expect(diffToPatch({ arr: [1, 2, 4] }, { arr: [1, 2, 3] })).toEqual({ arr: [1, 2, 4] });
    expect(diffToPatch({ arr: [1, 2] }, { arr: [1, 2, 3] })).toEqual({ arr: [1, 2] });
  });

  it("writes explicit undefined to clear a defined base leaf", () => {
    const patch = diffToPatch({ a: 1, b: undefined }, { a: 1, b: 5 });
    expect(patch).toEqual({ b: undefined });
    expect(Object.keys(patch as object)).toContain("b");
  });

  it("skips undefined when base is also undefined or absent", () => {
    expect(diffToPatch({ a: undefined }, { a: undefined })).toBeUndefined();
    expect(diffToPatch({ a: undefined }, {})).toBeUndefined();
  });

  it("never writes keys absent from next (deep-union omission semantics)", () => {
    const patch = diffToPatch({ a: 1 }, { a: 1, extra: "kept" });
    expect(patch).toBeUndefined();
  });

  it("writes the full nested object content when base leaf is absent", () => {
    const patch = diffToPatch({ nested: { x: 1, y: 2 } }, {});
    expect(patch).toEqual({ nested: { x: 1, y: 2 } });
  });

  it("writes undefined-valued object leaf when base had a defined object", () => {
    const patch = diffToPatch({ nested: undefined }, { nested: { x: 1 } });
    expect(patch).toEqual({ nested: undefined });
  });
});

describe("deepContentEqual", () => {
  it("compares plain objects recursively", () => {
    expect(deepContentEqual({ a: { b: [1, { c: 2 }] } }, { a: { b: [1, { c: 2 }] } })).toBe(true);
    expect(deepContentEqual({ a: { b: [1, { c: 2 }] } }, { a: { b: [1, { c: 3 }] } })).toBe(false);
  });

  it("is false for key-count mismatch even with matching shared keys", () => {
    expect(deepContentEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
  });

  it("compares class instances by reference only", () => {
    class Foo {
      x = 1;
    }
    const inst = new Foo();
    expect(deepContentEqual(inst, inst)).toBe(true);
    expect(deepContentEqual(inst, new Foo())).toBe(false);
  });
});
