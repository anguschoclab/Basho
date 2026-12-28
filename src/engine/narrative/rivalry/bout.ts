import type { WorldState } from "@/engine/types/world";
import { EntityCollection } from "@/engine/core/EntityCollection";
import { RNGRegistry } from "@/engine/core/RNGRegistry";
import { applyBoutToPairState } from "@/engine/narrative/RivalryHeatService";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { BoutResult } from "@/engine/types/basho";
import {
  BOUT_DURATION_CLOSENESS_DIVISOR,
  BOUT_DURATION_DOMINATION_DIVISOR,
  HEAT_SPIKE_THRESHOLDS,
} from "@/constants/engine/narrative";
import { BASHO_FINAL_DAY } from "@/constants/engine/calendar";
import {
  RIVALRY_CLOSENESS_DEFAULT,
  RIVALRY_DOMINATION_DEFAULT,
  HEYA_HEAT_GAIN_TITLE_STAKES,
  HEYA_HEAT_GAIN_NORMAL,
} from "@/constants/engine/rivalry";
import {
  ensureRivalriesState,
  makeRivalryKey,
  createFreshPair,
  type RivalryDeltaAccumulator,
} from "@/engine/narrative/rivalry/state";
import type { RivalriesState } from "@/constants/engine/rivalry";

type HeyaRivalryPair = NonNullable<RivalriesState["heyaRivalryPairs"]>[string];

/**
 * Updated heya-rivalry pair entry after a bout — shared by the delta-accumulator
 * and legacy full-copy write paths, which must produce identical updates and
 * differ only in where they read existing state and write the result.
 */
function computeHeyaPairEntry(
  existingH: HeyaRivalryPair | undefined,
  hKey: string,
  sortedA: string,
  sortedB: string,
  winnerHeyaId: string | undefined,
  isTitleStakes: boolean
): HeyaRivalryPair {
  const base =
    existingH ?? { id: hKey, heyaAId: sortedA, heyaBId: sortedB, heat: 0, aWins: 0, bWins: 0 };
  const hHeatGain = isTitleStakes ? HEYA_HEAT_GAIN_TITLE_STAKES : HEYA_HEAT_GAIN_NORMAL;
  return {
    ...base,
    heat: Math.min(100, base.heat + hHeatGain),
    aWins: base.aWins + (winnerHeyaId === base.heyaAId ? 1 : 0),
    bWins: base.bWins + (winnerHeyaId === base.heyaBId ? 1 : 0),
  };
}

/**
 * Authoritative Bout Hook.
 * Updates rivalry state based on bout results.
 * Returns StateImpact describing rivalry updates instead of mutating state directly.
 */
