import type { WorldState } from "@/engine/types/world";
import type { Id } from "@/engine/types/common";
import { EntityCollection } from "@/engine/core/EntityCollection";
import {
  type RivalriesState,
  type RivalryPairState,
  type RivalryKey,
} from "@/constants/engine/rivalry";
import {
  RIVALRY_DECAY_WEEKS_SHORT,
  RIVALRY_DECAY_WEEKS_MEDIUM,
  RIVALRY_DECAY_RATE_SHORT,
  RIVALRY_DECAY_RATE_MEDIUM,
  RIVALRY_DECAY_RATE_LONG,
} from "@/constants/engine/rivalry";

/**
 * Flat lookup for rivalry decay rate based on weeks since last meeting.
 */
export function getDecayRate(weeksSince: number): number {
  if (weeksSince <= RIVALRY_DECAY_WEEKS_SHORT) return RIVALRY_DECAY_RATE_SHORT;
  if (weeksSince <= RIVALRY_DECAY_WEEKS_MEDIUM) return RIVALRY_DECAY_RATE_MEDIUM;
  return RIVALRY_DECAY_RATE_LONG;
}

/**
 * Ensure rivalry state exists on world.
 * Hydrates the rivalries state if it doesn't exist.
 * Pure hydration — returns default without mutating the input world.
 */
export function ensureRivalriesState(world: WorldState): RivalriesState {
  return world.narrative.rivalriesState ?? { version: "1.0.0", pairs: {} };
}

/**
 * Canonical Pair Key Generator.
 * Creates a consistent key for a rivalry pair regardless of order.
 */
export function makeRivalryKey(aId: Id, bId: Id): RivalryKey {
  return aId < bId ? `${aId}|${bId}` : `${bId}|${aId}`;
}

/**
 * Factory for a fresh rivalry pair.
 * Creates a new rivalry pair state with default values.
 */
export function createFreshPair(id1: Id, id2: Id, world: WorldState): RivalryPairState {
  const [aId, bId] = id1 < id2 ? [id1, id2] : [id2, id1];
  const rA = EntityCollection.getRikishiById(world, aId);
  const rB = EntityCollection.getRikishiById(world, bId);

  return {
    key: `${aId}|${bId}`,
    aId,
    bId,
    heat: 0,
    meetings: 0,
    lastMetWeek: world.calendar?.currentWeek || 0,
    aWins: 0,
    bWins: 0,
    closeness: 0,
    spite: 0,
    tone: "respect",
    triggers: {},
    sameHeya: !!rA && !!rB && rA.heyaId === rB.heyaId,
  };
}

/**
 * D12 — loop-carried delta accumulator for rivalry pair writes.
 *
 * Measured defect (see docs/plans/deferred-sumo-backlog.md D12): per-bout
 * `onBoutResolved` copies the entire pair dictionary ({ ...state.pairs },
 * thousands of keys at sim scale) because the resolver wholesale-replaces
 * narrative segment keys. The accumulator collects key-level deltas across
 * a day's bouts (O(1) per bout) and the day loop flushes one merged copy.
 *
 * Byte-equivalence relies on key-disjointness: a rikishi pair updates only
 * when it fights and fights at most once per day, so no mid-day reader can
 * observe the deferral. Heya pairs DO receive multiple same-day updates —
 * writers must read existing values through `acc.heyaPairs[key] ?? base`.
 */
export interface RivalryDeltaAccumulator {
  pairs: Record<string, RivalryPairState>;
  heyaPairs: NonNullable<RivalriesState["heyaRivalryPairs"]>;
}

export function createRivalryAccumulator(): RivalryDeltaAccumulator {
  return { pairs: {}, heyaPairs: {} };
}
