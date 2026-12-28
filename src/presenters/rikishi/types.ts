/**
 * Rikishi DTO Types
 * =================
 * Decomposed UIRikishi interface following SRP.
 * Each DTO represents a distinct domain of rikishi data.
 */

import type { Id } from "@/engine/types/common";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Rank, Division, Side } from "@/engine/types/banzuke";
import type { Style, CombatArchetype } from "@/engine/types/combat";
import type { RikishiDescriptor, PotentialBand } from "@/engine/narrative/descriptorBands";
import type { SalaryBreakdown } from "@/engine/economy/awards";
import type { AvatarConfig, AvatarRenderData } from "@/engine/types/avatar";
import type { KeshoMawashi, YokozunaTsuna } from "@/engine/types/keshoMawashi";
import type { AgeBand, WeightBand, HeightBand } from "@/engine/narrative/NarrativeBands";
import type { RikishiLoyaltyBand } from "@/engine/npc/agency/types";

// ============================================================================
// Core DTOs
// ============================================================================

/** Identity fields - who the rikishi is */
export interface RikishiIdentityDTO {
  id: Id;
  shikona: string;
  realName: string;
  heyaId: Id;
  heyaName: string;
  isPlayerOwned: boolean;
  age: number;
  debutYear?: number;
  yearsActive?: number;
  nationality: string;
  origin: string;
  /** Public civil birth date, ISO-formatted when known. */
  birthDateLabel?: string;
  /** Observer-safe birthplace label; no coordinates, timezone, or birth hour. */
  birthplaceLabel?: string;
  birthplacePrecision?: "unknown" | "region" | "city" | "exact" | "country";
  height: number;
  weight: number;
}

/** Rank and division information */
export interface RikishiRankDTO {
  rank: Rank;
  rankLabel: string;
  rankLabelJa: string;
  rankNumber: number;
  division: Division;
  side: Side;
  isYokozuna: boolean;
}

/** Combat style and archetype */
export interface RikishiStyleDTO {
  style: Style;
  styleName: string;
  archetypeName: string;
  combatArchetype?: CombatArchetype;
  preferredGrip: string;
  preferredGripDepth: string;
}

/** Current condition and status */
export interface RikishiStatusDTO {
  isRetired: boolean;
  isInjured: boolean;
  /** W AB5 — foreign-slot trainee awaiting registration (badge surface). */
  isTrainee?: boolean;
  injurySummary: string;
  condition: number;
  motivation: number;
  fatigue: number;
  councilWarnings: number;
  /** Weekly agency disposition band (undefined until first weekly evaluation). */
  loyaltyBand?: RikishiLoyaltyBand;
  /** Effective diet — per-rikishi override or the heya regimen (P3). */
  diet?: string;
  /** Per-rikishi effort level (P3). */
  effortLevel?: "light" | "standard" | "hard";
  /** Individual training focus this week, if assigned (P3 dense roster). */
  trainingFocus?: string;
}

/** Performance bands (power, technique, etc.) */
export interface RikishiBandsDTO {
  powerBand: string;
  techniqueBand: string;
  speedBand: string;
  balanceBand: string;
  momentum: number;
  careerPhase: string;
  ageBand: AgeBand;
  weightBand: WeightBand;
  heightBand: HeightBand;
}

/** Career statistics */
export interface RikishiCareerDTO {
  currentBashoWins: number;
  currentBashoLosses: number;
  currentBashoRecord: string;
  /** Wins needed to achieve kachi-koshi (0 if already achieved) */
  kachiNokori: number | null;
  careerWins: number;
  careerLosses: number;
  careerAbsences: number;
  careerRecord: string;
  careerYusho: number;
  consecutiveYusho: number;
  streak: number;
  streakLabel: string;
  winPercentage: number;
  avgRankLabel: string;
  /** Per-division career W-L ledger (engine-tracked, all six divisions). */
  divisionRecords?: Rikishi["divisionRecords"];
}

/** Perceived stat labels (UI display) */
export interface RikishiPerceivedStatsDTO {
  strength: string;
  technique: string;
  speed: string;
  stamina: string;
  mental: string;
  adaptability: string;
  balance: string;
}

/** Descriptors and potential */
export interface RikishiDescriptorDTO {
  descriptor: RikishiDescriptor;
  potentialBand: PotentialBand;
  conditionDescriptor: string;
  moraleDescriptor: string;
  potentialDescriptor: string;
  ageDescriptor: string;
  weightDescriptor: string;
  heightDescriptor: string;
}

/** Top rival information */
export interface UIRivalEntry {
  opponentId: string;
  opponentShikona: string;
  wins: number;
  losses: number;
  record: string;
  totalBouts: number;
  heat: number;
  tone: string;
  streak: number;
}

/** Rivals data */
export interface RikishiRivalsDTO {
  topRivals: UIRivalEntry[];
}

/** Kimarite (winning technique) preferences */
export interface RikishiKimariteDTO {
  favoredKimarite: string[];
  favoredKimariteDetailed: { kimarite: string; percentage: number; wins: number }[];
  favoredKimariteDisplay: string;
}

/** Personality and traits */
export interface RikishiPersonalityDTO {
  personalityTraits: string[];
}

/** Special prizes and achievements */
export interface RikishiAchievementsDTO {
  specialPrizes: {
    shukunSho: number;
    kantoSho: number;
    ginoSho: number;
  };
  achievements: {
    kinboshiEarned: number;
    ginboshiEarned: number;
    kinboshiConceded: number;
    ginboshiConceded: number;
    mochikyukinPoints: number;
  };
}

