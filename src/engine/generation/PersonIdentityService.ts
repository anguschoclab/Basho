import { SeededRNG } from "@/engine/core/rng";
import type { CivilDate } from "@/engine/calendar/civilDate";
import { civilDaysInMonth, isValidCivilDate } from "@/engine/calendar/civilDate";
import type {
  PersonCulturalProfile,
  PersonIdentity,
  PersonRoleReference,
  PersonSex,
  UranaiTradition,
} from "@/engine/types/person";
import type { WorldState } from "@/engine/types/world";
import {
  birthplaceForOrigin,
  publicOriginForBirthplace,
  rollBirthplace,
  type BirthplaceGenerationContext,
} from "@/engine/generation/birthplaceDistribution";
import { inheritFromGenotypes, parentalAllelesForUnit } from "@/engine/generation/familyGenetics";

const TRADITIONS: UranaiTradition[] = [
  "eto",
  "nineStarKi",
  "fourPillars",
  "western",
  "sukuyo",
  "rokuyo",
  "yakudoshi",
  "omikuji",
  "bloodType",
];

export function personIdForRole(kind: string, roleId: string): string {
  return `person:${kind}:${roleId}`;
}

function rollCivilBirthDate(rng: SeededRNG, birthYear: number): CivilDate {
  const month = rng.int(1, 12);
  const day = rng.int(1, civilDaysInMonth(month, birthYear));
  return { year: birthYear, month, day };
}

function rollCulturalProfile(rng: SeededRNG): PersonCulturalProfile {
  const belief = Object.fromEntries(
    TRADITIONS.map((tradition) => [tradition, rng.int(0, 100)])
  ) as Record<UranaiTradition, number>;
  return {
    belief,
    ritualAffinity: rng.int(0, 100),
    omenSensitivity: rng.int(0, 100),
    reassuranceResponse: rng.int(0, 100),
    socialConformity: rng.int(0, 100),
  };
}

/** Deterministic person identity. Id is deliberately part of the stream so siblings do not share profiles. */
export function createPersonIdentity(args: {
  id: string;
  seed: string;
  birthYear: number;
  birthDate?: CivilDate;
  provenance?: PersonIdentity["provenance"];
  birthplaceContext?: BirthplaceGenerationContext;
  originHint?: string;
  sex?: PersonSex;
  /** Canonical shared birthplace — blood kin inherit the family unit's place
   * rather than rolling independently from the national distribution. */
  birthPlace?: PersonIdentity["birthPlace"];
  /** Explicit inherited blood type — family-context callers compute Mendelian
   * inheritance and pass the result; the default derives from the person's
   * own solo-unit latent parental alleles. */
  bloodType?: PersonIdentity["bloodType"];
  /** Family-unit key for the default inheritance path. Defaults to the
   * person's own id (solo unit); sibling units pass the shared unit key. */
  familyUnitKey?: string;
}): PersonIdentity {
  const rng = new SeededRNG(`person:${args.seed}:${args.id}`);
  const birthDate = args.birthDate ?? rollCivilBirthDate(rng, args.birthYear);
  if (!isValidCivilDate(birthDate)) throw new Error(`Invalid birth date for person ${args.id}`);
  const context = args.birthplaceContext ?? "active_rikishi";
  const birthPlace =
    args.birthPlace ?? birthplaceForOrigin(args.originHint) ?? rollBirthplace(rng, context);
  // Blood type is familial: inherited through Mendelian segregation from the
  // family unit's latent parental alleles rather than rolled independently.
  // The alleles key off the family unit — a solo person's unit is their own
  // id, so the default path stays consistent with the parents the network
  // build later mints. Allele frequencies reproduce Japan's phenotype
  // distribution (A 40% / O 30% / B 20% / AB 10%) at equilibrium.
  const unitAlleles = parentalAllelesForUnit(args.seed, args.familyUnitKey ?? args.id);
  const bloodType =
    args.bloodType ?? inheritFromGenotypes(rng, unitAlleles.mother, unitAlleles.father);
  return {
    id: args.id,
    birthDate,
    birthTime: { precision: "exact", hour: rng.int(0, 23), minute: rng.int(0, 59) },
    birthPlace,
    birthPlacePrecision: birthPlace.latitude === undefined ? "region" : "exact",
    sex:
      args.sex ??
      (context === "active_rikishi" || context === "legacy_personnel" ? "male" : "unspecified"),
    bloodType,
    culturalProfile: rollCulturalProfile(rng),
    provenance: args.provenance ?? "generated",
  };
}

