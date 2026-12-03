import { SeededRNG } from "@/engine/core/rng";
import type { Rikishi } from "@/engine/types/rikishi";
import type { FamilyRelation, FamilyRelationKind, PersonIdentity } from "@/engine/types/person";
import type { WorldState } from "@/engine/types/world";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { JAPANESE_FAMILY_NAMES, JAPANESE_GIVEN_NAMES } from "@/constants/engine/generation";
import { RANK_HIERARCHY } from "@/engine/types/banzuke";

const FEMALE_GIVEN_NAMES = [
  "Yui", "Aoi", "Hina", "Sakura", "Mei", "Rin", "Mio", "Yuna", "Akari", "Saki",
  "Emi", "Keiko", "Yoko", "Naoko", "Tomoko", "Michiko", "Chiyo", "Hana", "Aya", "Mai",
] as const;

function pick<T>(rng: SeededRNG, rows: readonly T[]): T {
  return rows[rng.int(0, rows.length - 1)];
}

function addRelation(person: PersonIdentity, relation: FamilyRelation) {
  person.familyRelations ??= [];
  if (!person.familyRelations.some((row) => row.personId === relation.personId && row.relation === relation.relation)) {
    person.familyRelations.push(relation);
  }
}

function reciprocal(relation: FamilyRelationKind, subjectSex: PersonIdentity["sex"]): FamilyRelationKind {
  if (relation === "spouse") return "spouse";
  if (relation === "father" || relation === "mother") return "child";
  if (relation === "child") return subjectSex === "female" ? "mother" : "father";
  return "sibling";
}

function surnameFor(rikishi: Rikishi, rng: SeededRNG): string {
  return rikishi.realName?.split(/\s+/).at(-1) ?? pick(rng, JAPANESE_FAMILY_NAMES);
}

function makeFamilyMember(args: {
  world: WorldState;
  rikishi: Rikishi;
  subject: PersonIdentity;
  relation: FamilyRelationKind;
  birthYear: number;
  sex: "male" | "female";
  rng: SeededRNG;
}): PersonIdentity {
  const { world, rikishi, subject, relation, birthYear, sex } = args;
  const id = `person:family:${subject.id}:${relation}:${birthYear}`;
  const existing = world.personIdentities?.get(id);
  if (existing) return existing;
  const nameRng = new SeededRNG(`${world.seed}:family-name:${id}`);
  const surname = surnameFor(rikishi, nameRng);
  const given = sex === "female" ? pick(nameRng, FEMALE_GIVEN_NAMES) : pick(nameRng, JAPANESE_GIVEN_NAMES);
  const person = createPersonIdentity({
    id,
    seed: `${world.seed}:family`,
    birthYear,
    provenance: "generated",
    birthplaceContext: "japan_domestic",
    originHint: rikishi.origin,
    sex,
  });
  person.displayName = `${given} ${surname}`;
  world.personIdentities?.set(id, person);
  return person;
}

/** Ensure a bounded persistent family network for a rikishi. This is not a
 * full population simulation: parents, spouse, and at most one child are
 * minted only where age and deterministic family circumstances make them
 * relevant. Once minted they are canonical people and survive retirement. */
export function ensureRikishiFamilyNetwork(world: WorldState, rikishi: Rikishi): PersonIdentity[] {
  if (!rikishi.personId) return [];
  const subject = world.personIdentities?.get(rikishi.personId);
  if (!subject) return [];
  if (!world.personIdentities) world.personIdentities = new Map();
  const rng = new SeededRNG(`${world.seed}:family-network:${rikishi.id}`);
  const age = Math.max(0, world.year - subject.birthDate.year);
  const members: PersonIdentity[] = [];
  const link = (relation: FamilyRelationKind, birthYear: number, sex: "male" | "female") => {
    if (birthYear >= subject.birthDate.year && relation !== "child" && relation !== "spouse") return;
    const member = makeFamilyMember({ world, rikishi, subject, relation, birthYear, sex, rng });
    addRelation(subject, { personId: member.id, relation });
    addRelation(member, { personId: subject.id, relation: reciprocal(relation, subject.sex) });
    members.push(member);
  };

  if (rng.next() < 0.65) link("mother", subject.birthDate.year - rng.int(20, 35), "female");
  if (rng.next() < 0.55) link("father", subject.birthDate.year - rng.int(21, 38), "male");
  if (age >= 24 && rng.next() < 0.65) link("spouse", subject.birthDate.year + rng.int(-4, 5), "female");
  if (age >= 27 && rng.next() < 0.45) link("child", subject.birthDate.year + rng.int(20, 31), rng.next() < 0.5 ? "female" : "male");
  return members;
}

/** Bootstrap bounded family entities where they are most narratively relevant:
 * sekitori and every member of the player stable. */
export function ensureWorldFamilyNetworks(world: WorldState): void {
  for (const rikishi of Array.from(world.rikishi.values()).sort((a, b) => a.id.localeCompare(b.id))) {
    const relevant = rikishi.heyaId === world.playerHeyaId || RANK_HIERARCHY[rikishi.rank]?.isSekitori === true;
    if (!rikishi.isRetired && relevant) ensureRikishiFamilyNetwork(world, rikishi);
  }
}
