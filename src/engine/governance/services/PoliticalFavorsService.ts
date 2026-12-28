/**
 * PoliticalFavorsService.ts
 * ==========================
 * Manages "Ichimon Favor" and player-led political maneuvers.
 * (Phase 4: Media, Narratives & Faction Power)
 */

import { WorldState } from "@/engine/types/world";
import { createImpactBuilder, worldWithQueuedFields } from "@/engine/core/ImpactBuilder";
import { StateImpact } from "@/engine/core/StateImpact";
import { getHeya } from "@/engine/core/queries";
import { POLITICAL_FAVOR_ADVANCE_PAYOUT } from "@/constants/engine/economic";
import {
  registerTorikumiInfluence,
  torikumiBashoKey,
  TORIKUMI_INFLUENCE_COST_PER_BOUT,
} from "@/engine/matchmaking/torikumiInfluence";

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
    description:
      "Pull strings in the torikumi committee — prefer or avoid a rival in this basho's scheduling. Cost is per influenced bout.",
    cost: 8,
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

/** The requester's hottest heya-level rival — the legacy favor's default target. */
function hottestRivalHeyaId(world: WorldState, heyaId: string): string | undefined {
  const pairs = world.narrative.rivalriesState?.heyaRivalryPairs;
  if (!pairs) return undefined;
  let best: string | undefined;
  let maxHeat = -Infinity;
  for (const p of Object.values(pairs)) {
    if (p.heyaAId === heyaId || p.heyaBId === heyaId) {
      if (p.heat > maxHeat) {
        maxHeat = p.heat;
        best = p.heyaAId === heyaId ? p.heyaBId : p.heyaAId;
      }
    }
  }
  return best;
}

export const PoliticalFavorsService = {
  /**
   * Spends political capital to activate a favor.
   *
   * C11.4 — matchmaking_avoid is the player surface of the canonical
   * torikumi-influence mechanism: identical capability to the NPC
   * portfolio path (direction, target, 1–2 bouts), identical cost
   * (exactly 8 political capital per requested bout), identical
   * registration implementation — parity by construction.
   */
  requestFavor(
    world: WorldState,
    heyaId: string,
    favorId: FavorType,
    influenceSpec?: {
      direction?: "attract" | "avoid";
      targetHeyaId?: string;
      boutsTotal?: number;
    }
  ): StateImpact {
    const builder = createImpactBuilder("requestFavor");
    const heya = getHeya(world, heyaId);
    if (!heya) return builder.build();

    const favor = POLITICAL_FAVORS.find((f) => f.id === favorId);
    if (!favor) return builder.build();

    const cost =
      favorId === "matchmaking_avoid"
        ? (influenceSpec?.boutsTotal ?? 1) * TORIKUMI_INFLUENCE_COST_PER_BOUT
        : favor.cost;

    const currentCapital = heya.politicalCapital ?? 50;
    if (currentCapital < cost) {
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

    // C11.4 — influence reorders FUTURE days' pairing preference, so
    // registration is meaningful any time before the senshuraku weekend.
    // Once only exempt days remain (or the basho is over) the purchase is a
    // guaranteed waste — refuse it, mirroring the no-op convention.
    if (favorId === "matchmaking_avoid") {
      const bashoDay = world.competition?.basho?.day ?? 0;
      if (world.cyclePhase === "active_basho" && bashoDay >= 13) {
        return builder.build();
      }
    }

    // Apply specific favor logic — the matchmaking handler composes the
    // canonical registration; everything else writes its own effect. The
    // capital debit happens exactly once, below the handlers, at the
    // computed cost.
    let registrationFailed = false;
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
        // The player surface of the canonical mechanism. Default when the
        // caller passes no spec: avoid the hottest rival heya, one bout —
        // the legacy favor's semantics expressed through the new channel.
        const direction = influenceSpec?.direction ?? "avoid";
        const targetHeyaId = influenceSpec?.targetHeyaId ?? hottestRivalHeyaId(world, heyaId);
        if (!targetHeyaId) {
          registrationFailed = true;
          return;
        }
        const result = registerTorikumiInfluence(world, heyaId, {
          direction,
          target: { kind: "heya", heyaId: targetHeyaId },
          boutsTotal: influenceSpec?.boutsTotal ?? 1,
        });
        if (!result.ok || !result.registration) {
          registrationFailed = true;
          return;
        }
        // Effective-view read — a same-batch NPC registration must not be
        // lost to the array wholesale-replace merge rule.
        const prior = worldWithQueuedFields(world, builder).competition?.torikumiInfluence;
        const registrations =
          prior && prior.bashoId === torikumiBashoKey(world)
            ? [...prior.registrations, result.registration]
            : [result.registration];
        builder.updateCompetition({
          torikumiInfluence: { bashoId: torikumiBashoKey(world), registrations },
        });
        if (result.whisperEvent) {
          builder.logEvent(
            "SCHEDULING_WHISPERS",
            "basho",
            { heyaId, direction, summary: result.whisperEvent.summary },
            { heyaId, importance: "minor" }
          );
        }
      },
    };

    const handler = FAVOR_HANDLERS[favorId];
    if (handler) handler();
    if (registrationFailed) return createImpactBuilder("requestFavor").build();

    // Spend political capital — exact computed cost.
    builder.updateHeya(heyaId, {
      politicalCapital: currentCapital - cost,
    });

    builder.logEvent(
      "POLITICAL_FAVOR_REDEEMED",
      "discipline",
      {
        favorId,
        cost,
        incident: `Spent faction favor: ${favor.label}`,
      },
      { heyaId }
    );

    return builder.build();
  },
};
