import { SeededRNG } from "@/engine/core/rng";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { Rikishi } from "@/engine/types/rikishi";
import type { FamilyRelation, FamilyRelationKind, PersonIdentity } from "@/engine/types/person";
import type { WorldState } from "@/engine/types/world";
import { createPersonIdentity, personIdForRole } from "@/engine/generation/PersonIdentityService";
import { isValidCivilDate } from "@/engine/calendar/civilDate";
import { JAPANESE_FAMILY_NAMES, JAPANESE_GIVEN_NAMES } from "@/constants/engine/generation";
import { RANK_HIERARCHY } from "@/engine/types/banzuke";

const FEMALE_GIVEN_NAMES = [
  "Yui", "Aoi", "Hina", "Sakura", "Mei", "Rin", "Mio", "Yuna", "Akari", "Saki",
  "Emi", "Keiko", "Yoko", "Naoko", "Tomoko", "Michiko", "Chiyo", "Hana", "Aya", "Mai",
] as const;

function pick<T>(rng: SeededRNG, rows: readonly T[]): T {
  return rows[rng.int(0, rows.length - 1)];
}

function copyPerson(person: PersonIdentity): PersonIdentity {
  return { ...person, familyRelations: [...(person.familyRelations ?? [])] };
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

function familyMemberId(subject: PersonIdentity, relation: FamilyRelationKind, birthYear: number): string {
  return `person:family:${subject.id}:${relation}:${birthYear}`;
}

function createFamilyMember(args: {
  world: WorldState;
  rikishi: Rikishi;
  subject: PersonIdentity;
  relation: FamilyRelationKind;
  birthYear: number;
  sex: "male" | "female";
}): PersonIdentity {
  const { world, rikishi, subject, relation, birthYear, sex } = args;
  const id = familyMemberId(subject, relation, birthYear);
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
  return person;
}

interface FamilySpec {
  relation: FamilyRelationKind;
  birthYear: number;
  sex: "male" | "female";
}

function familySpecs(world: WorldState, rikishi: Rikishi, subject: PersonIdentity): FamilySpec[] {
  const rng = new SeededRNG(`${world.seed}:family-network:${rikishi.id}`);
  const age = Math.max(0, world.year - subject.birthDate.year);
  const specs: FamilySpec[] = [];
  if (rng.next() < 0.65) specs.push({ relation: "mother", birthYear: subject.birthDate.year - rng.int(20, 35), sex: "female" });
  if (rng.next() < 0.55) specs.push({ relation: "father", birthYear: subject.birthDate.year - rng.int(21, 38), sex: "male" });
  if (age >= 24 && rng.next() < 0.65) specs.push({ relation: "spouse", birthYear: subject.birthDate.year + rng.int(-4, 5), sex: "female" });
  if (age >= 27 && rng.next() < 0.45) {
    specs.push({ relation: "child", birthYear: subject.birthDate.year + rng.int(20, 31), sex: rng.next() < 0.5 ? "female" : "male" });
  }
  return specs.filter((spec) => spec.birthYear > 1900 && spec.birthYear <= world.year);
}

/** Build the complete upsert set for a rikishi family network without
 * mutating the live world. The subject is included because reciprocal edges
 * live on both endpoints. */
export function buildRikishiFamilyNetworkUpserts(world: WorldState, rikishi: Rikishi): PersonIdentity[] {
  if (!rikishi.personId) return [];
  const existingSubject = world.personIdentities?.get(rikishi.personId);
  if (!existingSubject) return [];
  const subject = copyPerson(existingSubject);
  const upserts = new Map<string, PersonIdentity>();
  for (const spec of familySpecs(world, rikishi, subject)) {
    const id = familyMemberId(subject, spec.relation, spec.birthYear);
    const existingMember = world.personIdentities?.get(id);
    const member = existingMember
      ? copyPerson(existingMember)
      : createFamilyMember({ world, rikishi, subject, ...spec });
    addRelation(subject, { personId: member.id, relation: spec.relation });
    addRelation(member, { personId: subject.id, relation: reciprocal(spec.relation, subject.sex) });
    upserts.set(member.id, member);
  }
  upserts.set(subject.id, subject);
  return Array.from(upserts.values()).sort((a, b) => a.id.localeCompare(b.id));
}

/** Direct-write bootstrap path used during world generation. Runtime paths
 * should queue the same upserts through StateImpact instead. */
export function ensureRikishiFamilyNetwork(world: WorldState, rikishi: Rikishi): PersonIdentity[] {
  if (!world.personIdentities) world.personIdentities = new Map(); // @world-builder — worldgen bootstrap only; runtime paths queue StateImpact upserts
  const upserts = buildRikishiFamilyNetworkUpserts(world, rikishi);
  for (const person of upserts) world.personIdentities.set(person.id, person); // @world-builder
  return upserts.filter((person) => person.id !== rikishi.personId);
}

/** Queue a runtime family network through the impact system. */
export function queueRikishiFamilyNetwork(world: WorldState, builder: ImpactBuilder, rikishi: Rikishi): void {
  for (const person of buildRikishiFamilyNetworkUpserts(world, rikishi)) builder.upsertPersonIdentity(person);
}

/** Queue the rikishi's canonical person identity (when a runtime factory did
 * not already mint one) together with the family-network upserts in one
 * impact path. Runtime rikishi factories must use this helper rather than
 * adding the wrestler first and hoping a later bootstrap pass backfills the
 * person graph. */
export function queueRikishiIdentityAndFamilyNetwork(world: WorldState, builder: ImpactBuilder, rikishi: Rikishi): void {
  if (!rikishi.personId) rikishi.personId = personIdForRole("rikishi", rikishi.id);
  let subject = world.personIdentities?.get(rikishi.personId);
  if (!subject) {
    const explicitBirthDate =
      rikishi.birthMonth !== undefined && rikishi.birthDay !== undefined
        ? { year: rikishi.birthYear, month: rikishi.birthMonth, day: rikishi.birthDay }
        : undefined;
    subject = createPersonIdentity({
      id: rikishi.personId,
      seed: world.seed,
      birthYear: rikishi.birthYear,
      birthDate: explicitBirthDate && isValidCivilDate(explicitBirthDate) ? explicitBirthDate : undefined,
      birthplaceContext: "active_rikishi",
      originHint: rikishi.origin,
      sex: "male",
    });
    builder.upsertPersonIdentity(subject);
  }
  const identityWorld = {
    ...world,
    personIdentities: new Map(world.personIdentities ?? []),
  };
  identityWorld.personIdentities.set(subject.id, subject);
  queueRikishiFamilyNetwork(identityWorld, builder, rikishi);
}

/** Bootstrap bounded family entities where they are most narratively relevant:
 * sekitori and every member of the player stable. */
export function ensureWorldFamilyNetworks(world: WorldState): void {
  for (const rikishi of Array.from(world.rikishi.values()).sort((a, b) => a.id.localeCompare(b.id))) {
    const relevant = rikishi.heyaId === world.playerHeyaId || RANK_HIERARCHY[rikishi.rank]?.isSekitori === true;
    if (!rikishi.isRetired && relevant) ensureRikishiFamilyNetwork(world, rikishi);
  }
}
