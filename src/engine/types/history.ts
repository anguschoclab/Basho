import type { Rank, Division } from "@/engine/types/banzuke";
import type { DrawOutcomeType } from "@/engine/types/combat";
import type { Id } from "@/engine/types/common";

/** One cell of a rikishi's hoshitori (star chart) for a single day. */
export interface DayResult {
  day: number;
  outcome: "win" | "loss" | "absence" | "draw";
  drawType?: DrawOutcomeType;
  isKinboshi?: boolean;
  isGinboshi?: boolean;
  opponentId?: Id;
  kimarite?: string;
}

/**
 * Immutable snapshot of a Rikishi's performance in a single basho.
 */
export interface CareerSnapshot {
  id: string;
  bashoId: string;
  year: number;
  month: number;
  bashoName: string;

  rank: Rank;
  division: Division;
  rankNumber: number;
  side: "east" | "west";

  wins: number;
  losses: number;
  absences: number;
  draws?: number;

  isYusho: boolean;
  isJunYusho: boolean;
  specialPrizes: {
    shukunsho: boolean;
    kantosho: boolean;
    ginosho: boolean;
  };

  weight: number;
  /** Canonical [-5,+5] momentum at basho end (career snapshot, pass-through). */
  momentum: number;

  /** Stat sheet at the moment this basho closed — drives CA progression
   *  charts. Bounded by the 6-entry career history window. */
  stats?: import("@/engine/types/rikishi").RikishiStats;

  /** Cumulative career earnings (¥) at the moment this snapshot was taken. */
  totalEarningsAtBasho?: number;

  /** Per-day hoshitori results for this basho (15 cells max; playoff days excluded). */
  dayResults?: DayResult[];
}

/**
 * Significant career event.
 */
export interface Milestone {
  id: string;
  type:
    | "promotion"
    | "yusho"
    | "special_prize"
    | "kinboshi"
    | "stats_record"
    | "retirement"
    | "shikona_change"
    | "ozeki_demotion_comeback_yusho"
    | "iron_man_streak"
    | "origin_first";
  title: string;
  description: string;
  date: { year: number; month: number };
}

/** Tenure achievements. */
export interface OyakataAchievements {
  titlesWon: number;
  rekishiProducedCount: number;
  highestStudentRank?: Rank;
  sekitoriCount: number;
  specialAwards?: string[];
}

/**
 * Historical record of an Oyakata's tenure leading a stable.
 */
export interface HistoricalOyakata {
  oyakataId: Id;
  name: string;
  generation: number;
  startYear: number;
  endYear?: number;

  // Tenure Achievements
  achievements: OyakataAchievements;

  notes?: string;
}

/**
 * Per-year aggregate for a retired rikishi's career.
 */
export interface CareerYearAggregate {
  year: number;
  division: Division;
  rank: Rank;
  wins: number;
  losses: number;
  yusho: number;
  junYusho: number;
  sansho: number;
}

/**
 * Compact summary replacing full Rikishi in historicalRikishi after year-end pruning.
 * Contains enough data for retired-rikishi listings, stable/history pages, career summaries,
 * retirement-age metrics, Hall of Fame, and lineage/legacy references without the full
 * Rikishi object's heavy fields (stats, h2h, combatProfile, etc.).
 */
export interface RetiredRikishiSummary {
  id: Id;
  shikona: string;
  birthYear: number;
  /** Year of professional debut — carried over so archived careers stay anchored. */
  debutYear?: number;
  heyaId: Id;
  origin?: string;
  /** Canonical persistent human identity carried through archival and later roles. */
  personId?: string;

  /** Persistent avatar identity — carried over so archived faces stay stable. */
  avatarConfig?: import("@/engine/types/avatar").AvatarIdentity;
  /** Carried over for avatar identity regeneration (stored identity normally wins). */
  nationality?: string;
  /** Body weight (kg) at retirement — cosmetic, keeps avatar fullness in archives. */
  weight?: number;

  // Career totals
  careerWins: number;
  careerLosses: number;
  yushoCount: number;
  junYushoCount: number;
  sanshoCount: number;
  kinboshiCount: number;
  totalEarnings: number;

  // Peak
  peakRank: Rank;
  peakRankYear: number;
  peakDivision: Division;
  /** Lifetime basho counts at sanyaku / makuuchi — carried from the live
   *  rikishi's counters so archived careers keep founding-bar evidence. */
  sanyakuBashoCount?: number;
  makuuchiBashoCount?: number;
  /** Lifetime sekitori (makuuchi+juryo) basho — succession inherit-bar leg. */
  sekitoriBashoCount?: number;

  // Retirement
  retirementYear: number;
  retirementReason: string;
  isRetired: true;
  /** Died in active service (W AA16) — memorial careers, no oyakata conversion. */
  deceased?: true;
  deathYear?: number;

  /** Highest CA (0–200) reached over the career — for the "reached potential" verdict. */
  peakAbility?: number;
  /** PA ceiling (0–200) the career was measured against. */
  potentialAbility?: number;

  // Per-year aggregates
  yearlyAggregates: CareerYearAggregate[];

  // Lineage/legacy
  lineage?: import("@/engine/types/rikishi").Rikishi["lineage"];
  bloodlineTraitId?: string;

  // Marker for type narrowing (distinguish from full Rikishi)
  isSummary: true;
}

/**
 * Historical record of a closed/defunct Heya.
 */
export interface HistoricalHeya {
  id: Id;
  name: string;
  foundationYear: number;
  extinctYear: number;
  lastMasterId: Id;
  lineage: HistoricalOyakata[];
  totalYusho: number;
  ichimon?: string;
  reasonForClosure: "merger" | "bankruptcy" | "scandal" | "retirement";
}
