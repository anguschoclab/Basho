import { SeededRNG } from "@/engine/core/rng";
import type { ImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { Rikishi } from "@/engine/types/rikishi";
import type { FamilyRelation, FamilyRelationKind, PersonIdentity } from "@/engine/types/person";
import type { WorldState } from "@/engine/types/world";
import { createPersonIdentity, personIdForRole } from "@/engine/generation/PersonIdentityService";
import {
  inheritFromPhenotypes,
  parentalAllelesForUnit,
  phenotypeOf,
} from "@/engine/generation/familyGenetics";
import { isValidCivilDate } from "@/engine/calendar/civilDate";
import { JAPANESE_FAMILY_NAMES, JAPANESE_GIVEN_NAMES } from "@/constants/engine/generation";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";

const FEMALE_GIVEN_NAMES = [
  "Yui",
  "Aoi",
  "Hina",
  "Sakura",
  "Mei",
  "Rin",
  "Mio",
  "Yuna",
  "Akari",
  "Saki",
  "Emi",
  "Keiko",
  "Yoko",
  "Naoko",
  "Tomoko",
  "Michiko",
  "Chiyo",
  "Hana",
  "Aya",
  "Mai",
] as const;

function pick<T>(rng: SeededRNG, rows: readonly T[]): T {
  return rows[rng.int(0, rows.length - 1)];
}

function copyPerson(person: PersonIdentity): PersonIdentity {
  return { ...person, familyRelations: [...(person.familyRelations ?? [])] };
}

function addRelation(person: PersonIdentity, relation: FamilyRelation) {
  person.familyRelations ??= [];
  if (
    !person.familyRelations.some(
      (row) => row.personId === relation.personId && row.relation === relation.relation
    )
  ) {
    person.familyRelations.push(relation);
  }
}

function reciprocal(
  relation: FamilyRelationKind,
  subjectSex: PersonIdentity["sex"]
): FamilyRelationKind {
  if (relation === "spouse") return "spouse";
  if (relation === "father" || relation === "mother") return "child";
  if (relation === "child") return subjectSex === "female" ? "mother" : "father";
  return "sibling";
}

function surnameFor(rikishi: Rikishi, rng: SeededRNG): string {
  return rikishi.realName?.split(/\s+/).at(-1) ?? pick(rng, JAPANESE_FAMILY_NAMES);
}

function familyMemberId(
  subject: PersonIdentity,
  relation: FamilyRelationKind,
  birthYear: number
): string {
  return `person:family:${subject.id}:${relation}:${birthYear}`;
}

/** The family unit is the sibling group the subject belongs to (or just the
 * subject when he has no kyodai). Parent entities are keyed to the unit — not
 * the individual — so brothers share one mother/father instead of minting
 * parallel parents for what is literally the same family. Spouses and children
 * stay subject-keyed: they are not shared across siblings. */
export function familyUnitKey(
  subject: PersonIdentity,
  siblingPersonIds: readonly string[] | undefined
): string {
  const members = [subject.id, ...(siblingPersonIds ?? [])];
  return Array.from(new Set(members)).sort().join("+");
}

function parentMemberId(unitKey: string, relation: FamilyRelationKind): string {
  return `person:family:${unitKey}:${relation}`;
}

function createFamilyMember(args: {
  world: WorldState;
  rikishi: Rikishi;
  subject: PersonIdentity;
  relation: FamilyRelationKind;
  birthYear: number;
  sex: "male" | "female";
  id: string;
  familyBirthPlace?: PersonIdentity["birthPlace"];
  familyUnitKey?: string;
  spouseBloodType?: PersonIdentity["bloodType"];
}): PersonIdentity {
  const { world, rikishi, subject, relation, birthYear, sex, id } = args;
  const nameRng = new SeededRNG(`${world.seed}:family-name:${id}`);
  const surname = surnameFor(rikishi, nameRng);
  const given =
    sex === "female" ? pick(nameRng, FEMALE_GIVEN_NAMES) : pick(nameRng, JAPANESE_GIVEN_NAMES);
  // Blood kin share the family home: parents, children and siblings inherit
  // the subject's canonical birthplace exactly (same city/region/country)
  // rather than rolling independently from the national distribution.
  // Married-in spouses keep the origin-hint path — they may come from elsewhere.
  const bloodKin =
    relation === "father" ||
    relation === "mother" ||
    relation === "child" ||
    relation === "sibling";
  const inheritedBirthPlace = args.familyBirthPlace ?? subject.birthPlace;
  // Blood type is genetic, so it follows the family unit:
  // — the shared parents ARE the unit's latent allele pair: their phenotypes
  //   are exactly the alleles the subject generation inherited from;
  // — the subject's children inherit Mendelian-style from the subject's own
  //   phenotype (plus the spouse's when she is part of this build);
  // — married-in spouses keep their own solo-unit draw: they are blood
  //   outsiders to the family unit.
  let inheritedBloodType: PersonIdentity["bloodType"] | undefined;
  if ((relation === "mother" || relation === "father") && args.familyUnitKey) {
    const unitAlleles = parentalAllelesForUnit(world.seed, args.familyUnitKey);
    inheritedBloodType = phenotypeOf(
      relation === "mother" ? unitAlleles.mother : unitAlleles.father
    );
  } else if (relation === "child") {
    const childRng = new SeededRNG(`${world.seed}:family-genetics:child:${id}`);
    inheritedBloodType = inheritFromPhenotypes(childRng, subject.bloodType, args.spouseBloodType);
  }
  const person = createPersonIdentity({
    id,
    seed: `${world.seed}:family`,
    birthYear,
    provenance: "generated",
    birthplaceContext: "japan_domestic",
    originHint: rikishi.origin,
    sex,
    ...(bloodKin && inheritedBirthPlace ? { birthPlace: { ...inheritedBirthPlace } } : {}),
    ...(inheritedBloodType ? { bloodType: inheritedBloodType } : {}),
  });
  person.displayName = `${given} ${surname}`;
  return person;
}

interface FamilySpec {
  relation: FamilyRelationKind;
  birthYear: number;
  sex: "male" | "female";
}

function familySpecs(
  world: WorldState,
  rikishi: Rikishi,
  subject: PersonIdentity,
  parentAnchorBirthYear: number
): FamilySpec[] {
  const rng = new SeededRNG(
    `${world.seed}:family-network:${familyUnitKey(subject, rikishi.siblingPersonIds)}`
  );
  const age = Math.max(0, world.year - subject.birthDate.year);
  const specs: FamilySpec[] = [];
  // Shared parents anchor to the family unit's eldest child, never to the
  // subject — the same draw must yield the same parent no matter which
  // sibling's network is building.
  if (rng.next() < 0.65)
    specs.push({
      relation: "mother",
      birthYear: parentAnchorBirthYear - rng.int(20, 35),
      sex: "female",
    });
  if (rng.next() < 0.55)
    specs.push({
      relation: "father",
      birthYear: parentAnchorBirthYear - rng.int(21, 38),
      sex: "male",
    });
  if (age >= 24 && rng.next() < 0.65)
    specs.push({
      relation: "spouse",
      birthYear: subject.birthDate.year + rng.int(-4, 5),
      sex: "female",
    });
  if (age >= 27 && rng.next() < 0.45) {
    specs.push({
      relation: "child",
      birthYear: subject.birthDate.year + rng.int(20, 31),
      sex: rng.next() < 0.5 ? "female" : "male",
    });
  }
  return specs.filter((spec) => spec.birthYear > 1900 && spec.birthYear <= world.year);
}

/** Build the complete upsert set for a rikishi family network without
 * mutating the live world. The subject is included because reciprocal edges
 * live on both endpoints. */
/** Resolve the family unit's eldest-child birth year — the demographic anchor
 * for shared parents. Explicit plumbing wins (fresh-mint pairs are not yet in
 * the world); otherwise the eldest world-resolvable sibling; otherwise the
 * subject alone. */
export function resolveFamilyAnchorBirthYear(
  world: WorldState,
  subject: PersonIdentity,
  siblingPersonIds: readonly string[] | undefined
): number {
  let anchor = subject.birthDate.year;
  for (const siblingPersonId of siblingPersonIds ?? []) {
    const siblingYear = world.personIdentities?.get(siblingPersonId)?.birthDate.year;
    if (siblingYear !== undefined && siblingYear < anchor) anchor = siblingYear;
  }
  return anchor;
}

/** Resolve the family unit's canonical home — deterministic across all
 * siblings regardless of which network build runs. The lexicographically
 * first unit member wins when resolvable; fresh-mint callers pass the shared
 * birthplace explicitly because neither brother is in the world yet. In
 * coherent post-harmonization units every member shares the same birthplace,
 * so any resolution order would agree — this exists for determinism under
 * legacy/incoherent units. */
export function resolveFamilyBirthPlace(
  world: WorldState,
  subject: PersonIdentity,
  siblingPersonIds: readonly string[] | undefined
): PersonIdentity["birthPlace"] {
  const unitIds = Array.from(new Set([subject.id, ...(siblingPersonIds ?? [])])).sort();
  for (const id of unitIds) {
    const birthPlace =
      id === subject.id ? subject.birthPlace : world.personIdentities?.get(id)?.birthPlace;
    if (birthPlace) return birthPlace;
  }
  return subject.birthPlace;
}

export function buildRikishiFamilyNetworkUpserts(
  world: WorldState,
  rikishi: Rikishi,
  options?: { familyAnchorBirthYear?: number; familyBirthPlace?: PersonIdentity["birthPlace"] }
): PersonIdentity[] {
  if (!rikishi.personId) return [];
  const existingSubject = world.personIdentities?.get(rikishi.personId);
  if (!existingSubject) return [];
  const subject = copyPerson(existingSubject);
  const upserts = new Map<string, PersonIdentity>();
  const unitKey = familyUnitKey(subject, rikishi.siblingPersonIds);
  const parentAnchorBirthYear =
    options?.familyAnchorBirthYear ??
    resolveFamilyAnchorBirthYear(world, subject, rikishi.siblingPersonIds);
  const familyBirthPlace =
    options?.familyBirthPlace ?? resolveFamilyBirthPlace(world, subject, rikishi.siblingPersonIds);
  for (const spec of familySpecs(world, rikishi, subject, parentAnchorBirthYear)) {
    const sharedParent = spec.relation === "mother" || spec.relation === "father";
    const id = sharedParent
      ? parentMemberId(unitKey, spec.relation)
      : familyMemberId(subject, spec.relation, spec.birthYear);
    const existingMember = world.personIdentities?.get(id);
    // The spouse spec precedes child specs in generation order, so when a
    // wife is part of this family her edge is already on the subject — her
    // phenotype joins the child's Mendelian inheritance. Otherwise the
    // unobserved partner marginalizes to population allele frequencies.
    const spouseRel =
      spec.relation === "child"
        ? subject.familyRelations?.find((rel) => rel.relation === "spouse")
        : undefined;
    const spouseBloodType = spouseRel
      ? (upserts.get(spouseRel.personId)?.bloodType ??
        world.personIdentities?.get(spouseRel.personId)?.bloodType)
      : undefined;
    const member = existingMember
      ? copyPerson(existingMember)
      : createFamilyMember({
          world,
          rikishi,
          subject,
          ...spec,
          id,
          familyBirthPlace,
          familyUnitKey: unitKey,
          spouseBloodType,
        });
    addRelation(subject, { personId: member.id, relation: spec.relation });
    // A shared parent belongs to the whole sibling unit: every kyodai brother
    // is the same child of the same mother/father. Child edges are written in
    // sorted unit order — never subject-first — so both brothers' builds
    // produce byte-identical parent entities and the builder-queue last-write
    // overwrite is a no-op rather than an arbitrary winner.
    if (sharedParent) {
      const unitChildIds = Array.from(
        new Set([subject.id, ...(rikishi.siblingPersonIds ?? [])])
      ).sort();
      for (const childId of unitChildIds)
        addRelation(member, { personId: childId, relation: "child" });
    } else {
      addRelation(member, {
        personId: subject.id,
        relation: reciprocal(spec.relation, subject.sex),
      });
    }
    upserts.set(member.id, member);
  }
  // Kyodai graph edges: siblingIds/siblingPersonIds are the wrestling-layer
  // bond; the family network must be aware of the same reality. Each side of
  // the pair adds its own subject edge when its network builds — reciprocal
  // coverage is symmetric, and established siblings already in the registry
  // pick up their reciprocal edge here directly.
  const siblingPersonIds = new Set(rikishi.siblingPersonIds ?? []);
  for (const siblingRikishiId of rikishi.siblingIds ?? []) {
    const resolved = world.rikishi?.get(siblingRikishiId)?.personId;
    if (resolved) siblingPersonIds.add(resolved);
  }
  for (const siblingPersonId of siblingPersonIds) {
    if (siblingPersonId === subject.id) continue;
    addRelation(subject, { personId: siblingPersonId, relation: "sibling" });
    const existingSibling = world.personIdentities?.get(siblingPersonId);
    if (existingSibling && !upserts.has(siblingPersonId)) {
      const siblingCopy = copyPerson(existingSibling);
      addRelation(siblingCopy, { personId: subject.id, relation: "sibling" });
      upserts.set(siblingCopy.id, siblingCopy);
    }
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
export function queueRikishiFamilyNetwork(
  world: WorldState,
  builder: ImpactBuilder,
  rikishi: Rikishi,
  options?: { familyAnchorBirthYear?: number; familyBirthPlace?: PersonIdentity["birthPlace"] }
): void {
  for (const person of buildRikishiFamilyNetworkUpserts(world, rikishi, options))
    builder.upsertPersonIdentity(person);
}

/** Queue the rikishi's canonical person identity (when a runtime factory did
 * not already mint one) together with the family-network upserts in one
 * impact path. Runtime rikishi factories must use this helper rather than
 * adding the wrestler first and hoping a later bootstrap pass backfills the
 * person graph. */
export function queueRikishiIdentityAndFamilyNetwork(
  world: WorldState,
  builder: ImpactBuilder,
  rikishi: Rikishi,
  identityOverrides?: {
    birthPlace?: PersonIdentity["birthPlace"];
    familyAnchorBirthYear?: number;
    familyBirthPlace?: PersonIdentity["birthPlace"];
    bloodType?: PersonIdentity["bloodType"];
    familyUnitKey?: string;
  }
): void {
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
      birthDate:
        explicitBirthDate && isValidCivilDate(explicitBirthDate) ? explicitBirthDate : undefined,
      birthplaceContext: "active_rikishi",
      originHint: rikishi.origin,
      sex: "male",
      ...(identityOverrides?.birthPlace ? { birthPlace: { ...identityOverrides.birthPlace } } : {}),
      ...(identityOverrides?.bloodType ? { bloodType: identityOverrides.bloodType } : {}),
      // Blood-type coherence: inheritance draws the family unit's latent
      // parental alleles keyed by familyUnitKey, which must be the SHARED
      // sibling-unit key whenever the rikishi carries siblingPersonIds —
      // otherwise brothers minted at genesis inherit from parallel solo units
      // while their parents resolve shared (incoherent family genetics). The
      // explicit override still wins for the intake path, which computes
      // pair-unit inheritance itself. For a siblingless rikishi the derived
      // key is his own person id — byte-identical to createPersonIdentity's
      // default, so solo minting is unchanged.
      ...(identityOverrides?.familyUnitKey
        ? { familyUnitKey: identityOverrides.familyUnitKey }
        : rikishi.siblingPersonIds?.length
          ? {
              familyUnitKey: Array.from(
                new Set([rikishi.personId, ...rikishi.siblingPersonIds])
              )
                .sort()
                .join("+"),
            }
          : {}),
    });
    builder.upsertPersonIdentity(subject);
  }
  const identityWorld = {
    ...world,
    personIdentities: new Map(world.personIdentities ?? []),
  };
  identityWorld.personIdentities.set(subject.id, subject);
  queueRikishiFamilyNetwork(identityWorld, builder, rikishi, {
    ...(identityOverrides?.familyAnchorBirthYear !== undefined
      ? { familyAnchorBirthYear: identityOverrides.familyAnchorBirthYear }
      : {}),
    ...(identityOverrides?.familyBirthPlace !== undefined
      ? { familyBirthPlace: identityOverrides.familyBirthPlace }
      : {}),
  });
}

/** Bootstrap bounded family entities where they are most narratively relevant:
 * sekitori and every member of the player stable. */
export function ensureWorldFamilyNetworks(world: WorldState): void {
  for (const rikishi of Array.from(world.rikishi.values()).sort((a, b) =>
    a.id.localeCompare(b.id)
  )) {
    const relevant =
      rikishi.heyaId === world.playerHeyaId ||
      RANK_HIERARCHY[rikishi.rank]?.isSekitori === true ||
      // Kyodai brothers always build: the sibling unit is the narrative
      // texture, and the graph edges are symmetric only when both sides build.
      (rikishi.siblingIds?.length ?? 0) > 0;
    if (!rikishi.isRetired && relevant) ensureRikishiFamilyNetwork(world, rikishi);
  }
}
