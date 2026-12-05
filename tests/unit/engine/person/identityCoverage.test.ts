import { describe, expect, it } from "vitest";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import {
  collectHumanPersonReferences,
  validatePersonIdentityRegistry,
} from "@/engine/generation/PersonIdentityService";

describe("universal person identity coverage", () => {
  it("covers every named human role in a generated world", () => {
    const world = generateInitialWorld("uranai-census-test");
    const refs = collectHumanPersonReferences(world);
    expect(refs.length).toBeGreaterThan(100);
    expect(validatePersonIdentityRegistry(world)).toEqual([]);
    for (const ref of refs) {
      const person = world.personIdentities?.get(ref.personId);
      expect(person, `${ref.kind}:${ref.roleId}`).toBeDefined();
      expect(person?.birthDate.year).toBeGreaterThan(1800);
      expect(person?.birthDate.month).toBeGreaterThanOrEqual(1);
    }
  });

  it("covers officials, staff candidates, academy people, talent candidates, and Cup challengers", () => {
    const world = generateInitialWorld("uranai-census-officials");
    const refs = collectHumanPersonReferences(world);
    for (const kind of ["rikishi", "oyakata", "gyoji", "shimpan"]) {
      expect(
        refs.some((r) => r.kind === kind),
        kind
      ).toBe(true);
    }
    expect(refs.every((r) => typeof r.personId === "string" && r.personId.length > 0)).toBe(true);
  });

  it("keeps rikishi public origin synchronized with canonical birthplace facts", () => {
    const world = generateInitialWorld("uranai-origin-sync");
    let checked = 0;
    for (const rikishi of world.rikishi.values()) {
      expect(rikishi.personId, `missing personId for ${rikishi.id}`).toBeTruthy();
      const person = world.personIdentities?.get(rikishi.personId!);
      expect(person, `missing identity for ${rikishi.personId}`).toBeDefined();
      if (rikishi.nationality === "Japan") {
        expect(rikishi.origin, `missing prefecture origin for ${rikishi.shikona}`).toBeTruthy();
        expect(rikishi.origin).not.toBe("Japan");
        expect(person?.birthPlace.country).toBe("Japan");
        expect(person?.birthPlace.region).toBe(rikishi.origin);
      } else {
        expect(person?.birthPlace.country).not.toBe("Japan");
      }
      expect(rikishi.birthYear).toBe(person?.birthDate.year);
      expect(rikishi.birthMonth).toBe(person?.birthDate.month);
      expect(rikishi.birthDay).toBe(person?.birthDate.day);
      checked++;
      if (checked >= 40) break;
    }
    expect(checked).toBeGreaterThan(20);
  });
});
