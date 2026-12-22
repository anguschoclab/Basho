import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld, createCandidate } from "@tests/helpers/utils/factoryCore";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { ensureRikishiFamilyNetwork } from "@/engine/generation/FamilyNetworkService";
import { materializeCandidateToRikishiInternal } from "@/engine/generation/TalentPoolMaterialization";
import type { WorldState } from "@/engine/types/world";

describe("persistent family-member person entities", () => {
  it("mints bounded named family members with reciprocal canonical relations", () => {
    const rikishi = mockRikishi("r-family", {
      heyaId: "h1",
      shikona: "Familyman",
      personId: "p-family",
      rank: "maegashira",
      realName: "Takeshi Tanaka",
    });
    // Family-spec inclusion rolls are seed-dependent: a small fraction of
    // seeds legitimately mint zero members for this fixture. Use the first
    // productive seed and run the full assertion battery against it rather
    // than weakening coverage — the assertions themselves are seed-independent.
    let world: WorldState | undefined;
    let members: ReturnType<typeof ensureRikishiFamilyNetwork> = [];
    for (const seedSuffix of ["", "-b", "-c", "-d", "-e"]) {
      const candidate = makeMockWorld({
        seed: `family${seedSuffix}`,
        rikishi: new Map([[rikishi.id, rikishi]]),
      });
      candidate.year = 2026;
      candidate.personIdentities = new Map([
        [
          "p-family",
          createPersonIdentity({
            id: "p-family",
            seed: "family",
            birthYear: 1994,
            birthDate: { year: 1994, month: 4, day: 8 },
            sex: "male",
          }),
        ],
      ]);
      const produced = ensureRikishiFamilyNetwork(candidate, rikishi);
      if (produced.length > 0) {
        world = candidate;
        members = produced;
        break;
      }
    }
    if (!world) throw new Error("no seed variant produced family members");
    expect(members.length).toBeGreaterThan(0);
    const subject = world.personIdentities!.get("p-family")!;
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
    const rikishi = mockRikishi("r-retire", {
      heyaId: "h1",
      personId: "p-retire",
      rank: "juryo",
    });
    const world = makeMockWorld({
      seed: "family-retire",
      rikishi: new Map([[rikishi.id, rikishi]]),
    });
    world.year = 2026;
    world.personIdentities = new Map([
      [
        "p-retire",
        createPersonIdentity({ id: "p-retire", seed: "family", birthYear: 1990, sex: "male" }),
      ],
    ]);
    const members = ensureRikishiFamilyNetwork(world, rikishi);
    rikishi.isRetired = true;
    world.rikishi.delete(rikishi.id);
    for (const member of members) {
      expect(world.personIdentities.has(member.id)).toBe(true);
      expect(member.familyRelations?.length).toBeGreaterThan(0);
    }
  });

  it("queues family-member identity upserts during runtime recruit materialization", () => {
    for (let i = 0; i < 12; i += 1) {
      const candidate = createCandidate(`cand-family-${i}`, {
        availabilityState: "signed",
        competingSuitors: [{ heyaId: "heya-1", interestBand: "low", offerType: "standard", deadlineWeek: 10 }],
        originRegion: "Aomori",
      });
      const world = makeMockWorld({
        seed: `material-family-${i}`,
        heyas: new Map([["heya-1", mockHeya("heya-1", { rikishiIds: [] })]]),
        rikishi: new Map(),
        year: 2026,
      });
      const result = materializeCandidateToRikishiInternal(
        world,
        candidate.candidateId,
        "heya-1",
        { [candidate.candidateId]: candidate },
        MockFactory.createTalentPool().pools
      );
      const upserts = Array.from(result.impact.personIdentityUpserts?.values() ?? []);
      if (upserts.some((person) => person.id.startsWith("person:family:"))) {
        expect(upserts.some((person) => person.id === candidate.personId)).toBe(true);
        expect(
          upserts
            .filter((person) => person.id.startsWith("person:family:"))
            .every((person) => person.displayName)
        ).toBe(true);
        return;
      }
    }
    throw new Error("no materialization seed produced a parent-family upsert");
  });
});
