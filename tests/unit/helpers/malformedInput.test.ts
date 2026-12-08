import { describe, expect, expectTypeOf, it } from "vitest";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

describe("malformedInput", () => {
  it("returns the exact runtime value while exposing the requested type", () => {
    const value = malformedInput<{ required: string }>(
      {},
      "missing required field defensive-path fixture",
    );

    expect(value).toEqual({});
    expectTypeOf(value.required).toEqualTypeOf<string>();
  });

  it("requires a human-readable reason", () => {
    expect(() => malformedInput({}, "")).toThrow("reason");
  });
});
