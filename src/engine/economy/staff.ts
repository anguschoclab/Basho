import type {
  Staff,
  StaffRole,
  StaffCareerPhase,
  CompetenceBand,
  StaffReputationBand,
  StaffLoyaltyBand,
} from "@/engine/types/staff";
import { type SeededRNG, rngFromSeed } from "@/engine/core/rng";
import { generateAvatarIdentity } from "@/engine/generation/avatarGenerator";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import type { Id } from "@/engine/types/common";
import type { Heya } from "@/engine/types/heya";
import type { WorldState } from "@/engine/types/world";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { queueStaffServiceResponses } from "@/engine/uranai/interactionResponses";
import type { StateImpact } from "@/engine/core/StateImpact";
import { getHeya } from "@/engine/core/queries";
import { pushUniqueId } from "@/engine/core/idIntegrity";
import {
  STAFF_BASE_AGE,
  STAFF_AGE_RANGE,
  STAFF_APPRENTICE_AGE_THRESHOLD,
  STAFF_SENIOR_AGE_THRESHOLD,
  STAFF_DECLINING_AGE_THRESHOLD,
  STAFF_SECONDARY_COMPETENCE_CHANCE,
  STAFF_FATIGUE_RANGE,
  STAFF_BASE_MORALE,
  STAFF_MORALE_RANGE,
  STAFF_SCANDAL_EXPOSURE_RANGE,
  STAFF_SUCCESSOR_AGE_THRESHOLD,
  STAFF_SUCCESSOR_CHANCE,
  STAFF_CAPACITY_PER_STAFF,
  STAFF_FATIGUE_GAIN_MULTIPLIER,
  STAFF_OVERLOAD_THRESHOLD,
  STAFF_OVERLOAD_MORALE_PENALTY,
  STAFF_NORMAL_MORALE_PENALTY,
  STAFF_FATIGUE_RECOVERY,
  STAFF_LOW_FATIGUE_THRESHOLD,
  STAFF_MORALE_RECOVERY,
  STAFF_HIGH_MORALE_THRESHOLD,
  STAFF_MORALE_DECAY,
  STAFF_HIGH_FATIGUE_THRESHOLD,
  STAFF_MEDIUM_FATIGUE_THRESHOLD,
  STAFF_HIGH_MORALE_BONUS_THRESHOLD,
  STAFF_LOW_MORALE_PENALTY_THRESHOLD,
  STAFF_HIGH_FATIGUE_FACTOR,
  STAFF_MEDIUM_FATIGUE_FACTOR,
  STAFF_SECONDARY_COMPETENCE_MULTIPLIER,
  STAFF_ADMINISTRATOR_DISCOUNT_MULTIPLIER,
  STAFF_ASSISTANT_OYAKATA_BONUS_MULTIPLIER,
  STAFF_OYAKATA_BONUS_MULTIPLIER,
  STAFF_NUTRITIONIST_BONUS_MULTIPLIER,
  STAFF_MIN_ADMINISTRATION_DISCOUNT,
  STAFF_HIRE_COST,
  STAFF_MORALE_HIGH_MULTIPLIER,
  STAFF_MORALE_LOW_MULTIPLIER,
  STAFF_MIN_AGE_FOR_YEARS_CALC,
  STAFF_BASE_BONUS_VALUE,
} from "@/constants/engine/economy";
import {
  STAFF_VACANT_SCOUT_PENALTY,
  STAFF_VACANT_NUTRITION_PENALTY,
  STAFF_VACANT_MEDICAL_PENALTY,
} from "@/constants/engine/economic";
import { STAFF_NAME_RANDOM_RANGE } from "@/constants/engine/generation";

/**
 * Helper to roll a random band from a list of bands.
 *
 * @param rng - The seeded RNG to use
 * @param bands - The list of possible bands
 * @returns A randomly selected band
 */
function rollBand<T>(rng: SeededRNG, bands: readonly T[]): T {
  return bands[Math.floor(rng.next() * bands.length)];
}

/**
 * Generates a new staff member with randomized attributes based on a seed.
 *
 * @param seed - The base seed for world generation
 * @param role - The role of the staff member
 * @param heyaId - The ID of the heya they belong to
 * @param sequence - A sequence number for uniqueness in the RNG key
 * @returns A new Staff object
 */
