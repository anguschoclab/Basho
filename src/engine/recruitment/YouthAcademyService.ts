/**
 * YouthAcademyService — player-owned youth academy for developing young prospects.
 *
 * The youth academy lets the player invest resources to recruit and develop
 * underage prospects before they enter the formal banzuke. This is a net-new
 * system that adds a long-term development pipeline.
 */

import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { StateImpact } from "@/engine/core/StateImpact";
import type {
  AcademyLevel,
  AcademyStaff,
  AcademyStaffRole,
  YouthProspect,
  YouthAcademyState,
} from "@/engine/types/academy";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { getHeya } from "@/engine/core/queries";
import { dedupeIdList, pushUniqueId } from "@/engine/core/idIntegrity";
import { rngFromSeed } from "@/engine/core/rng";
import { ensureUniqueShikona } from "@/engine/shikona/uniqueness";
import { generateAvatarIdentity } from "@/engine/generation/avatarGenerator";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import { queueRikishiIdentityAndFamilyNetwork } from "@/engine/generation/FamilyNetworkService";
import type { Rikishi, RikishiStats } from "@/engine/types/rikishi";
import type { Rank, Division } from "@/engine/types/banzuke";
import { clamp, clampInt } from "@/engine/utils/math";
import { rollArchetype, rollArchetypeWithBias, buildCombatProfile } from "@/engine/bout/archetype";
import {
  rollDevelopmentProfile,
  rollPotential,
  generateRikishiStats,
} from "@/engine/generation/CandidateStats";
import {
  createBaseInfo,
  createCombatStats,
  createCareerHistory,
} from "@/engine/generation/CandidateBuilder";
import { applyPersonaAssignment } from "@/engine/generation/PersonaAssignment";
import { MOCHIKYUKIN_INITIAL_POINTS } from "@/constants/engine/economic";
import { enrollInMaezumo } from "@/engine/basho/maezumoPrelims";

/** Maximum active roster size — mirrors the JSA roster limit (S7-38). */
const HEYA_ROSTER_CAP = 30;

/** Re-export types for convenience. */
export type { AcademyLevel, AcademyStaff, AcademyStaffRole, YouthProspect };

/** Academy upgrade cost per level. */
export const ACADEMY_UPGRADE_COSTS: Record<number, number> = {
  1: 50_000,
  2: 150_000,
  3: 400_000,
  4: 1_000_000,
  5: 2_500_000,
};

/** Maximum academy level. */
export const MAX_ACADEMY_LEVEL: AcademyLevel = 5;

/** Prospect quality bonus per academy level. */
const QUALITY_BONUS_PER_LEVEL = 5;

/** Maximum number of prospects an academy can hold. */
const MAX_PROSPECTS_PER_LEVEL: Record<number, number> = {
  1: 3,
  2: 5,
  3: 8,
  4: 12,
  5: 16,
};

/** Base cost to invest in academy development. */
const INVEST_COST_PER_POINT = 5_000;

/** Staff hire cost. */
const ACADEMY_STAFF_HIRE_COST = 100_000;

/** Staff name pools. */
const STAFF_FIRST_NAMES = [
  "Takeshi",
  "Hiroshi",
  "Kenji",
  "Akira",
  "Daisuke",
  "Ryo",
  "Yuki",
  "Noboru",
];
const STAFF_LAST_NAMES = [
  "Tanaka",
  "Yamamoto",
  "Suzuki",
  "Watanabe",
  "Sato",
  "Kobayashi",
  "Ito",
  "Nakamura",
];

/** Prospect name pools. */
const PROSPECT_FIRST_NAMES = ["Haruto", "Sota", "Yuto", "Kaito", "Riku", "Ren", "Hinata", "Minato"];
const PROSPECT_LAST_NAMES = ["Aoki", "Endo", "Fujita", "Goto", "Hara", "Ishida", "Kato", "Mori"];

/** Regions for prospect generation. */
/** Youth academy state stored on the heya. */
export type { YouthAcademyState };

/**
 * Get the youth academy state for a heya, or null if not built.
 */
export function getYouthAcademy(heya: Heya): YouthAcademyState | null {
  return heya.youthAcademy ?? null;
}

