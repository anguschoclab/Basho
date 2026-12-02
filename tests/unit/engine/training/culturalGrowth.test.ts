import { describe, expect, it } from "vitest";
import { applyCulturalTrainingFactor } from "@/engine/uranai/effectComposer";

describe("cultural training integration", () => {
  it("applies a single bounded multiplier to positive growth only", () => {
    expect(applyCulturalTrainingFactor({ power: 10, mental: -2 } as never, 1)).toEqual({ power: 10, mental: -2 });
    const out = applyCulturalTrainingFactor({ power: 10, mental: -2 } as never, 1.01);
    expect(out.power).toBeCloseTo(10.1);
    expect(out.mental).toBe(-2);
  });
});
