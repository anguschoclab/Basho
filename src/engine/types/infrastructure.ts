/**
 * infrastructure.ts
 * =================
 * Defines the types and registry for discrete stable buildings.
 * (Phase P: Stable Town & Infrastructure)
 */


export type FacilityId =
  | "weights_room" // Buffs Strength growth & Butsukari drill
  | "medical_suite" // Reduces injury duration & severity
  | "media_studio" // Buffs Media Heat & Reputation gains
  | "traditional_kitchen" // Buffs Stamina & reduces Fatigue floor
  | "video_lab" // Buffs Technique & Adaptability
  | "academy_mongolia" // Regional Academy (Requires Presence > 80)
  | "academy_georgia"
  | "academy_europe"
  | "academy_americas"
  | "scouting_office"
  | "dormitory";

export type ConstructionStatus = "active" | "under_construction" | "remodelling";

export interface InfrastructureState {
  level: number;
  status: ConstructionStatus;
  /** Optional: wear 0–100 — decays monthly when maintenance is unpaid,
   *  repairs when the heya funds its facilities (deferred-item chrome). */
  condition?: number;
  completionYear?: number;
  completionBasho?: string;
}

export interface FacilityDefinition {
  id: FacilityId;
  label: string;
  description: string;
  baseCost: number; // Cost for Level 1
  buildTimeBasho: number; // Number of basho to complete
  maintenanceCost: number; // Monthly cost
  bonuses: {
    statBuffs?: Record<string, number>; // Multipliers (e.g. 1.1)
    /** Signed adjustment to the resting fatigue floor (negative = deeper recovery). */
    fatigueFloor?: number;
    injuryHealMod?: number; // Additive (e.g. -2 days)
    mediaMod?: number; // Multiplier
    /** Flat morale points added in the weekly welfare morale calc, per level. */
    moraleBonus?: number;
  };
  requirements?: {
    regionalPresence?: Record<string, number>; // Region -> Min Presence
  };
}

