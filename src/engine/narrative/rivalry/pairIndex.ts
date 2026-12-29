/**
 * Rikishi→rivalry-pair reverse index, WeakMap-cached per pairs-record object.
 *
 * The rikishi-level rivalry pair registry grows large at sim scale (~9k pairs
 * measured in L8 probes). Several cognition paths need "the pairs touching
 * THIS heya's roster" and were scanning the entire registry per heya per
 * resolution — O(pairs × heyas × resolutions) per weekly phase. The registry
 * object is immutable within a phase execution (impact composition), so the
 * reverse index is built once per registry object and reused: total cost
 * becomes O(pairs) per phase plus O(roster-pairs) per consumer.
 *
 * Determinism: the index only feeds max/filter aggregations — iteration
 * order never reaches behavior. Memory: WeakMap entries die with the
 * registry object (rebuilt fresh by the weekly decay tick).
 */
import type { RivalryPairState } from "@/constants/engine/rivalry";
import type { Id } from "@/engine/types/common";

export type RivalryPairEntry = readonly [string, RivalryPairState];

const cache = new WeakMap<object, Map<Id, RivalryPairEntry[]>>();

/** Reverse index rikishiId → [pairKey, pair] entries touching that rikishi. */
export function rivalryPairIndex(pairs: Record<string, RivalryPairState>): Map<Id, RivalryPairEntry[]> {
  let idx = cache.get(pairs);
  if (idx) return idx;
  idx = new Map<Id, RivalryPairEntry[]>();
  for (const key of Object.keys(pairs)) {
    const pair = pairs[key];
    const entry: RivalryPairEntry = [key, pair];
    const aList = idx.get(pair.aId);
    if (aList) aList.push(entry); else idx.set(pair.aId, [entry]);
    const bList = idx.get(pair.bId);
    if (bList) bList.push(entry); else idx.set(pair.bId, [entry]);
  }
  cache.set(pairs, idx);
  return idx;
}

/**
 * Max heat across pairs touching any of the given rikishi — the exact
 * aggregation both perception.bandRivalry and attribution.maxRivalryHeat
 * compute. A pair appears in both members' index lists; visited keys dedupe
 * the double-count so each pair is read once.
 */
export function maxHeatForRoster(
  pairs: Record<string, RivalryPairState>,
  rosterIds: readonly Id[]
): number {
  if (rosterIds.length === 0) return 0;
  const idx = rivalryPairIndex(pairs);
  // Small rosters: dedupe via a reused object-key set sized to the roster's
  // pair neighborhood. Pairs are few per rikishi — a plain Set is cheapest.
  const seen = new Set<string>();
  let max = 0;
  for (const rid of rosterIds) {
    const list = idx.get(rid);
    if (!list) continue;
    for (const [key, pair] of list) {
      if (seen.has(key)) continue;
      seen.add(key);
      if (pair.heat > max) max = pair.heat;
    }
  }
  return max;
}