export function generateStaff(seed: string, role: StaffRole, heyaId: Id, sequence: number): Staff {
  const rng = rngFromSeed(seed, "staff", `${heyaId}-${role}-${sequence}`);

  const id = rng.uuid("ST");

  const age = STAFF_BASE_AGE + Math.floor(rng.next() * STAFF_AGE_RANGE);

  let phase: StaffCareerPhase = "established";
  if (age < STAFF_APPRENTICE_AGE_THRESHOLD) phase = "apprentice";
  else if (age > STAFF_DECLINING_AGE_THRESHOLD) phase = "declining";
  else if (age > STAFF_SENIOR_AGE_THRESHOLD) phase = "senior";

  const REPUTATION_BANDS: StaffReputationBand[] = [
    "unknown",
    "questionable",
    "respected",
    "renowned",
    "legendary",
  ];
  const LOYALTY_BANDS: StaffLoyaltyBand[] = [
    "mercenary",
    "wavering",
    "stable",
    "devoted",
    "unshakable",
  ];
  const COMPETENCE_BANDS: CompetenceBand[] = [
    "feeble",
    "limited",
    "serviceable",
    "strong",
    "great",
    "dominant",
    "monstrous",
  ];

  return {
    id,
    heyaId,
    name: `Staff Member ${Math.floor(rng.next() * STAFF_NAME_RANDOM_RANGE)}`,
    role,
    age,
    careerPhase: phase,
    reputationBand: rollBand(rng, REPUTATION_BANDS) as StaffReputationBand,
    loyaltyBand: rollBand(rng, LOYALTY_BANDS) as StaffLoyaltyBand,
    competenceBands: {
      primary: rollBand(rng, COMPETENCE_BANDS) as CompetenceBand,
      secondary:
        rng.next() > STAFF_SECONDARY_COMPETENCE_CHANCE
          ? (rollBand(rng, COMPETENCE_BANDS) as CompetenceBand)
          : undefined,
    },
    fatigue: Math.floor(rng.next() * STAFF_FATIGUE_RANGE),
    morale: STAFF_BASE_MORALE + Math.floor(rng.next() * STAFF_MORALE_RANGE), // Start with good morale
    scandalExposure: Math.floor(rng.next() * STAFF_SCANDAL_EXPOSURE_RANGE),
    yearsAtBeya: Math.max(0, Math.floor(rng.next() * (age - STAFF_MIN_AGE_FOR_YEARS_CALC))),
    priorAffiliations: [],
    avatarConfig: generateAvatarIdentity({ seed: id, nationality: "Japan", role: "staff" }),
    successorEligible:
      role === "assistant_oyakata" &&
      age > STAFF_SUCCESSOR_AGE_THRESHOLD &&
      rng.next() > STAFF_SUCCESSOR_CHANCE,
  };
}

/**
 * Weekly tick for all staff members.
 * Updates fatigue and morale based on rikishi load in each heya.
 *
 * @param world - The current world state
 * @returns A StateImpact object with staff updates
 */
export function tickStaffWeek(world: WorldState): StateImpact {
  const builder = createImpactBuilder("tickStaffWeek");
  if (!world.staff || !world.heyas) return builder.build();

  for (const heya of world.heyas.values()) {
    const rikishiCount = (heya.rikishiIds || []).length;
    const staffIds = heya.staffIds || [];
    const staffCount = staffIds.length;

    const capacity = Math.max(1, staffCount * STAFF_CAPACITY_PER_STAFF);
    const overload = rikishiCount > capacity;
    const loadFactor = rikishiCount / capacity;

    // U20 staff leg: the weekly service completion also consumes staff↔rikishi
    // folklore compatibility into the bounded social-response channel.
    queueStaffServiceResponses(builder, world, heya.id);

    for (const sId of staffIds) {
      const staff = world.staff.get(sId);
      if (!staff || staff.careerPhase === "retired") continue;

      let newFatigue, newMorale;

      if (overload) {
        const fatigueGain = Math.ceil(loadFactor * STAFF_FATIGUE_GAIN_MULTIPLIER);
        newFatigue = Math.min(100, staff.fatigue + fatigueGain);
        newMorale = Math.max(
          0,
          staff.morale -
            (loadFactor > STAFF_OVERLOAD_THRESHOLD
              ? STAFF_OVERLOAD_MORALE_PENALTY
              : STAFF_NORMAL_MORALE_PENALTY)
        );
      } else {
        newFatigue = Math.max(0, staff.fatigue - STAFF_FATIGUE_RECOVERY);
        if (staff.fatigue < STAFF_LOW_FATIGUE_THRESHOLD) {
          newMorale = Math.min(100, staff.morale + STAFF_MORALE_RECOVERY);
        } else {
          newMorale = staff.morale;
        }
      }

      if (newMorale > STAFF_HIGH_MORALE_THRESHOLD && !overload) newMorale -= STAFF_MORALE_DECAY;

      builder.updateStaff(sId, { fatigue: newFatigue, morale: newMorale });
    }
  }

  return builder.build();
}

// Yearly staff aging/career-phase progression lives canonically in
// tick/phases/phase06_yearly_boundary.ts.

