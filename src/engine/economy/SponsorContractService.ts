/**
 * src/engine/economy/SponsorContractService.ts
 * ======================================================
 * Sponsor Contract Service
 *
 * Responsibilities:
 * - Handle sponsor contract renewals
 * - Update relationship strength and loyalty
 * - Extend contract end dates
 * - Log renewal events
 */

import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { WorldState } from "@/engine/types/world";
import type { Sponsor } from "@/engine/types/sponsors";
import {
  SPONSOR_CONTRACT_DURATION_WEEKS,
  SPONSOR_LOYALTY_INCREASE,
} from "@/constants/engine/sponsors";

/**
 * Renews a sponsor contract.
 * Extends the contract duration and increases relationship strength and loyalty.
 *
 * @param {WorldState} world - The current world state.
 * @param {string} relationshipId - The relationship ID to renew.
 * @param {string} sponsorId - The sponsor ID.
 * @param {object} [hints] - Optional pre-resolved sponsor and relationship index to skip redundant Map.get/findIndex lookups. The relIndex is validated against relationshipId and falls back to findIndex on mismatch.
 * @param {Sponsor} [hints.sponsor] - Pre-resolved sponsor object (skips pool.sponsors.get).
 * @param {number} [hints.relIndex] - Pre-resolved relationship index (validated, falls back to findIndex on mismatch).
 * @returns {StateImpact} Impact describing contract renewal (or empty if failed).
 *
 * @example
 * ```ts
 * const impact = renewSponsorContract(world, relationshipId, sponsorId);
 * const updatedWorld = resolveImpacts(world, [impact]);
 * ```
 */
export function renewSponsorContract(
  world: WorldState,
  relationshipId: string,
  sponsorId: string,
  hints?: { sponsor?: Sponsor; relIndex?: number }
): StateImpact {
  const builder = createImpactBuilder("renewSponsorContract");
  const pool = world.economy.sponsorPool;
  if (!pool) return builder.build();

  // The resolved pool wins over hints.sponsor: collectSponsorRenewals
  // snapshots the sponsor from the BASE world, but callers run renewals
  // through sequenceImpacts — a koenkai churn or an earlier renewal on the
  // same sponsor would otherwise be resurrected/reverted by the stale
  // snapshot (V21-02). The hint's relIndex is still used below as a lookup
  // shortcut, validated against the resolved sponsor.
  const sponsor = pool.sponsors.get(sponsorId) ?? hints?.sponsor;
  if (!sponsor) return builder.build();

  let relIdx: number;
  if (hints?.relIndex !== undefined) {
    const hintedRel = sponsor.relationships[hints.relIndex];
    if (hintedRel && hintedRel.relId === relationshipId) {
      relIdx = hints.relIndex;
    } else {
      relIdx = sponsor.relationships.findIndex((r) => r.relId === relationshipId);
    }
  } else {
    relIdx = sponsor.relationships.findIndex((r) => r.relId === relationshipId);
  }
  if (relIdx < 0) return builder.build();

  const rel = sponsor.relationships[relIdx];
  const updatedRelationships = [...sponsor.relationships];
  updatedRelationships[relIdx] = {
    ...rel,
    endsAtTick: (world.week ?? 0) + SPONSOR_CONTRACT_DURATION_WEEKS,
    strength: Math.min(5, rel.strength + 1) as 1 | 2 | 3 | 4 | 5,
  };

  builder.updateSponsor(sponsorId, {
    relationships: updatedRelationships,
    loyalty: Math.min(100, sponsor.loyalty + SPONSOR_LOYALTY_INCREASE),
  });

  // The membership mirror: the same relationship lives in the owning
  // kōenkai's members array (engine-authoritative income/UI source). Renewal
  // replaces the sponsor-side object with a new one, so the mirrored copy
  // must be replaced too — otherwise the kōenkai side keeps the stale end
  // date and strength. Memberships are never created or removed here.
  const renewedRel = updatedRelationships[relIdx];
  for (const [koenkaiId, koenkai] of pool.koenkais) {
    const memberIdx = koenkai.members.findIndex(
      (m) => m.relId === relationshipId && m.sponsorId === sponsorId && m.targetId === rel.targetId
    );
    if (memberIdx < 0) continue;
    const updatedMembers = [...koenkai.members];
    updatedMembers[memberIdx] = renewedRel;
    builder.updateKoenkai(koenkaiId, { members: updatedMembers });
  }

  builder.logEvent(
    "SPONSOR_UPDATE",
    "sponsor",
    {
      action: "sponsor_renewal",
      sponsor: sponsor.displayName,
      relationshipId,
    },
    { importance: "notable" }
  );

  return builder.build();
}