export function onBoutResolved(
  world: WorldState,
  args: { result: BoutResult; day?: number },
  accumulator?: RivalryDeltaAccumulator
): StateImpact {
  const { result } = args;
  if (result.isDraw || !result.winnerRikishiId || !result.loserRikishiId) {
    return createImpactBuilder("onBoutResolvedRivalries").build();
  }

  const builder = createImpactBuilder("onBoutResolvedRivalries");
  const state = ensureRivalriesState(world);
  const key = makeRivalryKey(result.winnerRikishiId, result.loserRikishiId);
  const week = world.calendar?.currentWeek || 0;

  const rng = RNGRegistry.getSystemRNG(world, "rivalry", `bout-${key}-${week}`);
  const existing =
    (accumulator?.pairs[key] ??
      state.pairs[key]) ??
    createFreshPair(result.winnerRikishiId, result.loserRikishiId, world);

  // sameHeya is snapshotted at pair creation but rikishi can change stables
  // (mergers/closures) — refresh it from the live roster before applying.
  const rA = EntityCollection.getRikishiById(world, existing.aId);
  const rB = EntityCollection.getRikishiById(world, existing.bId);
  const sameHeya = !!rA && !!rB && rA.heyaId === rB.heyaId;
  const current = sameHeya === existing.sameHeya ? existing : { ...existing, sameHeya };

  const next = applyBoutToPairState(current, {
    rng,
    isWinForA: result.winnerRikishiId === existing.aId,
    isKinboshi: !!result.isKinboshi,
    isTitleStakes: !!result.isTitleStakes,
    closeness01: result.duration
      ? Math.min(1.0, result.duration / BOUT_DURATION_CLOSENESS_DIVISOR)
      : RIVALRY_CLOSENESS_DEFAULT,
    domination01: result.duration
      ? Math.max(0.0, 1.0 - result.duration / BOUT_DURATION_DOMINATION_DIVISOR)
      : RIVALRY_DOMINATION_DEFAULT,
    isUpset: !!result.upset,
    isFinalDay: args.day === BASHO_FINAL_DAY,
    isYushoRace: !!result.isYushoRace,
    week,
    kimarite: result.kimarite,
    winnerId: result.winnerRikishiId,
  });

  // Detection for heat spikes (crosses thresholds)
  const oldHeat = existing.heat;
  const newHeat = next.heat;
  const thresholds = HEAT_SPIKE_THRESHOLDS;
  const thresholdCrossed = thresholds.find((t) => oldHeat <= t && newHeat > t);

  if (thresholdCrossed) {
    if (rA && rB) {
      builder.logEvent(
        "RIVALRY_HEAT_SPIKE",
        "rivalry",
        {
          shikona: rA.shikona,
          rival: rB.shikona,
          winner: result.winnerRikishiId === rA.id ? rA.shikona : rB.shikona,
          loser: result.loserRikishiId === rA.id ? rA.shikona : rB.shikona,
          heat: newHeat,
          threshold: thresholdCrossed,
        },
        // Tiered importance converging on the EventBus producer's scheme —
        // never headline. Per-bout threshold crossings are structurally
        // frequent (census-shaped at the lower tiers: any sustained pairing
        // crosses 25 within a few meetings), and headline importance would
        // both invert player-facing prominence AND capture event-log
        // durability — headline events never roll off the live-log cap, so
        // high-volume noise would accumulate permanently (measured ~13k
        // spikes/year ≈ 5 MiB/year of dead save weight). See
        // docs/audit/rivalry-heat-spike-review.md.
        { importance: newHeat > 75 ? "major" : "notable" }
      );
    }
  }

  // --- D12: delta accumulation vs legacy full-copy write ---
  // With an accumulator the hook writes key-level deltas (O(1)) and the day
  // loop flushes one merged copy at day end; without one the legacy
  // full-copy impact is preserved verbatim for non-batch callers.
  // L5 fix — winnerHeyaId/loserHeyaId on BoutResult were never populated by
  // any bout-resolution path (the optional fields existed but no writer
  // ever set them), so the heya-pair channel below never fired: heya-level
  // rivalries could never form in the running game, and every consumer
  // keyed on them (training harmony, torikumi favor, the C11 influence
  // channel) read a permanently empty map. Derive the stables from the
  // participant entities the hook already loads — same semantics the
  // never-written fields intended.
  const winnerR = result.winnerRikishiId === existing.aId ? rA : rB;
  const loserR = result.winnerRikishiId === existing.aId ? rB : rA;
  const heyaAId = winnerR?.heyaId || "";
  const heyaBId = loserR?.heyaId || "";

  if (accumulator) {
    accumulator.pairs[key] = next;
    if (heyaAId && heyaBId && heyaAId !== heyaBId) {
      const hKey = makeRivalryKey(heyaAId, heyaBId);
      const [sortedA, sortedB] = heyaAId < heyaBId ? [heyaAId, heyaBId] : [heyaBId, heyaAId];
      // read-your-writes: prefer the accumulator's in-flight value so
      // multiple same-heya bouts in one day compose rather than overwrite.
      const existingH = accumulator.heyaPairs[hKey] ?? (state.heyaRivalryPairs || {})[hKey];
      accumulator.heyaPairs[hKey] = computeHeyaPairEntry(
        existingH,
        hKey,
        sortedA,
        sortedB,
        heyaAId, // the winner's stable — derived above, never the unwritten bout field
        !!result.isTitleStakes
      );
    }
    return builder.build();
  }

  // Build the updated rivalries state
  const updatedPairs = { ...state.pairs };

  // Update pairs
  updatedPairs[key] = next;

  // --- STABLE RIVALRY MERGE ---
  const updatedHeyaPairs = { ...(state.heyaRivalryPairs || {}) };

  if (heyaAId && heyaBId && heyaAId !== heyaBId) {
    const hKey = makeRivalryKey(heyaAId, heyaBId);
    const [sortedA, sortedB] = heyaAId < heyaBId ? [heyaAId, heyaBId] : [heyaBId, heyaAId];
    updatedHeyaPairs[hKey] = computeHeyaPairEntry(
      updatedHeyaPairs[hKey],
      hKey,
      sortedA,
      sortedB,
      heyaAId, // the winner's stable — derived above, never the unwritten bout field
      !!result.isTitleStakes
    );
  }

  builder.updateNarrative({
    rivalriesState: {
      version: state.version,
      pairs: updatedPairs,
      heyaRivalryPairs: updatedHeyaPairs,
    },
  });

  return builder.build();
}