/** Salary and financial */
export interface RikishiEconomicsDTO {
  salaryBreakdown: SalaryBreakdown;
  totalEarnings: number;
  cash: number;
  retirementFund: number;
  careerKenshoWon: number;
  kinboshiCount: number;
  popularity: number;
  currentBashoEarnings: number;
  careerEndorsements: number;
  careerPatronage: number;
}

/** Kesho-mawashi and visual customization */
export interface RikishiVisualDTO {
  avatar?: AvatarRenderData;
  avatarConfig?: AvatarConfig;
  keshoMawashi?: KeshoMawashi;
  yokozunaTsuna?: YokozunaTsuna;
  hasKeshoMawashi: boolean;
}

/** Citizenship and career data */
export interface RikishiCareerDataDTO {
  careerHistory: unknown[];
  milestones: unknown[];
  citizenshipStatus: string;
  yearsToNaturalization: number;
  consecutiveStrongOzeki: number;
  consecutiveStrongSekiwake: number;
  sekiwakeThreeBashoWins?: number;
  consecutiveMakeKoshi?: number;
  consecutiveKyujo?: number;
  consecutiveKachiKoshi?: number;
  consecutiveBashoFought?: number;
  firstFromOriginThisBasho?: boolean;
  siblingIds?: string[];
  schoolOrigin?: string;
  practicePartners?: string[];
  weightJourney?: {
    targetKg: number;
    progressKg: number;
    stalled: boolean;
    phases: string[];
  };
  oversleptBasho?: { bashoName: string; day: number; year: number } | null;
  wasDemotedFromOzeki?: boolean;
}

/** Lineage (mentor/mentee relationships) */
export interface RikishiLineageDTO {
  mentorId?: Id;
  mentorName?: string;
  menteeNames?: string[];
}

/** Head-to-head records */
export interface RikishiH2HDTO {
  h2h?: Record<string, { wins: number; losses: number; streak: number }>;
}

/** Kihaku (fighting spirit) score and label */
export interface RikishiKihakuDTO {
  /** 0-100 fighting spirit score (50 = neutral default) */
  kihakuIsenScore: number;
  /** Human-readable tier label */
  label: string;
}

// ============================================================================
// Composite DTO
// ============================================================================

/** Complete rikishi DTO - composed of all smaller DTOs */
export interface UIRikishiDTO
  extends
    RikishiIdentityDTO,
    RikishiRankDTO,
    RikishiStyleDTO,
    RikishiStatusDTO,
    RikishiBandsDTO,
    RikishiCareerDTO,
    RikishiDescriptorDTO,
    RikishiRivalsDTO,
    RikishiKimariteDTO,
    RikishiPersonalityDTO,
    RikishiAchievementsDTO,
    RikishiEconomicsDTO,
    RikishiVisualDTO,
    RikishiCareerDataDTO,
    RikishiLineageDTO,
    RikishiH2HDTO,
    RikishiKihakuDTO {
  perceivedStats: RikishiPerceivedStatsDTO;
}

// ============================================================================
// Legacy Compatibility
// ============================================================================

/** Type alias for UIRikishiDTO for backward compatibility. */
export type UIRikishi = UIRikishiDTO;

/** Rank delta for roster entries */
export interface UIRankDelta {
  type: "new" | "unchanged" | "up" | "down";
  steps: number;
}

/** Roster entry (lighter projection for banzuke/roster views) */
export interface UIRosterEntry {
  id: Id;
  shikona: string;
  heyaId: Id;
  isPlayerOwned: boolean;
  rank: Rank;
  rankLabel: string;
  rankLabelJa: string;
  rankNumber?: number;
  division: Division;
  side: Side;
  record: string;
  careerRecord: string;
  currentBashoWins: number;
  currentBashoLosses: number;
  /** Wins needed to achieve kachi-koshi (0 if already achieved) */
  kachiNokori: number | null;
  careerWins: number;
  careerLosses: number;
  careerAbsences: number;
  isInjured: boolean;
  /** W AB5 — foreign-slot trainee awaiting registration (badge surface). */
  isTrainee?: boolean;
  condition: number;
  fatigue: number;
  powerBand: string;
  techniqueBand: string;
  speedBand: string;
  balanceBand: string;
  momentum: number;
  potentialBand: PotentialBand;
  keshoMawashi?: KeshoMawashi;
  avatar?: AvatarRenderData;
  avatarConfig?: AvatarConfig;
  rankDelta?: UIRankDelta;
  archetypeLabel?: string;
  consecutiveStrongOzeki: number;
  consecutiveStrongSekiwake: number;
  sekiwakeThreeBashoWins?: number;
  consecutiveMakeKoshi?: number;
  consecutiveKyujo?: number;
  consecutiveKachiKoshi?: number;
  consecutiveBashoFought?: number;
  firstFromOriginThisBasho?: boolean;
  siblingIds?: string[];
  schoolOrigin?: string;
  practicePartners?: string[];
  councilWarnings: number;
  streakLabel: string;
  winPercentage: number;
  citizenshipStatus: string;
  yearsToNaturalization: number;
  weightJourney?: {
    targetKg: number;
    progressKg: number;
    stalled: boolean;
    phases: string[];
  };
  oversleptBasho?: { bashoName: string; day: number; year: number } | null;
  wasDemotedFromOzeki?: boolean;
}
