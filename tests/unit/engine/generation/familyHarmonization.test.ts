/**
 * Family-system harmonization: blood kin share canonical birthplaces, kyodai
 * siblings appear in the family-network graph (not just siblingIds), and both
 * brothers of a sibling pair share the same parent person entities rather
 * than minting parallel mothers/fathers for one family.
 */
import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import {
  ensureRikishiFamilyNetwork,
  buildRikishiFamilyNetworkUpserts,
} from "@/engine/generation/FamilyNetworkService";
import { materializeCandidateToRikishiInternal } from "@/engine/generation/TalentPoolMaterialization";
import { assertDefined } from "@tests/helpers/assertions";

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
    const subject = world.personIdentities!.get("p-subj")!;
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
        competingSuitors: [{ heyaId: "heya-1", interestBand: "high", offerType: "standard", deadlineWeek: 10 }],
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
        MockFactory.createTalentPool().pools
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
        competingSuitors: [{ heyaId: "heya-1", interestBand: "high", offerType: "standard", deadlineWeek: 10 }],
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
        MockFactory.createTalentPool().pools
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
        competingSuitors: [{ heyaId: "heya-1", interestBand: "high", offerType: "standard", deadlineWeek: 10 }],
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
        MockFactory.createTalentPool().pools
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
    expect(
      subject.familyRelations?.some(
        (row) => row.personId === "p-brother-x" && row.relation === "sibling"
      )
    ).toBe(true);
  });

  it("shared parent entities are byte-identical across both brothers' builds and anchored to the eldest sibling", async () => {
    const { buildRikishiFamilyNetworkUpserts } =
      await import("@/engine/generation/FamilyNetworkService");
    const { createPersonIdentity } = await import("@/engine/generation/PersonIdentityService");

    // Eldest brother born 2000, younger born 2003 — the parent's age must be
    // coherent for the FIRSTBORN, and whichever brother's network builds last
    // must not decide the parent's birthYear.
    const elder = MockFactory.createRikishi("r-elder", {
      heyaId: "h1",
      shikona: "Elder",
      personId: "p-elder",
      rank: "maegashira",
      birthYear: 2000,
      realName: "Ichiro Tanaka",
      siblingPersonIds: ["p-younger"],
    });
    const younger = MockFactory.createRikishi("r-younger", {
      heyaId: "h2",
      shikona: "Younger",
      personId: "p-younger",
      rank: "juryo",
      birthYear: 2003,
      realName: "Jiro Tanaka",
      siblingPersonIds: ["p-elder"],
    });
    // Inclusion rolls are unit-seeded; iterate seed variants until one mints
    // the shared mother, then run the full assertion battery against it.
    let elderVersion: import("@/engine/types/person").PersonIdentity | undefined;
    let youngerVersion: import("@/engine/types/person").PersonIdentity | undefined;
    for (const suffix of ["", "-b", "-c", "-d", "-e", "-f"]) {
      const seed = `byte-ident${suffix}`;
      const world = MockFactory.createWorld({
        seed,
        rikishi: new Map([
          [elder.id, elder],
          [younger.id, younger],
        ]),
      });
      world.year = 2026;
      world.personIdentities = new Map([
        ["p-elder", createPersonIdentity({ id: "p-elder", seed, birthYear: 2000, sex: "male" })],
        [
          "p-younger",
          createPersonIdentity({ id: "p-younger", seed, birthYear: 2003, sex: "male" }),
        ],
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
    expect(typeof youngerVersion, "no seed variant minted a shared mother").toBe("object");
    // Byte-identical: no field may depend on which brother built the network.
    expect(youngerVersion).toEqual(elderVersion);
    // Demographically anchored to the firstborn (2000), not to whichever
    // subject happened to build: mother must be of plausible childbearing age
    // for the ELDEST brother.
    expect(assertDefined(elderVersion).birthDate.year).toBeLessThanOrEqual(2000 - 15);
    expect(assertDefined(elderVersion).birthDate.year).toBeGreaterThan(2000 - 60);
  });
});

describe("blood type inheritance", () => {
  /** Mendelian consistency: a child phenotype must be producible from the
   * two parental phenotypes under ABO genetics. */
  function mendelianPossible(mother: string, father: string, child: string): boolean {
    const allelesOf = (type: string): string[][] => {
      switch (type) {
        case "A":
          return [
            ["A", "A"],
            ["A", "O"],
          ];
        case "B":
          return [
            ["B", "B"],
            ["B", "O"],
          ];
        case "O":
          return [["O", "O"]];
        default:
          return [["A", "B"]];
      }
    };
    const phenotypeOfChild = (a1: string, a2: string): string => {
      if ((a1 === "A" || a2 === "A") && (a1 === "B" || a2 === "B")) return "AB";
      if (a1 === "A" || a2 === "A") return "A";
      if (a1 === "B" || a2 === "B") return "B";
      return "O";
    };
    for (const mg of allelesOf(mother)) {
      for (const fg of allelesOf(father)) {
        for (const ma of mg) {
          for (const fa of fg) {
            if (phenotypeOfChild(ma, fa) === child) return true;
          }
        }
      }
    }
    return false;
  }

  it("kyodai brothers and their shared parents never violate Mendelian genetics", async () => {
    const { materializeCandidateToRikishiInternal } =
      await import("@/engine/generation/TalentPoolMaterialization");
    let pairsChecked = 0;
    for (let i = 0; i < 250 && pairsChecked < 4; i += 1) {
      const candidate = MockFactory.createCandidate(`cand-blood-${i}`, {
        availabilityState: "signed",
        competingSuitors: [{ heyaId: "heya-1", interestBand: "high", offerType: "standard", deadlineWeek: 10 }],
        originRegion: "Aomori",
      });
      const world = MockFactory.createWorld({
        seed: `blood-${i}`,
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
        MockFactory.createTalentPool().pools
      );
      const upserts = Array.from(result.impact.personIdentityUpserts?.values() ?? []);
      const mother = upserts.find((p) => p.id.endsWith(":mother"));
      const father = upserts.find((p) => p.id.endsWith(":father"));
      const brother = upserts.find((p) => p.id === candidate.personId);
      const sibling = upserts.find(
        (p) => p.id !== candidate.personId && !p.id.startsWith("person:family:") && p.sex === "male"
      );
      if (!mother || !father || !brother || !sibling) continue;
      pairsChecked += 1;
      expect(
        mendelianPossible(mother.bloodType, father.bloodType, brother.bloodType),
        `brother ${brother.bloodType} impossible from ${mother.bloodType}x${father.bloodType}`
      ).toBe(true);
      expect(
        mendelianPossible(mother.bloodType, father.bloodType, sibling.bloodType),
        `sibling ${sibling.bloodType} impossible from ${mother.bloodType}x${father.bloodType}`
      ).toBe(true);
    }
    expect(pairsChecked, "must exercise kyodai pairs with both parents").toBeGreaterThan(0);
  });

  it("two O parents can only have O children — exhaustive unit sweep", async () => {
    const { parentalAllelesForUnit, phenotypeOf, inheritFromGenotypes } =
      await import("@/engine/generation/familyGenetics");
    const { SeededRNG } = await import("@/engine/core/rng");
    let ooPairs = 0;
    for (let i = 0; i < 300; i += 1) {
      const alleles = parentalAllelesForUnit("sweep", `unit-${i}`);
      const motherType = phenotypeOf(alleles.mother);
      const fatherType = phenotypeOf(alleles.father);
      if (motherType !== "O" || fatherType !== "O") continue;
      ooPairs += 1;
      for (let c = 0; c < 8; c += 1) {
        const childType = inheritFromGenotypes(
          new SeededRNG(`sweep:child-${i}-${c}`),
          alleles.mother,
          alleles.father
        );
        expect(childType).toBe("O");
      }
    }
    expect(ooPairs, "sweep must hit O x O pairs").toBeGreaterThan(0);
  });

  it("sibling blood types correlate beyond independence — same-type rate elevated", async () => {
    const { parentalAllelesForUnit, inheritFromGenotypes } =
      await import("@/engine/generation/familyGenetics");
    const { SeededRNG } = await import("@/engine/core/rng");
    let same = 0;
    const units = 200;
    for (let i = 0; i < units; i += 1) {
      const alleles = parentalAllelesForUnit("corr", `unit-${i}`);
      const first = inheritFromGenotypes(
        new SeededRNG(`corr:a:${i}`),
        alleles.mother,
        alleles.father
      );
      const second = inheritFromGenotypes(
        new SeededRNG(`corr:b:${i}`),
        alleles.mother,
        alleles.father
      );
      if (first === second) same += 1;
    }
    // Independent Japan-distribution draws agree ~30% of the time
    // (0.4²+0.3²+0.2²+0.1²); Mendelian siblings share parental alleles and
    // must correlate clearly above that floor.
    expect(same / units).toBeGreaterThan(0.38);
  });
});
