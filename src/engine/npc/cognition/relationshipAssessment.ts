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
import { rivalryPairIndex } from "@/engine/narrative/rivalry/pairIndex";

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
    // Perf: WeakMap-cached reverse index — the full-registry scan was
    // O(all-pairs) per heya per review; indexed lookup is O(roster-pairs).
    // Membership is still tested by CURRENT heya assignment, unchanged.
    const heya = world.heyas.get(heyaId);
    const idx = rivalryPairIndex(state.pairs ?? {});
    const seen = new Set<string>();
    for (const rid of heya?.rikishiIds ?? []) {
      const list = idx.get(rid);
      if (!list) continue;
      for (const [key, pair] of list) {
        if (seen.has(key)) continue;
        seen.add(key);
        if (
          world.rikishi.get(pair.aId)?.heyaId === heyaId ||
          world.rikishi.get(pair.bId)?.heyaId === heyaId
        ) pairs[key] = pair;
      }
    }
    for (const [key, hp] of Object.entries(state.heyaRivalryPairs ?? {})) {
      if (hp.heyaAId === heyaId || hp.heyaBId === heyaId) heyaPairs[key] = hp;
    }
  }

  return { heyaId, rivalryPortfolio: { pairs, heyaPairs } };
}
