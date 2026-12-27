/**
 * Training Types
 */

import type { Id } from "@/engine/types/common";

/** Type representing training intensity. */
export type TrainingIntensity = "conservative" | "balanced" | "intensive" | "punishing";
/** Type representing training focus. */
export type TrainingFocus = "power" | "speed" | "technique" | "balance" | "neutral";
/** Type representing style bias. */
export type StyleBias = "oshi" | "yotsu" | "neutral";
/** Type representing recovery emphasis. */
export type RecoveryEmphasis = "low" | "normal" | "high";
/** Type representing focus mode. */
export type FocusMode = "develop" | "push" | "protect" | "rebuild";
/** Type representing individual focus type. */
export type IndividualFocusType = FocusMode;

/**
 * P2 Phase O: Drill-based Weekly Planning
 */
export type DrillType =
  "asageiko" | "butsukari" | "teppo" | "moushi-ai" | "shindo" | "shiko" | "none";

/** Map of day index (1-6, Mon-Sat) to DrillType */
export type DaySchedule = Record<number, DrillType>;

/** Defines the structure for training profile. */
export interface TrainingProfile {
  intensity: TrainingIntensity;
  focus: TrainingFocus;
  styleBias: StyleBias;
  recovery: RecoveryEmphasis;
}

/** Defines the structure for individual focus. */
export interface IndividualFocus {
  rikishiId: Id;
  focusType: FocusMode;
}

/** A scheduled degeiko (inter-heya keiko) visit, consumed by the weekly phase. */
export interface DegeikoSession {
  targetHeyaId: Id;
  week: number;
  rikishiIds: Id[];
}

/** Defines the structure for heya training state. */
export interface HeyaTrainingState {
  heyaId: Id;
  activeProfile: TrainingProfile;
  focusSlots: IndividualFocus[];
  /**
   * P2 Extension: Granular weekly drill plans.
   * If a rikishi has a plan here, it overrides/augments the passive activeProfile growth.
   */
  weeklyPlan?: Record<Id, DaySchedule>;
  /** Pending degeiko visit at another heya (W I). */
  pendingDegeiko?: DegeikoSession | null;
}

/**
 * Weekly training stat delta — pure telemetry for one rikishi's training
 * week. Stored in the bounded `world.training.weeklyStatDeltas` channel
 * (player heya only, overwritten weekly) instead of the narrative event
 * log: these were ~30% of all event volume and rendered as non-narrative
 * noise. The digest's Training Report is the canonical consumer.
 */
export interface WeeklyTrainingDelta {
  year: number;
  week: number;
  heyaId: Id;
  rikishiId: Id;
  shikona: string;
  focus: TrainingFocus;
  intensity: TrainingIntensity;
  /** Only stats whose absolute delta reached 0.05 — signed, rounded to 2dp. */
  deltas: Record<string, number>;
}

/**
 * Sparring Partnership Types
 * ============================
 * Types for intra-heya sparring partnerships that produce chemistry bonuses.
 */

export type SparringChemistry = "friction" | "rut" | "neutral";

/** Defines the structure for a sparring pair between two rikishi. */
export interface SparringPair {
  /** Canonical pair key: smallerId|largerId */
  key: string;
  /** First rikishi ID (smaller ID) */
  aId: Id;
  /** Second rikishi ID (larger ID) */
  bId: Id;
  /** Current chemistry state */
  chemistry: SparringChemistry;
  /** Number of weeks this pair has been sparring together */
  weeksActive: number;
  /** Week when this pair was established */
  establishedWeek: number;
}

/** W AB6 — one resolved practice-series pairing: who fought, how many
 *  bouts, how many the `aId` side won. Cosmetic resolution only — no
 *  stat/fatigue effects beyond degeiko's existing flat gains. */
export interface KeikoPairing {
  aId: Id;
  bId: Id;
  aWins: number;
  bouts: number;
}

/** W AB6 — a persisted practice-session report. The honest substrate for
 *  keiko media: scorelines are resolved by seeded sim and persisted BEFORE
 *  any coverage exists, so the press can only report what actually happened.
 *  `visitorHeyaId` null marks intra-heya keiko. */
export interface KeikoReport {
  week: number;
  year: number;
  hostHeyaId: Id;
  visitorHeyaId: Id | null;
  pairings: KeikoPairing[];
}

/** Defines the structure for sparring state at the heya level. */
export interface SparringState {
  /** Heya ID for this sparring state */
  heyaId: Id;
  /** Map of pair keys to SparringPair data */
  pairs: Record<string, SparringPair>;
  /** Keiko (cross-heya) exchange partner ID (for future Phase 2) */
  keikoPartnerId?: Id;
  /** Number of weeks keiko exchange has been active (for future Phase 2) */
  keikoWeeksActive?: number;
}
