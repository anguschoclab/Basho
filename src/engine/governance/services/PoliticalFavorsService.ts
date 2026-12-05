/**
 * PoliticalFavorsService.ts
 * ==========================
 * Manages "Ichimon Favor" and player-led political maneuvers.
 * (Phase 4: Media, Narratives & Faction Power)
 */

import { WorldState } from "@/engine/types/world";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { StateImpact } from "@/engine/core/StateImpact";
import { getHeya } from "@/engine/core/queries";
import { POLITICAL_FAVOR_ADVANCE_PAYOUT } from "@/constants/engine/economic";

export type FavorType = "matchmaking_avoid" | "advance_payout" | "governance_pardon";

interface FavorOption {
  id: FavorType;
  label: string;
  description: string;
  cost: number;
}

export const POLITICAL_FAVORS: FavorOption[] = [
  {
    id: "matchmaking_avoid",
    label: "Matchmaking Influence",
    description: "Request the Shimpan to avoid a specific rival on Day 1 of the tournament.",
    cost: 15,
  },
  {
    id: "advance_payout",
    label: "JSA Payout Advance",
    description: "Request an immediate advance on your stable's monthly stipend.",
    cost: 25,
  },
  {
    id: "governance_pardon",
    label: "Governance Clemency",
    description: "Use faction influence to wipe a minor governance warning from your record.",
    cost: 40,
  },
];

export const PoliticalFavorsService = {
  /**
   * Spends political capital to activate a favor.
   */
  requestFavor(world: WorldState, heyaId: string, favorId: FavorType): StateImpact {
    const builder = createImpactBuilder("requestFavor");
    const heya = getHeya(world, heyaId);
    if (!heya) return builder.build();

    const favor = POLITICAL_FAVORS.find((f) => f.id === favorId);
    if (!favor) return builder.build();

    const currentCapital = heya.politicalCapital ?? 50;
    if (currentCapital < favor.cost) {
      return builder.build();
    }

    // advance_payout is a draw against the monthly stipend — once per
    // calendar month, mirroring how matchmakingOverride is consumed
    // downstream. The draw month is recorded on the heya, so a second
    // redemption inside the same month is a no-op (previously it minted a
    // fresh payout for 25 political capital each time).
    const monthKey =
      (world.year ?? 0) * 12 + (world.calendar?.month ?? Math.ceil((world.week ?? 1) / 4));
    if (favorId === "advance_payout" && heya.stipendAdvanceMonth === monthKey) {
      return builder.build();
    }

    // matchmaking_avoid is scoped to the day-1 torikumi: once the basho is
    // active that card is already posted and strict expiry (V22-47) kills the
    // favor at the next day advance, so a mid-basho purchase is a guaranteed
    // waste of political capital for player and NPC alike. Refuse it outright,
    // mirroring the insufficient-capital no-op convention.
    if (favorId === "matchmaking_avoid" && world.cyclePhase === "active_basho") {
      return builder.build();
    }

    // Spend political capital
    builder.updateHeya(heyaId, {
      politicalCapital: currentCapital - favor.cost,
    });

    // Apply specific favor logic
    const FAVOR_HANDLERS: Record<FavorType, () => void> = {
      advance_payout: () => {
        builder.updateHeya(heyaId, {
          funds: heya.funds + POLITICAL_FAVOR_ADVANCE_PAYOUT,
          stipendAdvanceMonth: monthKey,
        });
        builder.logEvent("OYAKATA_MOOD_SHIFT", "narrative", { newMood: "content" });
      },
      governance_pardon: () => {
        builder.updateHeya(heyaId, { scandalScore: Math.max(0, (heya.scandalScore ?? 0) - 10) });
      },
      matchmaking_avoid: () => {
        builder.updateCompetition({
          matchmakingOverride: {
            type: "avoid_rival",
            requesterId: heyaId,
          },
        });
      },
    };

    const handler = FAVOR_HANDLERS[favorId];
    if (handler) handler();

    builder.logEvent(
      "POLITICAL_FAVOR_REDEEMED",
      "discipline",
      {
        favorId,
        cost: favor.cost,
        incident: `Spent faction favor: ${favor.label}`,
      },
      { heyaId }
    );

    return builder.build();
  },
};
