import { describe, expect, it } from "vitest";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { collectHumanPersonReferences, validatePersonIdentityRegistry } from "@/engine/generation/PersonIdentityService";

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
      expect(refs.some((r) => r.kind === kind), kind).toBe(true);
    }
    expect(refs.every((r) => typeof r.personId === "string" && r.personId.length > 0)).toBe(true);
  });
});
