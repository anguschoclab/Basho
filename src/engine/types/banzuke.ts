/**
 * Division / Rank / Banzuke Types
 */

import type { Id } from "@/engine/types/common";

/** Type representing division. */
export type Division = "makuuchi" | "juryo" | "makushita" | "sandanme" | "jonidan" | "jonokuchi";

/** Required counts for each sanyaku rank after a banzuke update — the
 *  shape `computeVariableSanyakuCounts` returns. Defined here so both the
 *  banzuke writer and the quota logic share it without a circular reference. */
export interface SanyakuCounts {
  yokozuna: number;
  ozeki: number;
  sekiwake: number;
  komusubi: number;
  maegashira: number;
}

/** Type representing rank. */
export type Rank =
  | "yokozuna"
  | "ozeki"
  | "sekiwake"
  | "komusubi"
  | "maegashira"
  | "juryo"
  | "makushita"
  | "sandanme"
  | "jonidan"
  | "jonokuchi";

/** Type representing numbered rank. */
export type NumberedRank =
  "maegashira" | "juryo" | "makushita" | "sandanme" | "jonidan" | "jonokuchi";
/** Type representing unnumbered rank. */
export type UnnumberedRank = "yokozuna" | "ozeki" | "sekiwake" | "komusubi";

/** Type representing side. */
export type Side = "east" | "west";

/** Type representing rank position. */
export type RankPosition =
  | { rank: UnnumberedRank; side: Side; rankNumber?: never }
  | { rank: NumberedRank; rankNumber: number; side: Side };

/**
 * Type guard for ranks that carry a numeric east/west position.
 */
export function isNumberedRank(rank: Rank): rank is NumberedRank {
  return (
    rank === "maegashira" ||
    rank === "juryo" ||
    rank === "makushita" ||
    rank === "sandanme" ||
    rank === "jonidan" ||
    rank === "jonokuchi"
  );
}


/** Defines the structure for banzuke assignment. */
export interface BanzukeAssignment {
  rikishiId: Id;
  position: RankPosition;
}

/** Defines the structure for division banzuke snapshot. */
export interface DivisionBanzukeSnapshot {
  division: Division;
  slots: RankPosition[];
  assignments: BanzukeAssignment[];
}

/** Defines the structure for banzuke snapshot. */
export interface BanzukeSnapshot {
  year: number;
  bashoNumber: 1 | 2 | 3 | 4 | 5 | 6;
  divisions: Record<Division, DivisionBanzukeSnapshot>;
  /** §3 banzuke-gai — active rikishi ranked off the printed banzuke for this basho. */
  banzukeGai?: Id[];
}

/** Defines the structure for rikishi basho performance. */
export interface RikishiBashoPerformance {
  rikishiId: Id;
  division: Division;
  priorRank: RankPosition;
  wins: number;
  losses: number;
  absences?: number;
  fusenWins?: number;
  fusenLosses?: number;
  sos?: number;
}
/** Defines the structure for rank info. */
export interface RankInfo {
  rank: Rank;
  division: Division;
  nameJa: string;
  tier: number; // Lower = higher rank (1 = yokozuna)
  salary: number;
  isSanyaku: boolean;
  isSekitori: boolean;
  fightsPerBasho: number;
}


/** Defines the structure for banzuke entry. */
export interface BanzukeEntry {
  rikishiId: string;
  position: RankPosition;
  division: Division;
}

/** Defines the structure for basho performance. */
export interface BashoPerformance {
  rikishiId: string;
  wins: number;
  losses: number;
  absences?: number;
  draws?: number;
  yusho?: boolean;
  junYusho?: boolean;
  specialPrizes?: number;
  kinboshi?: number;
  opponentAvgTier?: number;
  /** WS-11 — wins against the opposite sekitori division (crossover evidence). */
  crossDivisionWins?: number;
  /** WS-11 — whether this rikishi was pulled up into a crossover card. */
  crossoverPulledUp?: boolean;
  promoteToYokozuna?: boolean;
  promoteToOzeki?: boolean;
  sekiwakeThreeBashoWins?: number;
  kimariteUsed?: Record<string, number>;
  upsetCount?: number;
  avgBoutDuration?: number;
  edgeCrisisSurvived?: number;
  comebackWins?: number;
}

/** Defines the structure for movement event. */
export interface MovementEvent {
  rikishiId: string;
  from: string;
  to: string;
  description: string;
  kind: "promotion" | "demotion" | "lateral" | "status";
  moveDistance?: number;
  isJumpPromotion?: boolean;
  isSekitoriPromotion?: boolean;
  isSanyakuPromotion?: boolean;
}

/** Defines the structure for promotion event. */
export interface PromotionEvent {
  rikishiId: string;
  from: string;
  to: string;
  description: string;
}

/** Defines the structure for demotion event. */
export interface DemotionEvent {
  rikishiId: string;
  from: string;
  to: string;
  description: string;
}
