import { describe, it, expect } from "vitest";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { mergeImpacts } from "@/engine/core/impactMerge";
import { createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";

describe("addHeya impact op", () => {
  it("adds a new heya to the world via resolveImpacts", () => {
    const world = createWorldFixture({
      heyas: new Map([
        ["heya-1", createHeyaFixture("heya-1")],
        ["heya-2", createHeyaFixture("heya-2")],
      ]),
    });

    const newHeya = createHeyaFixture("heya-new");
    const impact = createImpactBuilder("t").addHeya(newHeya).build();

    const resolved = resolveImpacts(world, [impact]);
    expect(resolved.heyas.size).toBe(3);
    expect(resolved.heyas.get("heya-new")?.id).toBe("heya-new");
  });

  it("merges two impacts each founding one heya — both appear", () => {
    const world = createWorldFixture({
      heyas: new Map([["heya-1", createHeyaFixture("heya-1")]]),
    });

    const impactA = createImpactBuilder("a").addHeya(createHeyaFixture("heya-a")).build();
    const impactB = createImpactBuilder("b").addHeya(createHeyaFixture("heya-b")).build();

    const merged = mergeImpacts([impactA, impactB]);
    const resolved = resolveImpacts(world, [merged]);
    expect(resolved.heyas.size).toBe(3);
    expect(resolved.heyas.get("heya-a")?.id).toBe("heya-a");
    expect(typeof resolved.heyas.get("heya-b")).toBe("object");
  });
});
