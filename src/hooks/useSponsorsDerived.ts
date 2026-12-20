/**
 * useSponsorsDerived.ts
 *
 * Derived sponsor data for SponsorsPanel — active relationships,
 * kōenkai membership, churned sponsors, and tier distribution.
 *
 * Contract-time semantics (V22-20): `endsAtTick` is a week counter. A
 * relationship is active when it is open-ended (no end date) or its end week
 * is still in the future — a freshly renewed contract must not vanish from
 * the active list. Only an end week at or before the current week is ended.
 * Churn removes the relationship entirely, so departed sponsors are surfaced
 * through the canonical `departedHeyaId`/`departedAtTick` metadata as well.
 * The kōenkai is keyed by its own `koenkaiId` — reached through
 * `heya.koenkaiId` — never by heya id.
 */

import { useMemo } from "react";
import type {
  Sponsor,
  SponsorRelationship,
  SponsorRole,
  SponsorTier,
  Koenkai,
} from "@/engine/types/sponsors";
import type { WorldState } from "@/presenters/uiDigest";

/** Defines the structure for sponsor view. */
export interface SponsorView {
  sponsor: Sponsor;
  role: SponsorRole;
  strength: number;
}

export function useSponsorsDerived(world: WorldState | null, playerHeyaId: string | null) {
  return useMemo(() => {
    if (!world?.economy.sponsorPool || !playerHeyaId) {
      return {
        activeSponsors: [] as SponsorView[],
        koenkai: null as Koenkai | null,
        churned: [] as Sponsor[],
        tierSummary: {} as Record<SponsorTier, number>,
      };
    }

    const pool = world.economy.sponsorPool;
    const currentWeek = world.week ?? 0;

    const active: SponsorView[] = [];
    const lost: Sponsor[] = [];
    const tiers: Record<SponsorTier, number> = { T0: 0, T1: 0, T2: 0, T3: 0, T4: 0, T5: 0 };

    for (const sponsor of pool.sponsors.values()) {
      let activeBest: SponsorRelationship | null = null;
      let hasEnded = false;

      for (const r of sponsor.relationships) {
        if (r.targetId !== playerHeyaId || r.targetType !== "heya") continue;
        const isEnded = r.endsAtTick !== undefined && r.endsAtTick <= currentWeek;
        if (isEnded) {
          hasEnded = true;
        } else if (!activeBest || r.strength > activeBest.strength) {
          activeBest = r;
        }
      }

      if (activeBest) {
        active.push({ sponsor, role: activeBest.role, strength: activeBest.strength });
        tiers[sponsor.tier] = (tiers[sponsor.tier] || 0) + 1;
      } else if (hasEnded) {
        lost.push(sponsor);
      } else if (sponsor.departedHeyaId === playerHeyaId) {
        // Churn removes the relationship itself — the canonical departure
        // memory is the only place a churned sponsor can be surfaced from.
        lost.push(sponsor);
      }
    }

    // Sort: highest tier first, then by strength
    active.sort((a, b) => {
      const tierOrder = ["T5", "T4", "T3", "T2", "T1", "T0"];
      const ta = tierOrder.indexOf(a.sponsor.tier);
      const tb = tierOrder.indexOf(b.sponsor.tier);
      if (ta !== tb) return ta - tb;
      return b.strength - a.strength;
    });

    // Most recent departures first when the departure tick is recorded.
    lost.sort((a, b) => (b.departedAtTick ?? 0) - (a.departedAtTick ?? 0));

    // Canonical key path: the koenkais map is keyed by koenkaiId, reached
    // through the owning heya — never by heya id directly.
    const koenkaiId = world.heyas.get(playerHeyaId)?.koenkaiId;
    const koe = (koenkaiId ? pool.koenkais?.get(koenkaiId) : undefined) ?? null;

    return { activeSponsors: active, koenkai: koe, churned: lost.slice(0, 5), tierSummary: tiers };
  }, [world, playerHeyaId]);
}
