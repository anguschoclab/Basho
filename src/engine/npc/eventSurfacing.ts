/**
 * npcEventSurfacing.ts
 * ====================
 * Logic to determine if an NPC event should be surfaced/highlighted to the player.
 * Highlights events that have direct interest or impact on the player's world state.
 */

import type { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";
import type { EventImportance } from "@/engine/types/events";
import type { TalentCandidate } from "@/engine/types/talent";
import type { MyosekiStock } from "@/engine/types/myoseki";
import { getHeya } from "@/engine/core/queries";

/**
 * Checks if a recruitment decision is relevant to the player.
 */
export function isRecruitmentPlayerRelevant(
  world: WorldState,
  candidate: TalentCandidate
): EventImportance {
  const playerHeyaId = world.playerHeyaId;
  if (!playerHeyaId) return "minor";

  // 1. Player has an active offer
  const playerOffer = candidate.competingSuitors?.find((s) => s.heyaId === playerHeyaId);
  if (playerOffer) return "headline";

  // 2. Player has scouted this candidate deeply
  const scoutingData = world.recruitment.talentPool?.playerScouting?.[candidate.candidateId];
  if (scoutingData && scoutingData.scoutingLevel >= 2) return "major";

  // 3. Elite or Amateur Star
  if (candidate.isAmateurStar || candidate.isEmergentProdigy) return "notable";

  return "minor";
}

/**
 * Checks if a Myoseki acquisition is relevant to the player.
 */
export function isMyosekiPlayerRelevant(world: WorldState, stock: MyosekiStock): EventImportance {
  const playerHeyaId = world.playerHeyaId;
  if (!playerHeyaId) return "minor";

  const playerHeya = getHeya(world, playerHeyaId);
  if (!playerHeya) return "minor";

  // 1. Elite tier Myoseki
  if (stock.prestigeTier === "elite") return "major";

  // 2. Player can afford it and has high ambition
  const oyakata = world.oyakata.get(playerHeya.oyakataId);
  if (
    stock.askingPrice &&
    playerHeya.funds >= stock.askingPrice &&
    oyakata &&
    oyakata.traits.starBias > 0.7
  ) {
    return "notable";
  }

  return "minor";
}

/**
 * Checks if a governance ruling is relevant.
 */
export function isGovernancePlayerRelevant(_heyaId: Id, severity: string): EventImportance {
  // Any major sanction on any heya is notable
  if (severity === "critical") return "headline";
  if (severity === "major") return "major";

  return "minor";
}

/**
 * Checks if a sponsor recruitment is relevant.
 */
export function isSponsorPlayerRelevant(tier: string): EventImportance {
  // High tier sponsors are notable
  if (tier === "T5" || tier === "T4") return "notable";
  return "minor";
}

/**
 * Checks if an NPC crisis response is relevant to the player.
 * Crises at the player's own stable are always headlines; crises at
 * rival stables are at least notable since they reshape the league.
 */
export function isCrisisPlayerRelevant(world: WorldState, heyaId: Id): EventImportance {
  if (world.playerHeyaId && heyaId === world.playerHeyaId) return "headline";
  return "notable";
}
