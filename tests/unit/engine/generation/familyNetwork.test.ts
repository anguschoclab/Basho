import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { ensureRikishiFamilyNetwork } from "@/engine/generation/FamilyNetworkService";

describe("persistent family-member person entities", () => {
  it("mints bounded named family members with reciprocal canonical relations", () => {
    const rikishi = MockFactory.createRikishi("r-family", {
      heyaId: "h1",
      shikona: "Familyman",
      personId: "p-family",
      rank: "maegashira",
      realName: "Takeshi Tanaka",
    });
    const world = MockFactory.createWorld({ seed: "family", rikishi: new Map([[rikishi.id, rikishi]]) });
    world.year = 2026;
    world.personIdentities = new Map([
      ["p-family", createPersonIdentity({ id: "p-family", seed: "family", birthYear: 1994, birthDate: { year: 1994, month: 4, day: 8 }, sex: "male" })],
    ]);

    const members = ensureRikishiFamilyNetwork(world, rikishi);
    expect(members.length).toBeGreaterThan(0);
    const subject = world.personIdentities.get("p-family")!;
    for (const member of members) {
      expect(member.displayName).toBeTruthy();
      expect(member.birthDate.year).toBeGreaterThan(1900);
      expect(member.familyRelations?.some((row) => row.personId === subject.id)).toBe(true);
      expect(subject.familyRelations?.some((row) => row.personId === member.id)).toBe(true);
    }
    const again = ensureRikishiFamilyNetwork(world, rikishi);
    expect(again.map((p) => p.id).sort()).toEqual(members.map((p) => p.id).sort());
  });

  it("keeps family identity independent of the wrestling role so retirement cannot orphan it", () => {
    const rikishi = MockFactory.createRikishi("r-retire", { heyaId: "h1", personId: "p-retire", rank: "juryo" });
    const world = MockFactory.createWorld({ seed: "family-retire", rikishi: new Map([[rikishi.id, rikishi]]) });
    world.year = 2026;
    world.personIdentities = new Map([
      ["p-retire", createPersonIdentity({ id: "p-retire", seed: "family", birthYear: 1990, sex: "male" })],
    ]);
    const members = ensureRikishiFamilyNetwork(world, rikishi);
    rikishi.isRetired = true;
    world.rikishi.delete(rikishi.id);
    for (const member of members) {
      expect(world.personIdentities.has(member.id)).toBe(true);
      expect(member.familyRelations?.length).toBeGreaterThan(0);
    }
  });
});
