/**
 * AI / Oyakata Personality Types
 */

import type { Id } from "@/engine/types/common";
import type { AvatarConfig } from "@/engine/types/avatar";
import type { OyakataMemory } from "@/engine/npc/types";

/** Mood state for an Oyakata — affects training intensity and decision risk. */
export type OyakataMood =
  | "content"
  | "determined"
  | "anxious"
  | "frustrated"
  | "furious"
  | "obsessed"
  | "defeated"
  | "inspired";

/** Type representing oyakata archetype. */
export type OyakataArchetype =
  | "traditionalist"
  | "scientist"
  | "gambler"
  | "nurturer"
  | "tyrant"
  | "strategist"
  | "strict"
  | "indulgent";

/**
 * Canonical manager traits (plan-d4440296c7a233a4 §3 C1 — binding).
 * All values in [0,1], quantized to 3 decimals at generation, immutable for a
 * sitting manager. Traits clamp to [0.02, 0.98] — never exact 0/1, so no
 * behavioral dimension is ever truly absent (canon: biased, not binary).
 * Replaces the legacy 5-trait 0–100 OyakataTraits entirely.
 */
export interface ManagerTraits {
  // Strategic
  riskTolerance: number;
  patience: number;
  pipelineBias: number;
  starBias: number;
  recoveryBias: number;
  identityRigidity: number;
  financeDiscipline: number;
  facilityAmbition: number;
  // Talent evaluation
  scoutingConfidence: number;
  upsideChasing: number;
  varianceAversion: number;
  loyalty: number;
  // Foreign policy
  foreignSlotAggression: number;
  dualCitizenPreference: number;
  // Governance & ethics
  governanceDeference: number;
  welfareSensitivity: number;
}

/** Typed manager quirk ids (C1) — the closed pool quirks are drawn from. */
export type ManagerQuirkId =
  | "old_school_stickler"
  | "gamblers_instinct"
  | "welfare_hawk"
  | "discipline_hawk"
  | "media_operator"
  | "sleeper_scout"
  | "nepotist"
  | "weight_cutter"
  | "keiko_romantic"
  | "cold_pragmatist"
  | "family_first"
  | "numbers_guy"
  | "foreign_talent_believer"
  | "domestic_only_traditionalist"
  | "regional_loyalist"
  | "contrarian"
  | "injury_paranoid"
  | "prospect_hoarder"
  | "facility_maximalist";

/** Measured record of a reign (C1) — drives §16.1 triggers and §16.3 inheritance. */
export interface TenureRecord {
  startedYear: number;
  /** Tick-precision tenure measurement (C1 addition). */
  startedWeek: number;
  bashoServed: number;
  championships: number;
  sekitoriProduced: number;
  sanyakuProduced: number;
  ozekiProduced: number;
  yokozunaProduced: number;
  insolvencyEvents: number;
  majorScandals: number;
  forcedMergers: number;
  boardSeatsWon?: number;
}

/** Succession lifecycle stage — set by DynastyService.tickSuccessionCheck based on oyakata age. */
export type SuccessionReadiness = "stable" | "transitioning" | "mandatory";

/** Defines the structure for oyakata. */
export interface Oyakata {
  id: Id;
  heyaId: Id;
  name: string;
  shikona: string;
  age: number;
  archetype: OyakataArchetype;
  traits: ManagerTraits;

  /** Canonical persistent human identity shared with the former rikishi role. */
  personId?: string;
  formerShikona?: string;
  formerRikishiId?: string;
  backstoryId?: string;
  highestRank?: string;
  yearsInCharge: number;
  stats?: { scouting: number; training: number; politics: number };
  personality?: string;

  /** Dynamic mood — required since the schema canonicalization (L1); transition logic lands in L6 (C8). */
  mood: OyakataMood;
  /** Exactly 1–2 unique typed quirks, immutable after generation (C1 invariant). */
  quirks: ManagerQuirkId[];
  /** Immutable rivalry sensitivity in [0,1] — keys the spite premium at >= 0.70 (C1). */
  rivalrySensitivity: number;
  avatarConfig?: AvatarConfig; // NEW: Procedural avatar configuration

  isEmeritus?: boolean; // Retired elders who stay in the registry

  /** Body weight (kg) carried over from the rikishi record at conversion — cosmetic, drives avatar fullness only. */
  weight?: number;

  /**
   * Elder status kind. "toshiyori" (default/undefined) holds a myoseki share;
   * "jun_toshiyori" is a temporary no-stock status for sanyaku+ retirees
   * (junToshiyoriExpiryYear bounds it); "ichidai_toshiyori" is a
   * one-generation non-transferable name for great yokozuna;
   * "sanyo" is the post-mandatory-retirement consultant status — the elder
   * stays in the JSA registry as an advisor until 70 (sanyoExpiryYear).
   */
  elderStatus?: "toshiyori" | "jun_toshiyori" | "ichidai_toshiyori" | "sanyo";
  /** Year a jun-toshiyori appointment lapses (5y yokozuna / 3y others). */
  elderExpiryYear?: number;
  /** Year a sanyo (consultant) appointment lapses — the elder's 70th birthday. */
  sanyoExpiryYear?: number;

  /** Drama Pass (Initiative 4) */
  grudges?: Id[]; // Heya or Oyakata IDs this person hates

  /** Phase 5: Succession Planning */
  successorCandidateId?: Id; // Pre-designated successor rikishi (can be set at any time)
  successionReadiness?: SuccessionReadiness; // Lifecycle stage set by DynastyService.tickSuccessionCheck
  retirementYear?: number; // Set when succession is triggered

  /** WS5 — measured record of this reign; drives §16.1 triggers and §16.3 trait inheritance. */
  tenure?: TenureRecord;

  /** True when this oyakata is a JSA-appointed caretaker holding the stable temporarily. */
  isCaretaker?: boolean;

  /**
   * AI Agent Architecture Components (Canon Directive 2026.04)
   * Implements "Skeptical Memory" and "Background Consolidation".
   * Extended by the unified AI layer for plans, opponent models, and decision history.
   */
  memory?: OyakataMemory;
}

/** Configuration provided by the player at new-game wizard — applied to their oyakata on world creation. */
export interface OyakataCreationConfig {
  /** Player-chosen toshiyori (elder) name */
  name: string;
  /** ID into OYAKATA_BACKSTORIES constant — e.g. "yokozuna_champion" */
  backstoryId: string;
  /** Optional ichimon (faction) ID selected in wizard step 2 */
  ichimon?: import("@/engine/types/economy").IchimonName;
  /** Game mode — "sandbox" disables player forced succession; "ironman" ends
   *  the run on forced succession instead of continuing the dynasty;
   *  defaults to "career". */
  careerMode?: "career" | "sandbox" | "ironman";
}