export function ensurePersonIdentity(
  world: WorldState,
  personId: string,
  birthYear: number,
  birthDate?: CivilDate,
  birthplaceContext?: BirthplaceGenerationContext,
  originHint?: string
): PersonIdentity {
  if (!world.personIdentities) world.personIdentities = new Map(); // @world-builder — worldgen bootstrap only; runtime paths queue StateImpact upserts
  const existing = world.personIdentities.get(personId);
  if (existing) return existing;
  const identity = createPersonIdentity({
    id: personId,
    seed: world.seed,
    birthYear,
    birthDate,
    birthplaceContext,
    originHint,
  });
  world.personIdentities.set(personId, identity); // @world-builder
  return identity;
}

export function personCoversRole(role: { personId?: string } | Record<string, unknown>): boolean {
  return (
    typeof (role as { personId?: unknown }).personId === "string" &&
    (role as { personId: string }).personId.length > 0
  );
}

export interface HumanRoleCoverage {
  kind: PersonRoleReference["kind"];
  roleId: string;
  personId?: string;
}

function collectHumanRoleCoverage(world: WorldState): HumanRoleCoverage[] {
  const refs: HumanRoleCoverage[] = [];
  const push = (kind: PersonRoleReference["kind"], roleId: string, personId?: string) => {
    refs.push({ kind, roleId, personId });
  };
  for (const [id, r] of world.rikishi ?? [])
    push("rikishi", id, (r as { personId?: string }).personId);
  for (const [id, r] of world.historicalRikishi ?? [])
    push("historicalRikishi", id, (r as { personId?: string }).personId);
  for (const [id, r] of world.oyakata ?? [])
    push("oyakata", id, (r as { personId?: string }).personId);
  for (const [id, r] of world.staff ?? []) push("staff", id, (r as { personId?: string }).personId);
  for (const c of world.recruitment.staffCandidatePool ?? [])
    push("staffCandidate", c.id, (c as { personId?: string }).personId);
  for (const r of world.gyojiPool ?? []) push("gyoji", r.id, (r as { personId?: string }).personId);
  for (const r of world.shimpanPool ?? [])
    push("shimpan", r.id, (r as { personId?: string }).personId);
  for (const pool of [world.recruitment.talentPool, world.recruitment.candidatePool]) {
    const candidates = (
      pool as
        | {
            candidates?:
              | Map<string, { personId?: string }>
              | Array<{ id: string; personId?: string }>
              | Record<string, { personId?: string }>;
          }
        | undefined
    )?.candidates;
    if (candidates instanceof Map)
      for (const [id, c] of candidates) push("talentCandidate", id, c.personId);
    else if (Array.isArray(candidates))
      for (const c of candidates) push("talentCandidate", c.id, c.personId);
    else if (candidates)
      for (const [id, c] of Object.entries(candidates)) push("talentCandidate", id, c.personId);
  }
  for (const heya of world.heyas?.values() ?? []) {
    const academy = (
      heya as {
        youthAcademy?: {
          prospects?: Array<{ id: string; personId?: string }>;
          staff?: Array<{ id: string; personId?: string }>;
        };
      }
    ).youthAcademy;
    for (const p of academy?.prospects ?? []) push("academyProspect", p.id, p.personId);
    for (const s of academy?.staff ?? []) push("academyStaff", s.id, s.personId);
  }
  for (const p of world.competition.globalCup?.participants ?? [])
    push("globalCupParticipant", p.rikishiId, p.personId);
  return refs;
}

export function collectHumanPersonReferences(world: WorldState): PersonRoleReference[] {
  return collectHumanRoleCoverage(world).filter(
    (ref): ref is PersonRoleReference => typeof ref.personId === "string" && ref.personId.length > 0
  );
}

export function validatePersonIdentityRegistry(world: WorldState): string[] {
  const failures: string[] = [];
  const seen = new Set<string>();
  for (const ref of collectHumanRoleCoverage(world)) {
    const roleKey = `${ref.kind}:${ref.roleId}`;
    if (seen.has(roleKey)) failures.push(`duplicate role reference ${roleKey}`);
    seen.add(roleKey);
    if (!ref.personId) {
      failures.push(`missing personId for ${roleKey}`);
      continue;
    }
    const person = world.personIdentities?.get(ref.personId);
    if (!person) failures.push(`missing identity ${ref.personId} for ${roleKey}`);
    else if (!isValidCivilDate(person.birthDate))
      failures.push(`invalid birthdate for ${ref.personId}`);
  }
  return failures;
}

