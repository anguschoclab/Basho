/**
 * src/engine/types/talent.ts
 * ========================
 * Talent Pool & Pipeline Types
 *
 * Defines types for the talent pool system that manages recruitment candidates.
 * These types are used throughout the recruitment and scouting systems.
 *
 * @see FogOfWarService for scouting bias and visibility
 * @see TalentPoolScouting for candidate generation
 */

import type { Id } from "@/engine/types/common";
import type { CombatArchetype, Style, CombatProfile } from "@/engine/types/combat";
import type { ScoutingBias } from "@/engine/recruitment/FogOfWarService";

/**
 * Type representing talent pool type.
 * Different sources of recruitment candidates.
 */
export type TalentPoolType = "high_school" | "university" | "foreign";

/**
 * Type representing visibility band.
 * Determines how much information is available about a candidate.
 */
export type VisibilityBand = "public" | "rumored" | "obscure" | "hidden";

/**
 * Type representing candidate availability state.
 * Current status of a candidate in the recruitment pipeline.
 */
export type CandidateAvailabilityState =
  | "available" // Available for recruitment
  | "in_talks" // In negotiations with a heya
  | "signed" // Signed to a heya
  | "locked" // Locked (cannot be recruited)
  | "withdrawn"; // Withdrawn from consideration

/**
 * Type representing suitor interest band.
 * Level of interest from a competing heya.
 */
export type SuitorInterestBand = "low" | "medium" | "high" | "all_in";

/**
 * Type representing suitor offer type.
 * Type of recruitment offer made by a competing heya.
 */
export type SuitorOfferType = "standard" | "aggressive" | "prestige_pitch" | "covert";

/**
 * Defines the structure for suitor ref.
 * Represents a competing heya's interest in a candidate.
 */
export interface SuitorRef {
  /** ID of the suitor heya. */
  heyaId: Id;
  /** Interest band level. */
  interestBand: SuitorInterestBand;
  /** Type of offer made. */
  offerType: SuitorOfferType;
  /** Deadline week for the offer. */
  deadlineWeek: number;
}

/**
 * Defines the structure for talent candidate.
 * Represents a recruit in the talent pool.
 */
export interface TalentCandidate {
  /** Unique candidate identifier. */
  candidateId: Id;
  /** Person identifier. */
  personId: Id;
  /** Pipeline that produced this candidate — drives the eligibility
   *  band-shift in pool maintenance (tsukedashi/university +2y, foreign
   *  +3y). Missing on saves written before the field was restored;
   *  migrateWorldState backfills it from pool membership. */
  poolType: TalentPoolType;
  /** Full name of the candidate. */
  name: string;
  /** Birth year. */
  birthYear: number;
  /** Region of origin. */
  originRegion: string;
  /** Amateur school program the candidate comes from (high school / university pools). */
  schoolOrigin?: string;
  /** Nationality. */
  nationality: string;
  /**
   * Canon §5.3 — rare (~5–10%) foreign-born recruit holding Japanese
   * citizenship; never consumes the heya's foreign slot.
   */
  dualCitizen?: boolean;
  /**
   * Citizenship status at recruitment — mirrors the Rikishi field
   * (§5.2–5.3). Post-2010 binding: a candidate who debuted as a foreign
   * national consumes the slot; "dual"/"native" (pre-debut citizenship)
   * are exempt.
   */
  citizenshipStatus?: "native" | "foreign" | "naturalized" | "dual";
  /** Visibility band (how much info is available). */
  visibilityBand: VisibilityBand;
  /** Reputation seed for random generation. */
  reputationSeed: number;
  /** Tags for categorization. */
  tags: string[];
  /** Combat profile (visible stats). */
  combatProfile: CombatProfile;
  /** Current availability state. */
  availabilityState: CandidateAvailabilityState;
  /** Array of competing suitors. */
  competingSuitors: SuitorRef[];

