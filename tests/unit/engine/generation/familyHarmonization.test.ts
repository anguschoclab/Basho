/**
 * Family-system harmonization: blood kin share canonical birthplaces, kyodai
 * siblings appear in the family-network graph (not just siblingIds), and both
 * brothers of a sibling pair share the same parent person entities rather
 * than minting parallel mothers/fathers for one family.
 */
import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { ensureRikishiFamilyNetwork, buildRikishiFamilyNetworkUpserts } from "@/engine/generation/FamilyNetworkService";
import { materializeCandidateToRikishiInternal } from "@/engine/generation/TalentPoolMaterialization";

function worldWithSubject(seed: string) {
  const rikishi = MockFactory.createRikishi("r-subj", {
    heyaId: "h1",
    personId: "p-subj",
    rank: "maegashira",
    realName: "Takeshi Tanaka",
  });
  const world = MockFactory.createWorld({ seed, rikishi: new Map([[rikishi.id, rikishi]]) });
  world.year = 2026;
  world.personIdentities = new Map([
    [
      "p-subj",
      createPersonIdentity({
        id: "p-subj",
        seed,
        birthYear: 1994,
        birthDate: { year: 1994, month: 4, day: 8 },
        sex: "male",
        originHint: "Kumamoto",
      }),
    ],
  ]);
  return { world, rikishi };
}

describe("family birthplace coherence", () => {
  it("blood-kin family members share the subject's canonical birthplace region", () => {
    const { world, rikishi } = worldWithSubject("harm-birth");
    const subject = world.personIdentities.get("p-subj")!;
    expect(subject.birthPlace.region).toBe("Kumamoto");
    const members = ensureRikishiFamilyNetwork(world, rikishi);
    expect(members.length).toBeGreaterThan(0);
    for (const member of members) {
      const rel = member.familyRelations?.find((row) => row.personId === subject.id)?.relation;
      if (rel === "spouse") continue; // married-in spouses may come from elsewhere
      expect(member.birthPlace.country).toBe(subject.birthPlace.country);
      expect(member.birthPlace.region).toBe(subject.birthPlace.region);
    }
  });

  it("kyodai sibling rikishi inherits the brother's canonical birthplace exactly", () => {
    // Roll materialization seeds until the 4% sibling roll fires; then compare
    // the two brothers' canonical person identities.
    for (let i = 0; i < 200; i += 1) {
      const candidate = MockFactory.createCandidate(`cand-kyodai-${i}`, {
        availabilityState: "signed",
        competingSuitors: [{ heyaId: "heya-1", score: 1 } as never],
        originRegion: "Aomori",
      });
      const world = MockFactory.createWorld({
        seed: `kyodai-place-${i}`,
        heyas: new Map([
          ["heya-1", MockFactory.createHeya("heya-1", { rikishiIds: [] })],
          ["heya-2", MockFactory.createHeya("heya-2", { rikishiIds: [] })],
        ]),
        rikishi: new Map(),
        year: 2026,
      });
      const result = materializeCandidateToRikishiInternal(
        world,
        candidate.candidateId,
        "heya-1",
        { [candidate.candidateId]: candidate },
        {} as never
      );
      const upserts = Array.from(result.impact.personIdentityUpserts?.values() ?? []);
      const brother = upserts.find((p) => p.id === candidate.personId);
      const siblingUpserts = upserts.filter(
        (p) => p.id !== candidate.personId && !p.id.startsWith("person:family:") && p.sex === "male"
      );
      if (!brother || siblingUpserts.length === 0) continue;
      const sib = siblingUpserts[0];
      expect(sib.birthPlace.country).toBe(brother.birthPlace.country);
      expect(sib.birthPlace.region).toBe(brother.birthPlace.region);
      expect(sib.birthPlace.city).toBe(brother.birthPlace.city);
      return;
    }
    throw new Error("no materialization seed produced a kyodai sibling in 200 tries");
  });
});