/**
 * Build a youth academy at level 1.
 * Costs the base upgrade cost.
 */
export function buildYouthAcademy(world: WorldState, heyaId: string): StateImpact {
  const builder = createImpactBuilder("buildYouthAcademy");
  const heya = getHeya(world, heyaId);
  if (!heya) return builder.build();

  if (getYouthAcademy(heya)) return builder.build();

  const cost = ACADEMY_UPGRADE_COSTS[1];
  const cash = heya.funds;
  if (cash < cost) return builder.build();

  const academy: YouthAcademyState = {
    level: 1,
    prospects: [],
    totalGraduated: 0,
    budget: 10_000,
    staff: [],
    lastIntakeYear: 0,
  };

  builder.updateHeya(heyaId, {
    youthAcademy: academy,
    funds: cash - cost,
  });

  builder.logEvent(
    "FACILITY_UPGRADED",
    "facility",
    {
      eventId: "youth_academy_built",
      title: "Youth Academy Established",
      description: `${heya.name} has established a Youth Academy for developing young prospects.`,
      incident: `The academy can hold up to ${MAX_PROSPECTS_PER_LEVEL[1]} prospects at a time.`,
    },
    { heyaId, importance: "headline" }
  );

  return builder.build();
}

/**
 * Upgrade the youth academy to the next level.
 */
export function upgradeYouthAcademy(world: WorldState, heyaId: string): StateImpact {
  const builder = createImpactBuilder("upgradeYouthAcademy");
  const heya = getHeya(world, heyaId);
  if (!heya) return builder.build();

  const academy = getYouthAcademy(heya);
  if (!academy) return builder.build();

  if (academy.level >= MAX_ACADEMY_LEVEL) return builder.build();

  const nextLevel = (academy.level + 1) as AcademyLevel;
  const cost = ACADEMY_UPGRADE_COSTS[nextLevel];
  const cash = heya.funds;
  if (cash < cost) return builder.build();

  builder.updateHeya(heyaId, {
    youthAcademy: {
      ...academy,
      level: nextLevel,
    },
    funds: cash - cost,
  });

  builder.logEvent(
    "FACILITY_UPGRADED",
    "facility",
    {
      eventId: "youth_academy_upgraded",
      title: `Youth Academy Upgraded to Level ${nextLevel}`,
      description: `${heya.name}'s Youth Academy can now hold up to ${MAX_PROSPECTS_PER_LEVEL[nextLevel]} prospects.`,
    },
    { heyaId, importance: "notable" }
  );

  return builder.build();
}

/**
 * Generate yearly intake of 2-3 prospects influenced by academy level + staff quality.
 * Called by phase06_yearly_boundary on the Jan 1 year boundary.
 */