/**
 * Hires a new staff member for a heya.
 * Checks for sufficient funds (¥500,000 baseline).
 *
 * @param world - The current world state
 * @param heyaId - The ID of the heya hiring the staff
 * @param role - The role of the new staff member
 * @returns A StateImpact object describing the hire
 */
export function hireStaff(world: WorldState, heyaId: Id, role: StaffRole): StateImpact {
  const builder = createImpactBuilder("hireStaff");
  const heya = getHeya(world, heyaId);
  if (!heya) return builder.build();

  const HIRE_COST = STAFF_HIRE_COST;
  if (heya.funds < HIRE_COST) return builder.build();

  const newFunds = heya.funds - HIRE_COST;
  const { sequence, staff } = mintNextStaff(world, heya, role);
  if (!staff.personId) staff.personId = `person:staff:${staff.id}`;
  if (!world.personIdentities?.has(staff.personId)) {
    builder.upsertPersonIdentity(
      createPersonIdentity({
        id: staff.personId,
        seed: world.seed,
        birthYear: world.year - staff.age,
        birthplaceContext: "japan_domestic",
      })
    );
  }

  const newStaffIds = pushUniqueId(heya.staffIds || [], staff.id);

  builder.updateHeya(heyaId, {
    funds: newFunds,
    staffIds: newStaffIds,
    staffHireSeq: sequence,
  });
  builder.addStaff(staff);

  return builder.build();
}

/**
 * Mint the next staff record for a heya. The persistent `staffHireSeq`
 * high-water mark survives mid-list removals (a length-based sequence would
 * re-mint the surviving member's id); the collision loop additionally heals
 * legacy saves where a removal already happened under the old scheme — a
 * colliding mint is deterministically bumped until free.
 */
export function mintNextStaff(
  world: WorldState,
  heya: Heya,
  role: StaffRole
): { sequence: number; staff: Staff } {
  let sequence = (heya.staffHireSeq ?? heya.staffIds?.length ?? 0) + 1;
  let staff = generateStaff(world.seed, role, heya.id, sequence);
  while (world.staff.has(staff.id) || (heya.staffIds ?? []).includes(staff.id)) {
    sequence++;
    staff = generateStaff(world.seed, role, heya.id, sequence);
  }
  return { sequence, staff };
}

/**
 * Fires an existing staff member from a heya.
 * Removes them from both the heya's roster and the world's staff collection.
 *
 * @param world - The current world state
 * @param heyaId - The ID of the heya firing the staff
 * @param staffId - The ID of the staff member to fire
 * @returns A StateImpact object describing the firing
 */
export function fireStaff(world: WorldState, heyaId: Id, staffId: string): StateImpact {
  const builder = createImpactBuilder("fireStaff");
  const heya = getHeya(world, heyaId);
  if (!heya) return builder.build();

  const staff = world.staff.get(staffId);
  // P2: severance = 3 months' wage for contracted staff.
  const severance = staff?.wageYen ? staff.wageYen * 3 : 0;

  // Remove from heya list + posts
  const newStaffIds = (heya.staffIds || []).filter((id) => id !== staffId);
  const posts = { ...(heya.staffPosts ?? {}) };
  if (staff?.role && posts[staff.role]) {
    posts[staff.role] = {
      ...posts[staff.role],
      filledIds: posts[staff.role].filledIds.filter((id) => id !== staffId),
    };
  }
  builder.updateHeya(heyaId, {
    staffIds: newStaffIds,
    staffPosts: posts,
    funds: severance > 0 ? Math.round(heya.funds - severance) : heya.funds,
  });

  // Remove from world
  builder.removeStaff(staffId);

  return builder.build();
}

/**
 * Calculates aggregate staff bonuses for a specific heya.
 * Staff bonuses stack and are influenced by efficiency (fatigue and morale).
 *
 * @param world - The current world state
 * @param heyaId - The ID of the heya
 * @returns The calculated StaffBonuses
 */
export interface StaffBonuses {
  technique: number; // e.g. 1.15
  conditioning: number; // e.g. 1.10
  medical: number; // e.g. 1.20
  scouting: number; // e.g. 1.10
  administration: number; // e.g. 0.90 (cost reduction)
  diet: number; // e.g. 1.15 (diet outcome quality)
}

const BAND_VALUES: Record<CompetenceBand, number> = {
  feeble: 0.01,
  limited: 0.05,
  serviceable: 0.1,
  strong: 0.15,
  great: 0.2,
  dominant: 0.3,
  monstrous: 0.5,
};