  /** Combat archetype. */
  archetype: CombatArchetype;
  /** Combat style. */
  style: Style;
  /** Potential height in cm. */
  heightPotentialCm: number;
  /** Potential weight in kg. */
  weightPotentialKg: number;
  /** Talent seed for random generation. */
  talentSeed: number;
  /** Temperament stats. */
  temperament: {
    discipline: number;
    volatility: number;
  };
  /** Whether this candidate is an amateur star. */
  isAmateurStar?: boolean;
  /**
   * Tsukedashi qualification (付け出し資格): an elite amateur credential
   * lets the recruit debut on the banzuke instead of maezumo —
   * "makushita" (national university/corporate champion) enters at Ms60,
   * "sandanme" (other national titles) at Sd80; the age gate is under-25.
   */
  tsukedashi?: "makushita" | "sandanme";
  /**
   * Year the tsukedashi credential expires (JSA: one-year window after
   * qualifying). Undefined while the credential is live or absent.
   */
  tsukedashiExpiryYear?: number;
  /** Whether this candidate is an ultra-rare emergent prodigy (1.5% chance). */
  isEmergentProdigy?: boolean;

  /**
   * Potential Ability per stat (0–100).
   * Hidden; revealed via scouting.
   */
  potentialStats?: {
    power: number;
    speed: number;
    technique: number;
    balance: number;
    stamina: number;
    mental: number;
    adaptability: number;
  };
  /**
   * Hidden development profile — revealed only at deep scouting.
   */
  developmentProfile?: "prodigy" | "standard" | "late_bloomer" | "journeyman" | "early_peaker";
  /** Development speed multiplier. */
  developmentSpeed?: number;
  /** Offset from standard peak age. */
  peakAgeOffset?: number;
  /** Fraction of potential ceiling reachable. */
  ceilingFraction?: number;
  /** Hidden bust trait — elite-PA candidates who never develop. */
  bustFraction?: number;
  /** Generation-time elite ceiling draw — marks bust eligibility even when the
   *  rolled PA landed below the elite paMean bar. Persisted so diagnostics can
   *  reconstruct the bust-eligible cohort (bust rate = busts / eligible ≈ 12%). */
  eliteCeiling?: boolean;
  /** Optional bloodline trait if inherited. */
  bloodlineTrait?: import("@/engine/types/dynasty").BloodlineTrait;
  /**
   * Persistent scouting bias that skews initial stat readings.
   * Bias is generated deterministically at candidate creation and decays
   * as scouting observations accumulate, eventually revealing true values.
   */
  scoutingBias?: ScoutingBias;
  /** Persistent avatar identity — seeded by personId so the face survives
   *  conversion to a Rikishi record. */
  avatarConfig?: import("@/engine/types/avatar").AvatarIdentity;
}

/**
 * Defines the structure for talent pool state.
 * Represents a single talent pool (e.g., high school, university, foreign).
 */
export interface TalentPoolState {
  /** Pool identifier. */
  poolId: Id;
  /** Type of pool. */
  poolType: TalentPoolType;
  /** How often this pool refreshes. */
  refreshCadence: "weekly" | "monthly" | "basho" | "yearly";
  /** Maximum number of visible candidates. */
  populationCap: number;
  /** Maximum number of hidden reserve candidates. */
  hiddenReserveCap: number;
  /** Array of visible candidate IDs. */
  candidatesVisible: Id[];
  /** Array of hidden candidate IDs. */
  candidatesHidden: Id[];
  /** Week when this pool was last refreshed. */
  lastRefreshWeek: number;
  /** Current scarcity level. */
  scarcityBand: "plentiful" | "normal" | "tight" | "scarce" | "crisis";
  /** Current quality level. */
  qualityBand: "low" | "normal" | "high" | "golden_age";
}

/**
 * Defines the structure for talent pool world state.
 * Container for all talent pools in the world.
 */
export interface TalentPoolWorldState {
  /** Version identifier for data migration. */
  version: "1.0.0";
  /** Year when the last yearly refresh occurred. */
  lastYearlyRefreshYear: number;
  /** Map of candidate IDs to candidate data. */
  candidates: Record<Id, TalentCandidate>;
  /** Map of pool types to pool states. */
  pools: Record<TalentPoolType, TalentPoolState>;

  /**
   * Player scouting data: candidate ID → scouting info.
   * Tracks how much the player has scouted each candidate.
   */
  playerScouting?: Record<Id, { scoutingLevel: number; lastScoutedWeek: number }>;

  /**
   * Tombstone of every id removed from `candidates` — candidateIds AND their
   * personIds. Aged-out prospects vanish from the pool, but events and
   * requests recorded against their personId while they were live must keep
   * resolving (ID-integrity lifetimeIds reads this list).
   */
  departedIds?: Id[];
}