function birthplaceContextFor(kind: string): BirthplaceGenerationContext {
  if (kind === "oyakata" || kind === "historicalRikishi") return "legacy_personnel";
  if (
    kind === "staff" ||
    kind === "staffCandidate" ||
    kind === "gyoji" ||
    kind === "shimpan" ||
    kind === "academyStaff"
  )
    return "japan_domestic";
  return "active_rikishi";
}

function roleOriginHint(role: Record<string, unknown>): string | undefined {
  const origin = role.origin ?? role.originRegion;
  if (typeof origin === "string" && origin.length > 0) return origin;
  const nationality = role.nationality;
  return typeof nationality === "string" && nationality !== "Japan" ? nationality : undefined;
}

/** Keep legacy role mirrors derived from the canonical person identity. The
 * mirrors remain during the schema transition so existing age/origin consumers
 * cannot diverge from the person registry. */
function syncRoleIdentityMirrors(
  kind: string,
  role: Record<string, unknown>,
  person: PersonIdentity
): void {
  role.personId = person.id;
  const publicOrigin = publicOriginForBirthplace(person.birthPlace);
  if (kind === "rikishi" || kind === "historicalRikishi") {
    role.origin = publicOrigin;
    role.birthYear = person.birthDate.year;
    role.birthMonth = person.birthDate.month;
    role.birthDay = person.birthDate.day;
  } else if (kind === "talentCandidate" || kind === "academyProspect") {
    role.originRegion = publicOrigin;
    role.birthYear = person.birthDate.year;
  }
}

function assignIdentity(
  world: WorldState,
  kind: string,
  role: { id: string; personId?: string },
  birthYear: number
): void {
  if (!role.personId) role.personId = personIdForRole(kind, role.id);
  const record = role as Record<string, unknown>;
  const person = ensurePersonIdentity(
    world,
    role.personId,
    birthYear,
    undefined,
    birthplaceContextFor(kind),
    roleOriginHint(record)
  );
  syncRoleIdentityMirrors(kind, record, person);
}

/** Bootstrap canonical identity coverage for generated person entities. */
export function ensureWorldPersonCoverage(world: WorldState): void {
  if (!world.personIdentities) world.personIdentities = new Map(); // @world-builder — worldgen bootstrap
  for (const r of world.rikishi?.values() ?? [])
    assignIdentity(world, "rikishi", r as never, r.birthYear ?? world.year - (r.age ?? 25));
  for (const o of world.oyakata?.values() ?? [])
    assignIdentity(world, "oyakata", o as never, world.year - (o.age ?? 55));
  for (const s of world.staff?.values() ?? [])
    assignIdentity(world, "staff", s as never, world.year - ((s as { age?: number }).age ?? 35));
  for (const g of world.gyojiPool ?? [])
    assignIdentity(world, "gyoji", g as never, world.year - (g.age ?? 45));
  for (const j of world.shimpanPool ?? [])
    assignIdentity(world, "shimpan", j as never, world.year - (j.age ?? 60));
  const scanPool = (pool: unknown) => {
    const candidates = (pool as { candidates?: unknown } | undefined)?.candidates;
    // candidates is a plain Record<Id, …> in the live schema; the Map/Array
    // branches cover legacy and test-fixture shapes. Missing the object case
    // here left every genesis-seeded candidate without identity coverage.
    const values =
      candidates instanceof Map
        ? Array.from(candidates.values())
        : Array.isArray(candidates)
          ? candidates
          : candidates && typeof candidates === "object"
            ? Object.values(candidates)
            : [];
    for (const c of values as Array<{
      id: string;
      personId?: string;
      age?: number;
      birthYear?: number;
    }>) {
      assignIdentity(
        world,
        "talentCandidate",
        c as never,
        c.birthYear ?? world.year - (c.age ?? 18)
      );
    }
  };
  scanPool(world.recruitment.talentPool);
  scanPool(world.recruitment.candidatePool);
  world.narrative.culture ??= { version: 1, heyas: {} };
  for (const heya of world.heyas?.values() ?? []) {
    world.narrative.culture.heyas[heya.id] ??= {
      ritualPolicy: { observance: "casual", weeklyBudgetYen: 100_000 },
    };
  }
}