export function generateYearlyIntake(world: WorldState, heyaId: string): StateImpact {
  const builder = createImpactBuilder("generateYearlyIntake");
  const heya = getHeya(world, heyaId);
  if (!heya) return builder.build();

  const academy = getYouthAcademy(heya);
  if (!academy) return builder.build();

  // Only generate once per year
  if (academy.lastIntakeYear === world.year) return builder.build();

  const maxProspects = getMaxProspects(academy);
  const availableSlots = maxProspects - academy.prospects.length;
  if (availableSlots <= 0) return builder.build();

  // Generate 2-3 prospects (capped by available slots)
  const rng = rngFromSeed(world.seed, "academy", `${heyaId}-${world.year}`);
  const baseCount = 2 + (rng.bool(0.4) ? 1 : 0);
  const intakeCount = Math.min(baseCount, availableSlots);

  const qualityBonus = getQualityBonus(academy);
  const staffBonus = academy.staff.reduce((sum, s) => sum + s.quality, 0) * 0.1;

  const newProspects: YouthProspect[] = [];
  for (let i = 0; i < intakeCount; i++) {
    const firstIdx = rng.int(0, PROSPECT_FIRST_NAMES.length - 1);
    const lastIdx = rng.int(0, PROSPECT_LAST_NAMES.length - 1);
    const basePotential = 30 + rng.int(0, 39);
    const potential = Math.min(95, basePotential + qualityBonus + Math.floor(staffBonus));

    const prospectId = `${heyaId}-prospect-${world.year}-${i}`;
    const personId = `person:academy:${prospectId}`;
    const age = rng.int(15, 17);
    const person = createPersonIdentity({
      id: personId,
      seed: world.seed,
      birthYear: world.year - age,
      birthplaceContext: "japan_domestic",
    });
    builder.upsertPersonIdentity(person);
    newProspects.push({
      id: prospectId,
      personId,
      shikona: `${PROSPECT_LAST_NAMES[lastIdx]} ${PROSPECT_FIRST_NAMES[firstIdx]}`,
      avatarConfig: generateAvatarIdentity({
        seed: prospectId,
        nationality: "Japan",
        role: "prospect",
      }),
      age,
      region: person.birthPlace.region ?? "Japan",
      potential,
      currentAbility: 10 + rng.int(0, 14),
      developmentPoints: 0,
      enrolledAtYear: world.year,
      enrolledAtWeek: world.week ?? 1,
      developmentHistory: [],
    });
  }

  builder.updateHeya(heyaId, {
    youthAcademy: {
      ...academy,
      prospects: [...academy.prospects, ...newProspects],
      lastIntakeYear: world.year,
    },
  });

  if (newProspects.length > 0) {
    builder.logEvent(
      "RECRUIT_DISCOVERED",
      "scouting",
      {
        eventId: "youth_academy_intake",
        title: `Youth Academy Intake — ${world.year}`,
        description: `${heya.name}'s Youth Academy welcomed ${newProspects.length} new prospect${newProspects.length > 1 ? "s" : ""}.`,
        incident: newProspects.map((p) => `${p.shikona} (potential ${p.potential})`).join(", "),
      },
      { heyaId, importance: "notable" }
    );
  }

  return builder.build();
}

/**
 * Apply weekly development to all academy prospects.
 * Called by phase01_week_academy during the weekly tick.
 * Prospects gain development points and ability based on budget, staff, and level.
 */
export function applyWeeklyDevelopment(world: WorldState, heyaId: string): StateImpact {
  const builder = createImpactBuilder("applyWeeklyDevelopment");
  const heya = getHeya(world, heyaId);
  if (!heya) return builder.build();

  const academy = getYouthAcademy(heya);
  if (!academy || academy.prospects.length === 0) return builder.build();

  const staffQuality = academy.staff.reduce((sum, s) => sum + s.quality, 0);
  const staffMultiplier = 1 + staffQuality / 200;
  const levelMultiplier = 1 + academy.level * 0.2;
  // The weekly development budget is a real weekly spend — debit it from
  // heya funds. If the stable can't cover the budget, development runs at
  // the underfunded factor and no funds are taken.
  const weeklyCost = Math.max(0, academy.budget);
  const affordable = (heya.funds ?? 0) >= weeklyCost;
  const budgetFactor =
    academy.budget > 0 && affordable ? Math.min(2, academy.budget / 10_000) : 0.5;

  const updatedProspects = academy.prospects.map((p) => {
    if (p.currentAbility >= p.potential) return p;

    const growthRate =
      rngFromSeed(world.seed, "academy-dev", `${p.id}-${world.week ?? 0}`).next() * 0.5 + 0.5;
    const pointsGained = Math.floor(growthRate * staffMultiplier * levelMultiplier * budgetFactor);
    const newDevPoints = p.developmentPoints + pointsGained;
    // Ability rises when accumulated points cross each 10-point boundary —
    // previously floor(pointsGained/10) on a weekly ~1-4 point slice, so it
    // never fired.
    const abilityGain = Math.floor(newDevPoints / 10) - Math.floor(p.developmentPoints / 10);
    const newAbility = Math.min(p.potential, p.currentAbility + abilityGain);

    return {
      ...p,
      developmentPoints: newDevPoints,
      currentAbility: newAbility,
      developmentHistory: [
        ...p.developmentHistory,
        { week: world.week ?? 0, ability: newAbility },
      ].slice(-52), // keep last 52 weeks
    };
  });

  builder.updateHeya(heyaId, {
    youthAcademy: {
      ...academy,
      prospects: updatedProspects,
    },
    funds: (heya.funds ?? 0) - (affordable ? weeklyCost : 0),
  });

  return builder.build();
}

