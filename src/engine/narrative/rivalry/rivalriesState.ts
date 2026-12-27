/**
 * File Name: src/engine/narrative/rivalry/rivalriesState.ts
 * Status: REFACTORED / SERVICE-ORIENTED
 *
 * This is now a barrel file that orchestrates the Rivalry system.
 * Delegated to specialized sub-services in src/engine/narrative/.
 *
 * Goal: No monoliths, high-fidelity modularity.
 */

import { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";
import type { MatchSchedule, BoutResult } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";
import type { RivalriesState, RivalryPairState } from "@/constants/engine/rivalry";
import type { StateImpact } from "@/engine/core/StateImpact";
import { makeRivalryKey } from "@/engine/narrative/rivalry/state";
import { RivalryService } from "@/engine/narrative/RivalryService";

// --- AUTHORITATIVE DELEGATION ---

/**
 * Create a fresh empty rivalries state (Legacy standalone).
 */
export function createDefaultRivalriesState(): RivalriesState {
  return { version: "1.0.0", pairs: {} };
}

/**
 * Look up a rivalry pair (Legacy standalone).
 */
export function getRivalry(state: RivalriesState, aId: Id, bId: Id): RivalryPairState | undefined {
  const key = makeRivalryKey(aId, bId);
  return state.pairs[key];
}

/**
 * The heya-level rival with the highest heat involving this stable, or
 * undefined when no heya-level rivalry pair names it. Ties resolve to the
 * first pair in iteration order (insertion-ordered record — deterministic
 * for a given state). This is the ONLY legitimate rival context for
 * rivalry-sensitive NPC decisions — the pre-L4A recruitment code
 * fabricated a synthetic "rival" out of whichever other heya happened to
 * be recruiting, which made the spite premium noise rather than signal.
 */
export function topRivalHeyaId(state: RivalriesState | undefined, heyaId: Id): Id | undefined {
  let rival: Id | undefined;
  let maxHeat = -Infinity;
  for (const pair of Object.values(state?.heyaRivalryPairs ?? {})) {
    if (pair.heyaAId !== heyaId && pair.heyaBId !== heyaId) continue;
    if (pair.heat > maxHeat) {
      maxHeat = pair.heat;
      rival = pair.heyaAId === heyaId ? pair.heyaBId : pair.heyaAId;
    }
  }
  return rival;
}

/**
 * Handle bout resolution for rivalries (Legacy wrapper).
 * Returns StateImpact describing rivalry updates.
 */
export function onBoutResolvedRivalries(
  world: WorldState,
  context: { match: MatchSchedule; result: BoutResult; east: Rikishi; west: Rikishi },
  accumulator?: import("@/engine/narrative/rivalry/state").RivalryDeltaAccumulator
): StateImpact {
  return RivalryService.onBoutResolved(
    world,
    {
      result: context.result,
      day: context.match?.day,
    },
    accumulator
  );
}

// Re-export type definitions for backward compatibility
export type {
  RivalriesState,
  RivalryPairState,
  RivalryKey,
  RivalryTone,
  RivalryTrigger,
} from "@/constants/engine/rivalry";
