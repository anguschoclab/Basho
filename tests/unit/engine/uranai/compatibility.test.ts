import { describe, expect, it } from "vitest";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { assessAishoCompatibility } from "@/engine/uranai/compatibility";

function person(id: string, date: { year: number; month: number; day: number }) {
  return createPersonIdentity({ id, seed: "compat", birthYear: date.year, birthDate: date });
}

describe("aisho compatibility", () => {
  it("separates chart folklore from objective ability and produces deterministic bands", () => {
    const rat = person("rat", { year: 1996, month: 6, day: 10 });
    const dragon = person("dragon", { year: 2000, month: 6, day: 10 });
    const horse = person("horse", { year: 2002, month: 6, day: 10 });
    const harmonious = assessAishoCompatibility(rat, dragon);
    const clashing = assessAishoCompatibility(rat, horse);
    expect(harmonious).toEqual(assessAishoCompatibility(rat, dragon));
    expect(harmonious.score).toBeGreaterThan(clashing.score);
    expect(harmonious.band).not.toBe(clashing.band);
    expect(harmonious.objectiveAbilityEffect).toBe(false);
    expect(harmonious.explanation).toContain("folklore");
  });

  it("treats blood-type folklore as optional observer knowledge rather than intrinsic truth", () => {
    const a = person("a", { year: 1996, month: 6, day: 10 });
    const b = person("b", { year: 2000, month: 6, day: 10 });
    const publicOnly = assessAishoCompatibility(a, b, { includeBloodTypeFolklore: false });
    const withBlood = assessAishoCompatibility(a, b, { includeBloodTypeFolklore: true });
    expect(publicOnly.dimensions.bloodType).toBeUndefined();
    expect(withBlood.dimensions.bloodType).toBeTruthy();
    expect(withBlood.explanation).toContain("not objective personality");
  });
  it("adds directional Sukuyō relationship texture without treating it as a verdict", () => {
    const a = person("a-suku", { year: 1990, month: 5, day: 15 });
    const b = person("b-suku", { year: 1996, month: 6, day: 10 });
    const result = assessAishoCompatibility(a, b);
    expect(result.dimensions.sukuyo).toContain("危宿");
    expect(result.dimensions.sukuyo).toMatch(/A→B .+B→A/);
    expect(result.dimensions.sukuyo).toContain("not a relationship verdict");
    expect(result.objectiveAbilityEffect).toBe(false);
  });

});