/**
 * Promote a prospect from the academy to the heya roster.
 * This creates a new rikishi from the prospect and adds them to the heya.
 */
export function promoteIntake(world: WorldState, heyaId: string, prospectId: string): StateImpact {
  const builder = createImpactBuilder("promoteIntake");
  const heya = getHeya(world, heyaId);
  if (!heya) return builder.build();

  const academy = getYouthAcademy(heya);
  if (!academy) return builder.build();

  const prospect = academy.prospects.find((p) => p.id === prospectId);
  if (!prospect) return builder.build();

  // Roster cap (S7-38): refuse promotion into a full stable instead of
  // overshooting until the next overflow pass cleans it up.
  if ((heya.rikishiIds?.length ?? 0) >= HEYA_ROSTER_CAP) return builder.build();

  // Remove prospect from academy
  const remainingProspects = academy.prospects.filter((p) => p.id !== prospectId);

  builder.updateHeya(heyaId, {
    youthAcademy: {
      ...academy,
      prospects: remainingProspects,
      totalGraduated: academy.totalGraduated + 1,
    },
  });

  // Create a new rikishi from the prospect and add to roster
  const newRikishiId = prospectId;
  const { newRikishi } = buildPromotedRikishi(world, heya, prospect, newRikishiId, heyaId);
  const prospectPerson = prospect.personId
    ? world.personIdentities?.get(prospect.personId)
    : undefined;
  if (prospect.personId) newRikishi.personId = prospect.personId;
  if (prospectPerson) {
    newRikishi.birthYear = prospectPerson.birthDate.year;
    newRikishi.birthMonth = prospectPerson.birthDate.month;
    newRikishi.birthDay = prospectPerson.birthDate.day;
    newRikishi.age = world.year - prospectPerson.birthDate.year;
    newRikishi.origin = prospectPerson.birthPlace.region ?? prospect.region;
  }
  const uniqueName = ensureUniqueShikona({
    world,
    proposed: newRikishi.shikona,
    rng: rngFromSeed(world.seed, "academy-dedup", newRikishiId),
    config: { nationality: newRikishi.nationality },
  });
  if (uniqueName !== newRikishi.shikona) {
    newRikishi.shikona = uniqueName;
    newRikishi.name = uniqueName;
  }
  // §3 maezumo — academy graduates enter as unranked shin-deshi.
  const enrolledProspect = enrollInMaezumo(newRikishi);
  queueRikishiIdentityAndFamilyNetwork(world, builder, enrolledProspect);
  builder.addRikishi(enrolledProspect);

  // Add to heya roster
  const currentRoster = dedupeIdList(heya.rikishiIds ?? []) ?? [];
  builder.updateHeya(heyaId, {
    rikishiIds: pushUniqueId(currentRoster, newRikishiId),
  } as Partial<Heya>);

  builder.logEvent(
    "LIFECYCLE_EVENT",
    "career",
    {
      eventId: "youth_academy_promotion",
      title: "Academy Prospect Promoted",
      description: `${prospect.shikona} has been promoted from the Youth Academy to the active roster.`,
      incident: `Starting ability: ${prospect.currentAbility}, potential: ${prospect.potential}`,
    },
    { heyaId, rikishiId: newRikishiId, importance: "notable" }
  );

  return builder.build();
}

/**
 * Builds the debutant Rikishi entity for a promoted academy prospect.
 * Academy development carries over: currentAbility lifts the rolled baseline
 * and the scouting grade (prospect.potential) lifts the PA ceiling — never
 * below the promoted rikishi's starting stats.
 */
