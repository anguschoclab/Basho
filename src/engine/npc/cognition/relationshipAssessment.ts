/**
 * relationshipAssessment.ts — C11.1 perception scoping, implemented ONCE.
 *
 * The assessment layer's exact filter: RelationshipAssessment.rivalryPortfolio
 * contains ONLY pairs where a rikishi-level pair involves a rikishi of this
 * heya, or a heya-level pair names this heya. Agents and evaluators consume
 * this scoped portfolio — they never re-filter the league-wide state.
 *
 * Fog symmetry: a heya's knowledge of its own rivalries is direct experience,
 * not scouting intelligence — the scoped portfolio is the same shape the
 * player's rivalry surfaces read.
 */
import type { Id } from "@/engine/types/common";
import type { WorldState } from "@/engine/types/world";
import type { RivalryPairState } from "@/constants/engine/rivalry";

type HeyaPair = NonNullable<
  import("@/constants/engine/rivalry").RivalriesState["heyaRivalryPairs"]
>[string];

export interface RelationshipAssessment {
  heyaId: Id;
  rivalryPortfolio: {
    /** Rikishi-level pairs involving at least one rikishi of this heya. */
    pairs: Record<string, RivalryPairState>;
    /** Heya-level pairs naming this heya. */
    heyaPairs: Record<string, HeyaPair>;
  };
}

/**
 * Build the scoped relationship assessment for one heya. THE exact filter —
 * the only place league-wide rivalry state is reduced to a heya's
 * legitimate portfolio.
 */
export function buildRelationshipAssessment(world: WorldState, heyaId: Id): RelationshipAssessment {
  const state = world.narrative.rivalriesState;
  const pairs: Record<string, RivalryPairState> = {};
  const heyaPairs: Record<string, HeyaPair> = {};

  if (state) {
    // Heya membership snapshot — one pass over the pair registry, each pair
    // tested by its members' CURRENT heya assignment.
    const membership = new Map<Id, Id | undefined>();
    const heyaOf = (rikishiId: Id): Id | undefined => {
      if (!membership.has(rikishiId)) membership.set(rikishiId, world.rikishi.get(rikishiId)?.heyaId);
      return membership.get(rikishiId);
    };
    for (const [key, pair] of Object.entries(state.pairs ?? {})) {
      if (heyaOf(pair.aId) === heyaId || heyaOf(pair.bId) === heyaId) pairs[key] = pair;
    }
    for (const [key, hp] of Object.entries(state.heyaRivalryPairs ?? {})) {
      if (hp.heyaAId === heyaId || hp.heyaBId === heyaId) heyaPairs[key] = hp;
    }
  }

  return { heyaId, rivalryPortfolio: { pairs, heyaPairs } };
}
