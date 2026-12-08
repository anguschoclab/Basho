import { describe, expect, expectTypeOf, it } from "vitest";
import { assertDefined, assertString, assertStringArray } from "@tests/helpers/assertions";

describe("assertDefined", () => {
  it("returns defined values and preserves their type", () => {
    const maybe = "value" as string | undefined;
    const value = assertDefined(maybe);

    expect(value).toBe("value");
    expectTypeOf(value).toEqualTypeOf<string>();
  });

  it("does not reject valid falsy domain values", () => {
    expect(assertDefined(0)).toBe(0);
    expect(assertDefined(false)).toBe(false);
    expect(assertDefined("")).toBe("");
  });

  it("throws a useful error for null and undefined", () => {
    expect(() => assertDefined(undefined, "sponsor pool")).toThrow("sponsor pool");
    expect(() => assertDefined(null, "koenkai k1")).toThrow("koenkai k1");
    expect(() => assertDefined(undefined)).toThrow("Expected value to be defined");
  });

  it("narrows nullable values for subsequent property access", () => {
    const maybe = { shikona: "A" } as { shikona: string } | null;
    const value = assertDefined(maybe, "rikishi");

    expect(value.shikona).toBe("A");
    expectTypeOf(value.shikona).toEqualTypeOf<string>();
  });
});


describe("assertString", () => {
  it("returns strings and rejects non-string values", () => {
    const input: unknown = "statement";
    const value = assertString(input, "statement");

    expect(value).toBe("statement");
    expectTypeOf(value).toEqualTypeOf<string>();
    expect(() => assertString(42, "statement")).toThrow("statement");
    expect(() => assertString(undefined, "statement")).toThrow("statement");
  });
});

describe("assertStringArray", () => {
  it("returns string arrays and rejects mixed or non-array values", () => {
    const input: unknown = ["a", "b"];
    const value = assertStringArray(input, "references");

    expect(value).toEqual(["a", "b"]);
    expectTypeOf(value).toEqualTypeOf<string[]>();
    expect(() => assertStringArray(["a", 1], "references")).toThrow("references");
    expect(() => assertStringArray("a", "references")).toThrow("references");
  });
});