function buildPromotedRikishi(
  world: WorldState,
  heya: Heya,
  prospect: YouthProspect,
  newRikishiId: string,
  heyaId: string
): { newRikishi: Rikishi } {
  const rng = rngFromSeed(world.seed, "academy-promote", newRikishiId);
  const rank: Rank = "jonokuchi";
  const division: Division = "jonokuchi";
  const archetype = heya.trainingPhilosophy
    ? rollArchetypeWithBias(rng, heya.trainingPhilosophy)
    : rollArchetype(rng);
  const combatProfile = buildCombatProfile(archetype);
  const developmentProfile = rollDevelopmentProfile(rng, prospect.age, rank);
  const potentialPkg = rollPotential({
    rng,
    rank,
    profile: combatProfile,
    developmentProfile,
    nationality: "Japan",
  });

  const rolled = generateRikishiStats({ rng, rank, profile: combatProfile });
  const inherit = (v: number) => clampInt(v * 0.5 + prospect.currentAbility * 0.5, 10, 100);
  const rikishiStats: RikishiStats = {
    ...rolled,
    power: inherit(rolled.power),
    technique: inherit(rolled.technique),
    speed: inherit(rolled.speed),
    stamina: inherit(rolled.stamina),
    mental: inherit(rolled.mental),
    adaptability: inherit(rolled.adaptability),
    balance: inherit(rolled.balance),
    aggression: inherit(rolled.aggression),
    achievements: {
      kinboshiEarned: 0,
      ginboshiEarned: 0,
      kinboshiConceded: 0,
      ginboshiConceded: 0,
      specialPrizes: { shukunSho: 0, kantoSho: 0, ginoSho: 0 },
      // JSA opens every debutant's mochikyukin account at the symbolic ¥3.
      mochikyukinPoints: MOCHIKYUKIN_INITIAL_POINTS,
    },
  };

  const paScale = clamp(prospect.potential / 70, 0.5, 1.5);
  const paLift = (v: number, cur: number) => Math.max(clampInt(v * paScale, 10, 100), cur);
  const potential: Rikishi["potential"] = {
    stats: {
      ...potentialPkg.stats,
      power: paLift(potentialPkg.stats.power, rikishiStats.power),
      technique: paLift(potentialPkg.stats.technique, rikishiStats.technique),
      speed: paLift(potentialPkg.stats.speed, rikishiStats.speed),
      stamina: paLift(potentialPkg.stats.stamina, rikishiStats.stamina),
      mental: paLift(potentialPkg.stats.mental, rikishiStats.mental),
      adaptability: paLift(potentialPkg.stats.adaptability, rikishiStats.adaptability),
      balance: paLift(potentialPkg.stats.balance, rikishiStats.balance),
      aggression: paLift(potentialPkg.stats.aggression, rikishiStats.aggression),
      weight: paLift(potentialPkg.stats.weight, rikishiStats.weight),
      achievements: rikishiStats.achievements,
    } as RikishiStats,
    heightCm: Math.max(potentialPkg.heightCm, rolled.height),
    weightKg: Math.max(potentialPkg.weightKg, rolled.weight),
    developmentSpeed: potentialPkg.developmentSpeed,
    peakAgeOffset: potentialPkg.peakAgeOffset,
    ceilingFraction: potentialPkg.ceilingFraction,
    profile: potentialPkg.profile,
    bustFraction: potentialPkg.bustFraction,
  };

  const newRikishi = {
    ...createBaseInfo(
      newRikishiId,
      prospect.shikona,
      world.year - prospect.age,
      rank,
      50,
      division,
      "east",
      rolled.height,
      rolled.weight,
      rng,
      "Japan",
      world.year
    ),
    ...createCombatStats(rikishiStats, division, archetype, combatProfile),
    ...createCareerHistory({ careerWins: 0, careerLosses: 0, yushoCount: 0 }),
    heyaId,
    origin: prospect.region,
    isRetired: false,
    debutYear: world.year,
    potential,
    avatarConfig:
      prospect.avatarConfig ??
      generateAvatarIdentity({
        seed: newRikishiId,
        nationality: "Japan",
        role: "rikishi",
      }),
    recruitmentCohortId: `academy-${world.year}`,
    heyaHistory: [],
    lineage: {},
  } as Rikishi;

  applyPersonaAssignment(newRikishi, archetype, rng);
  return { newRikishi };
}

/**
 * Invest in the academy to increase the weekly development budget.
 */
