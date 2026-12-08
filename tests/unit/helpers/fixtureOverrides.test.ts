import { describe, expect, expectTypeOf, it } from "vitest";
import { mergeFixture } from "@tests/helpers/utils/fixtureOverrides";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { SeededRNG } from "@/engine/core/rng";

describe("mergeFixture", () => {
  it("deep-merges plain-object overrides while preserving unspecified defaults", () => {
    const rikishi = MockFactory.createRikishi("r1");
    const merged = mergeFixture(rikishi, { stats: { power: 85 } });

    expect(merged.stats.power).toBe(85);
    expect(merged.stats.speed).toBe(rikishi.stats.speed);
    expect(merged.stats.achievements).toEqual(rikishi.stats.achievements);
    expect(rikishi.stats.power).not.toBe(85);
  });

  it("accepts typed nested overrides without a cast", () => {
    const rikishi = MockFactory.createRikishi("r1");
    const merged = mergeFixture(rikishi, {
      combatProfile: { familyPreferences: { push: 80 } },
    });

    expect(merged.combatProfile.familyPreferences.push).toBe(80);
    expect(merged.combatProfile.familyPreferences.belt).toBe(
      rikishi.combatProfile.familyPreferences.belt,
    );
    expectTypeOf(merged).toEqualTypeOf(rikishi);
  });

  it("rejects impossible top-level fixture fields at compile time", () => {
    const rikishi = MockFactory.createRikishi("r1");

    mergeFixture(rikishi, {
      // @ts-expect-error root archetype is not part of Rikishi
      archetype: "hybrid",
    });
  });

  it("replaces arrays instead of concatenating them", () => {
    const merged = mergeFixture({ tags: ["a", "b"], nested: { ids: [1, 2] } }, {
      nested: { ids: [3] },
    });

    expect(merged.tags).toEqual(["a", "b"]);
    expect(merged.nested.ids).toEqual([3]);
  });

  it("replaces Maps and Sets as atoms instead of merging them into plain objects", () => {
    const baseMap = new Map([["a", 1]]);
    const overrideMap = new Map([["b", 2]]);
    const baseSet = new Set(["a"]);
    const overrideSet = new Set(["b"]);
    const merged = mergeFixture(
      { map: baseMap, set: baseSet },
      { map: overrideMap, set: overrideSet },
    );

    expect(merged.map).toBe(overrideMap);
    expect(merged.set).toBe(overrideSet);
  });

  it("treats class instances as atoms", () => {
    const baseRng = new SeededRNG("base");
    const overrideRng = new SeededRNG("override");
    const merged = mergeFixture({ rng: baseRng }, { rng: overrideRng });

    expect(merged.rng).toBe(overrideRng);
  });

  it("uses explicit undefined only when the key is present and never mutates the base", () => {
    const base: { optional?: string; nested: { value: number; other: number } } = {
      optional: "keep",
      nested: { value: 1, other: 2 },
    };
    const merged = mergeFixture(base, { optional: undefined, nested: { value: 9 } });

    expect(merged.optional).toBeUndefined();
    expect(base.optional).toBe("keep");
    expect(base.nested.value).toBe(1);
    expect(merged.nested).toEqual({ value: 9, other: 2 });
  });
});
