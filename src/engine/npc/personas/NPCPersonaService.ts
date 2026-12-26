/**
 * src/engine/npc/personas/NPCPersonaService.ts
 * ==========================================
 * NPC Persona Service
 *
 * Responsibilities:
 * - Generate and manage oyakata (stable master) personalities
 * - Calculate decision-making traits based on archetype and quirks
 * - Project full persona for AI decision making
 *
 * @see Oyakata types for personality structure
 */

import { WorldState } from "@/engine/types/world";
import { StyleBias } from "@/engine/types/training";
import { OyakataArchetype, Oyakata, OyakataMood } from "@/engine/types/oyakata";
import { getHeyaStyleBias, getOyakataForHeya, getHeya } from "@/engine/core/queries";
import { getCachedPerception, PerceptionSnapshot } from "@/engine/npc/perception";
import type { ManagerTraits, ManagerQuirkId } from "@/engine/types/oyakata";
import {
  DEFAULT_WELFARE_DISCIPLINE,
  DEFAULT_RISK_APPETITE,
  WELFARE_HAWK_BONUS,
  RISK_MULTIPLIER,
  AMBITION_MULTIPLIER,
} from "@/constants/engine/npcStrategy";

/**
 * NPC Persona structure for decision making.
 * Combines archetype, traits, quirks, and calculated decision factors.
 */
export interface NPCPersona {
  /** The oyakata's archetype (e.g., tyrant, mentor, gambler). */
  archetype: OyakataArchetype | "unknown";
  /** Canonical immutable manager traits ([0,1] scale, C1). */
  traits: ManagerTraits;
  /** Typed quirk ids (C1) — display through MANAGER_QUIRK_LABELS. */
  quirks: ManagerQuirkId[];
  /** Behavioral flags derived from traits and quirks. */
  flags: {
    welfareHawk: boolean;
    disciplineHawk: boolean;
    publicityHawk: boolean;
    nepotist: boolean;
  };
  /** Preferred combat style bias for rikishi recruitment. */
  styleBias: StyleBias;
  /** Calculated welfare vs discipline balance (0-1). */
  welfareDiscipline: number;
  /** Calculated risk appetite (0-1). */
  riskAppetite: number;
  /** Current perception snapshot of the heya. */
  perception: PerceptionSnapshot;
  /** Current mood of the oyakata. */
  mood: OyakataMood;
}

/** Neutral canonical traits for the missing-oyakata fallback persona. */
export const NEUTRAL_MANAGER_TRAITS: ManagerTraits = {
  riskTolerance: 0.5,
  patience: 0.5,
  pipelineBias: 0.5,
  starBias: 0.5,
  recoveryBias: 0.5,
  identityRigidity: 0.5,
  financeDiscipline: 0.5,
  facilityAmbition: 0.5,
  scoutingConfidence: 0.5,
  upsideChasing: 0.5,
  varianceAversion: 0.5,
  loyalty: 0.5,
  foreignSlotAggression: 0.5,
  dualCitizenPreference: 0.5,
  governanceDeference: 0.5,
  welfareSensitivity: 0.5,
};

interface OyakataPersona {
  quirks: ManagerQuirkId[];
  managerFlags: {
    welfareHawk: boolean;
    disciplineHawk: boolean;
    publicityHawk: boolean;
    nepotist: boolean;
  };
}

/**
 * Ensure an Oyakata has a defined persona (quirks and flags).
 * Generates quirks and behavioral flags if not already present.
 * Returns the persona data without mutating the input oyakata.
 *
 * @param {WorldState} world - The current world state.
 * @param {Oyakata} oyakata - The oyakata to ensure persona for.
 * @returns {OyakataPersona} The persona data (quirks and managerFlags).
 */
export function ensurePersonaForOyakata(_world: WorldState, oyakata: Oyakata): OyakataPersona {
  // Persona hydration is generation-time immutable since the canonical schema
  // migration (L1): quirks always exist on a sitting manager. This function is
  // now a pure derivation of the legacy behavioral flags from canonical inputs
  // — the C1 folding rules exactly: welfare-hawk keys on welfareSensitivity
  // >= 0.70, discipline-hawk on governanceDeference >= 0.60 (or the tyrant
  // archetype, preserved from the legacy rule), publicity/nepotism on the
  // typed media_operator/nepotist quirks.
  return {
    quirks: oyakata.quirks,
    managerFlags: {
      welfareHawk:
        oyakata.quirks.includes("welfare_hawk") || oyakata.traits.welfareSensitivity >= 0.7,
      disciplineHawk:
        oyakata.quirks.includes("discipline_hawk") || oyakata.traits.governanceDeference >= 0.6,
      publicityHawk: oyakata.quirks.includes("media_operator"),
      nepotist: oyakata.quirks.includes("nepotist"),
    },
  };
}

/**
 * Project a manager's full persona for decision making.
 * Combines archetype, traits, quirks, and heya context into a decision-making profile.
 *
 * @param {WorldState} world - The current world state.
 * @param {string} heyaId - The heya ID to get persona for.
 * @returns {NPCPersona} The complete persona profile for decision making.
 *
 * @example
 * ```ts
 * const persona = getManagerPersona(world, heyaId);
 * if (persona.flags.welfareHawk) {
 *   // Manager prioritizes rikishi welfare over training
 * }
 * if (persona.riskAppetite > 0.7) {
 *   // Manager is willing to take risks in recruitment
 * }
 * ```
 */
export function getManagerPersona(world: WorldState, heyaId: string): NPCPersona {
  const heya = getHeya(world, heyaId);
  const oyakata = getOyakataForHeya(world, heyaId);
  const perception = getCachedPerception(world, heyaId);

  if (!heya || !oyakata) {
    return {
      archetype: "unknown",
      traits: NEUTRAL_MANAGER_TRAITS,
      quirks: [],
      flags: { welfareHawk: false, disciplineHawk: false, publicityHawk: false, nepotist: false },
      styleBias: "neutral",
      welfareDiscipline: DEFAULT_WELFARE_DISCIPLINE,
      riskAppetite: DEFAULT_RISK_APPETITE,
      perception,
      mood: "content",
    };
  }

  const persona = ensurePersonaForOyakata(world, oyakata);

  const traits = oyakata.traits;
  const flags = {
    welfareHawk: Boolean(persona.managerFlags?.welfareHawk),
    disciplineHawk: Boolean(persona.managerFlags?.disciplineHawk),
    publicityHawk: Boolean(persona.managerFlags?.publicityHawk),
    nepotist: Boolean(persona.managerFlags?.nepotist),
  };

  // Mechanical scale conversion (L1): compassion→welfareSensitivity,
  // risk→riskTolerance, ambition→starBias, all now [0,1]. The legacy
  // divisors scaled 0–100 inputs; dividing by 120 of a 0–100 value equals
  // multiplying the [0,1] value by 100/120 — exact equivalence preserved.
  const welfareDiscipline = Math.max(
    0,
    Math.min(
      1,
      traits.welfareSensitivity * (100 / 120) +
        (flags.welfareHawk ? WELFARE_HAWK_BONUS : 0) -
        traits.riskTolerance * (100 / 220)
    )
  );

  const riskAppetite = Math.max(
    0,
    Math.min(1, traits.riskTolerance * RISK_MULTIPLIER + traits.starBias * AMBITION_MULTIPLIER)
  );

  return {
    archetype: oyakata.archetype,
    traits,
    quirks: persona.quirks,
    flags,
    styleBias: getHeyaStyleBias(world, heyaId),
    welfareDiscipline,
    riskAppetite,
    perception,
    mood: oyakata.mood,
  };
}