export function investInAcademy(world: WorldState, heyaId: string, amount: number): StateImpact {
  const builder = createImpactBuilder("investInAcademy");
  const heya = getHeya(world, heyaId);
  if (!heya) return builder.build();

  const academy = getYouthAcademy(heya);
  if (!academy) return builder.build();

  if (amount <= 0) return builder.build();

  const cash = heya.funds;
  if (cash < amount) return builder.build();

  // Convert investment to weekly budget increase
  const budgetIncrease = Math.floor(amount / INVEST_COST_PER_POINT) * 1_000;

  builder.updateHeya(heyaId, {
    youthAcademy: {
      ...academy,
      budget: academy.budget + budgetIncrease,
    },
    funds: cash - amount,
  });

  builder.logManagementDecision(
    "economy",
    {
      eventId: "youth_academy_invest",
      title: "Academy Investment",
      description: `${heya.name} invested ¥${amount} in the Youth Academy.`,
      incident: `Weekly development budget increased by ¥${budgetIncrease}.`,
      money: amount,
    },
    { heyaId, importance: "minor" }
  );

  return builder.build();
}

/**
 * Hire academy staff to improve prospect development.
 */
export function hireAcademyStaff(
  world: WorldState,
  heyaId: string,
  role: AcademyStaffRole
): StateImpact {
  const builder = createImpactBuilder("hireAcademyStaff");
  const heya = getHeya(world, heyaId);
  if (!heya) return builder.build();

  const academy = getYouthAcademy(heya);
  if (!academy) return builder.build();

  // Limit one staff per role
  if (academy.staff.some((s) => s.role === role)) return builder.build();

  // Limit total staff by level
  const maxStaff = Math.min(4, academy.level);
  if (academy.staff.length >= maxStaff) return builder.build();

  const cash = heya.funds;
  if (cash < ACADEMY_STAFF_HIRE_COST) return builder.build();

  // A persistent hire sequence keeps ids (and the rng stream) unique even when
  // the same role is re-hired within one year.
  const hireSeq = academy.staffHireSeq ?? 0;
  const rng = rngFromSeed(
    world.seed,
    "academy-staff",
    `${heyaId}-${role}-${world.year}-${hireSeq}`
  );
  const firstIdx = rng.int(0, STAFF_FIRST_NAMES.length - 1);
  const lastIdx = rng.int(0, STAFF_LAST_NAMES.length - 1);
  const quality = rng.int(40, 89);

  const staffId = rng.uuid("AS");
  const personId = `person:academyStaff:${staffId}`;
  const age = rng.int(30, 60);
  builder.upsertPersonIdentity(
    createPersonIdentity({
      id: personId,
      seed: world.seed,
      birthYear: world.year - age,
      birthplaceContext: "japan_domestic",
    })
  );
  const newStaff: AcademyStaff = {
    id: staffId,
    personId,
    role,
    name: `${STAFF_LAST_NAMES[lastIdx]} ${STAFF_FIRST_NAMES[firstIdx]}`,
    quality,
    hiredAtYear: world.year,
    age,
    avatarConfig: generateAvatarIdentity({ seed: staffId, nationality: "Japan", role: "staff" }),
  };

  builder.updateHeya(heyaId, {
    youthAcademy: {
      ...academy,
      staff: [...academy.staff, newStaff],
      staffHireSeq: hireSeq + 1,
    },
    funds: cash - ACADEMY_STAFF_HIRE_COST,
  });

  builder.logManagementDecision(
    "economy",
    {
      eventId: "youth_academy_staff_hired",
      title: "Academy Staff Hired",
      description: `${newStaff.name} hired as ${role.replace("_", " ")} for ${heya.name}'s Youth Academy.`,
      incident: `Staff quality: ${quality}/100`,
    },
    { heyaId, importance: "minor" }
  );

  return builder.build();
}

/**
 * Get the maximum number of prospects the academy can hold.
 */
export function getMaxProspects(academy: YouthAcademyState): number {
  return MAX_PROSPECTS_PER_LEVEL[academy.level] ?? 3;
}

/**
 * Get the quality bonus for the academy based on its level.
 */
export function getQualityBonus(academy: YouthAcademyState): number {
  return academy.level * QUALITY_BONUS_PER_LEVEL;
}

/**
 * Get the upgrade cost for the next level.
 */
export function getUpgradeCost(academy: YouthAcademyState): number {
  if (academy.level >= MAX_ACADEMY_LEVEL) return 0;
  return ACADEMY_UPGRADE_COSTS[academy.level + 1] ?? 0;
}

/**
 * Get the maximum staff count for the academy level.
 */
export function getMaxStaff(academy: YouthAcademyState): number {
  return Math.min(4, academy.level);
}