const ROLE_HANDLERS: Record<StaffRole, (b: StaffBonuses, val: number) => void> = {
  oyakata: (b, val) => {
    b.technique += val * STAFF_OYAKATA_BONUS_MULTIPLIER;
    b.conditioning += val * STAFF_OYAKATA_BONUS_MULTIPLIER;
    b.medical += val * STAFF_OYAKATA_BONUS_MULTIPLIER;
    b.scouting += val * STAFF_OYAKATA_BONUS_MULTIPLIER;
    b.administration -=
      val * STAFF_OYAKATA_BONUS_MULTIPLIER * STAFF_ADMINISTRATOR_DISCOUNT_MULTIPLIER;
  },
  technique_coach: (b, val) => (b.technique += val),
  conditioning_coach: (b, val) => (b.conditioning += val),
  nutritionist: (b, val) => {
    b.medical += val * STAFF_NUTRITIONIST_BONUS_MULTIPLIER;
    b.conditioning += val * STAFF_NUTRITIONIST_BONUS_MULTIPLIER;
    b.diet += val;
  },
  medical_staff: (b, val) => (b.medical += val),
  scout: (b, val) => (b.scouting += val),
  administrator: (b, val) => (b.administration -= val * STAFF_ADMINISTRATOR_DISCOUNT_MULTIPLIER),
  assistant_oyakata: (b, val) => {
    b.technique += val * STAFF_ASSISTANT_OYAKATA_BONUS_MULTIPLIER;
    b.conditioning += val * STAFF_ASSISTANT_OYAKATA_BONUS_MULTIPLIER;
    b.medical += val * STAFF_ASSISTANT_OYAKATA_BONUS_MULTIPLIER;
  },
};

export function getHeyaStaffBonuses(world: WorldState, heyaId: Id): StaffBonuses {
  const heya = getHeya(world, heyaId);
  const bonuses: StaffBonuses = {
    technique: STAFF_BASE_BONUS_VALUE,
    conditioning: STAFF_BASE_BONUS_VALUE,
    medical: STAFF_BASE_BONUS_VALUE,
    scouting: STAFF_BASE_BONUS_VALUE,
    administration: STAFF_BASE_BONUS_VALUE,
    diet: STAFF_BASE_BONUS_VALUE,
  };

  if (!heya) return bonuses;

  for (const staffId of heya.staffIds ?? []) {
    const staff = world.staff.get(staffId);
    if (!staff || staff.careerPhase === "retired") continue;

    const fatigueFactor =
      staff.fatigue > STAFF_HIGH_FATIGUE_THRESHOLD
        ? STAFF_HIGH_FATIGUE_FACTOR
        : staff.fatigue > STAFF_MEDIUM_FATIGUE_THRESHOLD
          ? STAFF_MEDIUM_FATIGUE_FACTOR
          : 1.0;
    const moraleFactor =
      staff.morale > STAFF_HIGH_MORALE_BONUS_THRESHOLD
        ? STAFF_MORALE_HIGH_MULTIPLIER
        : staff.morale < STAFF_LOW_MORALE_PENALTY_THRESHOLD
          ? STAFF_MORALE_LOW_MULTIPLIER
          : 1.0;
    const efficiency = fatigueFactor * moraleFactor;

    const primaryBonus = BAND_VALUES[staff.competenceBands.primary] * efficiency;
    const secondaryBonus = staff.competenceBands.secondary
      ? BAND_VALUES[staff.competenceBands.secondary] *
        STAFF_SECONDARY_COMPETENCE_MULTIPLIER *
        efficiency
      : 0;

    const totalStaffBonus = primaryBonus + secondaryBonus;

    const handler = ROLE_HANDLERS[staff.role];
    if (handler) {
      handler(bonuses, totalStaffBonus);
    }
  }

  // Clamping
  bonuses.administration = Math.max(STAFF_MIN_ADMINISTRATION_DISCOUNT, bonuses.administration); // Max 30% discount

  // P2 vacant-post penalties: a capped post with zero filled performs below
  // baseline — no scout slows intel gathering, no nutritionist blunts diet
  // outcomes, no medical staff slows recovery.
  if (countFilledPosts(world, heya, "scout") === 0) bonuses.scouting *= STAFF_VACANT_SCOUT_PENALTY;
  if (countFilledPosts(world, heya, "nutritionist") === 0)
    bonuses.diet *= STAFF_VACANT_NUTRITION_PENALTY;
  if (countFilledPosts(world, heya, "medical_staff") === 0)
    bonuses.medical *= STAFF_VACANT_MEDICAL_PENALTY;

  return bonuses;
}

/** Filled count for a post — staffPosts map when present, staffIds fallback. */
function countFilledPosts(world: WorldState, heya: Heya, role: StaffRole): number {
  const posts = heya.staffPosts?.[role];
  if (posts) return posts.filledIds.length;
  return (heya.staffIds ?? []).filter((id) => world.staff.get(id)?.role === role).length;
}