describe("kyodai graph unification", () => {
  it("sibling relations appear in the family graph on both brothers", () => {
    for (let i = 0; i < 200; i += 1) {
      const candidate = MockFactory.createCandidate(`cand-graph-${i}`, {
        availabilityState: "signed",
        competingSuitors: [{ heyaId: "heya-1", score: 1 } as never],
        originRegion: "Aomori",
      });
      const world = MockFactory.createWorld({
        seed: `kyodai-graph-${i}`,
        heyas: new Map([
          ["heya-1", MockFactory.createHeya("heya-1", { rikishiIds: [] })],
          ["heya-2", MockFactory.createHeya("heya-2", { rikishiIds: [] })],
        ]),
        rikishi: new Map(),
        year: 2026,
      });
      const result = materializeCandidateToRikishiInternal(
        world,
        candidate.candidateId,
        "heya-1",
        { [candidate.candidateId]: candidate },
        {} as never
      );
      const added = Array.from(result.impact.entities?.rikishiUpdates?.keys() ?? []);
      const upserts = Array.from(result.impact.personIdentityUpserts?.values() ?? []);
      const brotherPerson = upserts.find((p) => p.id === candidate.personId);
      if (!brotherPerson) continue;
      const siblingPerson = upserts.find(
        (p) => p.id !== candidate.personId && !p.id.startsWith("person:family:") && p.sex === "male"
      );
      if (!siblingPerson) continue;
      void added;
      const brotherEdge = brotherPerson.familyRelations?.some(
        (row) => row.personId === siblingPerson.id && row.relation === "sibling"
      );
      const siblingEdge = siblingPerson.familyRelations?.some(
        (row) => row.personId === brotherPerson.id && row.relation === "sibling"
      );
      expect(brotherEdge).toBe(true);
      expect(siblingEdge).toBe(true);
      return;
    }
    throw new Error("no materialization seed produced a kyodai sibling in 200 tries");
  });

  it("both brothers share the same parent person entities — one family, not parallel mothers", () => {
    for (let i = 0; i < 200; i += 1) {
      const candidate = MockFactory.createCandidate(`cand-shared-${i}`, {
        availabilityState: "signed",
        competingSuitors: [{ heyaId: "heya-1", score: 1 } as never],
        originRegion: "Aomori",
      });
      const world = MockFactory.createWorld({
        seed: `kyodai-shared-${i}`,
        heyas: new Map([
          ["heya-1", MockFactory.createHeya("heya-1", { rikishiIds: [] })],
          ["heya-2", MockFactory.createHeya("heya-2", { rikishiIds: [] })],
        ]),
        rikishi: new Map(),
        year: 2026,
      });
      const result = materializeCandidateToRikishiInternal(
        world,
        candidate.candidateId,
        "heya-1",
        { [candidate.candidateId]: candidate },
        {} as never
      );
      const upserts = Array.from(result.impact.personIdentityUpserts?.values() ?? []);
      const brotherPerson = upserts.find((p) => p.id === candidate.personId);
      const siblingPerson = upserts.find(
        (p) => p.id !== candidate.personId && !p.id.startsWith("person:family:") && p.sex === "male"
      );
      if (!brotherPerson || !siblingPerson) continue;
      const brotherParents = (brotherPerson.familyRelations ?? [])
        .filter((row) => row.relation === "mother" || row.relation === "father")
        .map((row) => row.personId)
        .sort();
      const siblingParents = (siblingPerson.familyRelations ?? [])
        .filter((row) => row.relation === "mother" || row.relation === "father")
        .map((row) => row.personId)
        .sort();
      if (brotherParents.length === 0 && siblingParents.length === 0) continue; // no parents rolled at all — try another seed
      expect(siblingParents).toEqual(brotherParents);
      return;
    }
    throw new Error("no materialization seed produced a kyodai pair with parents in 200 tries");
  });
});

describe("sibling edge resolution in the network builder", () => {
  it("links siblingPersonIds edges without requiring the sibling rikishi in world", () => {
    const { world, rikishi } = worldWithSubject("harm-edges");
    rikishi.siblingPersonIds = ["p-brother-x"];
    const upserts = buildRikishiFamilyNetworkUpserts(world, rikishi);
    const subject = upserts.find((p) => p.id === "p-subj")!;
    expect(subject.familyRelations?.some((row) => row.personId === "p-brother-x" && row.relation === "sibling")).toBe(true);
  });

  it("shared parent entities are byte-identical across both brothers' builds and anchored to the eldest sibling", async () => {
    const { buildRikishiFamilyNetworkUpserts } = await import("@/engine/generation/FamilyNetworkService");
    const { createPersonIdentity } = await import("@/engine/generation/PersonIdentityService");

    // Eldest brother born 2000, younger born 2003 — the parent's age must be
    // coherent for the FIRSTBORN, and whichever brother's network builds last
    // must not decide the parent's birthYear.
    const elder = MockFactory.createRikishi("r-elder", {
      heyaId: "h1", shikona: "Elder", personId: "p-elder", rank: "maegashira",
      birthYear: 2000, realName: "Ichiro Tanaka", siblingPersonIds: ["p-younger"],
    });
    const younger = MockFactory.createRikishi("r-younger", {
      heyaId: "h2", shikona: "Younger", personId: "p-younger", rank: "juryo",
      birthYear: 2003, realName: "Jiro Tanaka", siblingPersonIds: ["p-elder"],
    });
    // Inclusion rolls are unit-seeded; iterate seed variants until one mints
    // the shared mother, then run the full assertion battery against it.
    let elderVersion: import("@/engine/types/person").PersonIdentity | undefined;
    let youngerVersion: import("@/engine/types/person").PersonIdentity | undefined;
    for (const suffix of ["", "-b", "-c", "-d", "-e", "-f"]) {
      const seed = `byte-ident${suffix}`;
      const world = MockFactory.createWorld({ seed, rikishi: new Map([[elder.id, elder], [younger.id, younger]]) });
      world.year = 2026;
      world.personIdentities = new Map([
        ["p-elder", createPersonIdentity({ id: "p-elder", seed, birthYear: 2000, sex: "male" })],
        ["p-younger", createPersonIdentity({ id: "p-younger", seed, birthYear: 2003, sex: "male" })],
      ]);
      const parentId = `person:family:${["p-elder", "p-younger"].sort().join("+")}:mother`;
      const ev = buildRikishiFamilyNetworkUpserts(world, elder).find((p) => p.id === parentId);
      const yv = buildRikishiFamilyNetworkUpserts(world, younger).find((p) => p.id === parentId);
      if (ev && yv) {
        elderVersion = ev;
        youngerVersion = yv;
        break;
      }
    }
    expect(elderVersion, "no seed variant minted a shared mother").toBeDefined();
    expect(youngerVersion, "no seed variant minted a shared mother").toBeDefined();
    // Byte-identical: no field may depend on which brother built the network.
    expect(youngerVersion).toEqual(elderVersion);
    // Demographically anchored to the firstborn (2000), not to whichever
    // subject happened to build: mother must be of plausible childbearing age
    // for the ELDEST brother.
    expect(elderVersion!.birthDate.year).toBeLessThanOrEqual(2000 - 15);
    expect(elderVersion!.birthDate.year).toBeGreaterThan(2000 - 60);
  });
});
