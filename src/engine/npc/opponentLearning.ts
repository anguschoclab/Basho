/**
 * opponentLearning.ts
 * ====================
 * Post-bout learning hook: every resolved bout updates each participating
 * NPC heya's oyakata memory with a model of the opposing rikishi.
 *
 * Winner observations record the winning kimarite's tactical family;
 * loser observations record the family of the tactic they were resolved
 * with (they produced no kimarite, but their approach was still observed).
 *
 * Skips: fusensho walkovers (no combat observed), intra-heya bouts (a
 * stable does not scout itself), and the player-owned heya (the player's
 * oyakata slot has no AI memory).
 */

import type { WorldState } from "@/engine/types/world";
import type { BoutResult, MatchSchedule } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Id } from "@/engine/types/common";
import { TACTIC_TO_FAMILY, type BoutTactic, type TacticalFamily } from "@/engine/types/combat";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import { getMemory, getOpponentModel } from "@/engine/npc/MemoryStore";
import {
  buildOpponentModel,
  familyFromStyle,
  observeBoutResult,
  observeOpponentFamily,
} from "@/engine/npc/OpponentModel";
import type { OpponentTacticModel } from "@/engine/npc/types";

/** Cap on learned models per oyakata; stalest entries are evicted. */
export const MAX_OPPONENT_MODELS = 40;

interface BoutLearningCtx {
  match: MatchSchedule;
  result: BoutResult;
  east: Rikishi;
  west: Rikishi;
}

/**
 * Bound an opponentModels map to MAX_OPPONENT_MODELS by evicting the
 * stalest entries (lowest lastUpdated; id order breaks ties).
 */
export function boundOpponentModels(
  models: Record<Id, OpponentTacticModel>
): Record<Id, OpponentTacticModel> {
  // Undefined-valued keys are composition tombstones (logically deleted
  // entries not yet re-serialized) — excluded from the bounding arithmetic.
  const keys = Object.keys(models).filter((k) => models[k] !== undefined);
  if (keys.length <= MAX_OPPONENT_MODELS) return models;
  const sorted = keys.sort((a, b) => {
    const diff = (models[a].lastUpdated ?? 0) - (models[b].lastUpdated ?? 0);
    return diff !== 0 ? diff : a < b ? -1 : a > b ? 1 : 0;
  });
  const evict = new Set(sorted.slice(0, keys.length - MAX_OPPONENT_MODELS));
  const next: Record<Id, OpponentTacticModel> = {};
  for (const key of keys) {
    if (!evict.has(key)) next[key] = models[key];
  }
  return next;
}

/**
 * Merge opponent-model updates for every NPC heya involved in the bout.
 * Called from applyBoutResult alongside the other onBoutResolved* hooks.
 */
export function onBoutResolvedOpponentModels(world: WorldState, ctx: BoutLearningCtx): StateImpact {
  const builder = createImpactBuilder("opponentLearning");
  const { result, east, west } = ctx;

  if (result.kimarite === "fusensho") return builder.build();
  if (east.heyaId && east.heyaId === west.heyaId) return builder.build();

  const week = world.week ?? 0;
  const observations: [observer: Rikishi, observed: Rikishi, observedSide: "east" | "west"][] = [
    [east, west, "west"],
    [west, east, "east"],
  ];

  const processed = new Set<Id>();
  for (const [observer, observed, observedSide] of observations) {
    const heyaId = observer.heyaId;
    if (!heyaId || heyaId === world.playerHeyaId || processed.has(heyaId)) continue;
    processed.add(heyaId);

    const heya = world.heyas.get(heyaId);
    const oyakata = heya?.oyakataId ? world.oyakata.get(heya.oyakataId) : undefined;
    if (!oyakata) continue;

    const memory = getMemory(oyakata, week);
    let model = getOpponentModel(memory, observed.id) ?? buildOpponentModel(observed, week);

    const observedWon = !result.isDraw && result.winner === observedSide;
    const resolvedTactic: BoutTactic | undefined = result.tactics?.[observedSide];
    if (observedWon && !result.isDraw) {
      model = observeBoutResult(
        model,
        observed.id,
        result.kimarite,
        week,
        resolvedTactic
      );
    } else {
      const family: TacticalFamily =
        (resolvedTactic && TACTIC_TO_FAMILY[resolvedTactic]) || familyFromStyle(observed.style);
      model = observeOpponentFamily(model, observed.id, family, week, resolvedTactic);
    }

    // Minimal-patch write (impact composition discipline): disjoint opponent
    // keys deep-union at batch merge, so multiple bout-learning writes in one
    // batch compose exactly. The full-memory snapshot this replaced was the
    // frozen-base defect class — sibling writes in the same batch clobbered
    // each other's model updates wholesale. Cap enforcement lives at the
    // weekly consolidation re-bounding seam — this write upserts one key.
    builder.updateOyakata(oyakata.id, {
      memory: { opponentModels: { [model.rikishiId]: model } },
    });
  }

  return builder.build();
}
