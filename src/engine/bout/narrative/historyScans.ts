/**
 * historyScans.ts — backward-scan helpers over `rikishi.history`.
 *
 * The bout log is append-only with exactly one writer
 * (boutResultApplier.ts — append + `.slice(-RIKISHI_BOUT_HISTORY_MAX)`), so
 * entries are chronological and each basho's entries are contiguous, with the
 * current basho's entries at the tail. Beats only ever need entries from the
 * most recent one or two bashos — yet several scanned the whole capped
 * (500-entry) array forward, or copied it with `[...history].reverse()` to
 * look backward.
 *
 * These helpers scan backward from the tail and stop as soon as the relevant
 * region ends — O(entries in one basho) instead of O(career).
 *
 * Equivalence contract: results are identical to the forward-scan originals
 * for every history satisfying the append-only contiguity invariant — the
 * only histories the engine can produce. The unit tests pin this equivalence
 * against naive forward implementations across the edge-case matrix.
 */
import type { MatchResultLog } from "@/engine/types/records";

/**
 * Entries for `bashoId` when those entries form the tail region of the
 * history (the current basho), in chronological order. Exactly equivalent to
 * `history.filter((h) => h.bashoId === bashoId)` under the contiguity
 * invariant: backward collection stops at the first non-matching entry,
 * which under the invariant means no earlier entry can match either.
 */
export function collectTrailingBashoEntries(
  history: readonly MatchResultLog[],
  bashoId: string
): MatchResultLog[] {
  const out: MatchResultLog[] = [];
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].bashoId !== bashoId) break;
    out.push(history[i]);
  }
  return out.reverse();
}

/**
 * The bashoId of the most recent entry that is NOT part of `currentBashoId`,
 * or undefined when no such entry exists. Exactly equivalent to
 * `[...history].reverse().find((h) => h.bashoId !== currentBashoId)?.bashoId`
 * for every input — backward iteration needs no array copy.
 */
export function findPreviousBashoId(
  history: readonly MatchResultLog[],
  currentBashoId: string
): string | undefined {
  for (let i = history.length - 1; i >= 0; i--) {
    const id = history[i].bashoId;
    if (id !== currentBashoId) return id;
  }
  return undefined;
}

/**
 * All entries for the most recent basho other than `currentBashoId`, in
 * chronological order — undefined when the rikishi has no earlier basho.
 * Exactly equivalent to filtering by the previous bashoId under the
 * contiguity invariant, in one backward pass (skipping the current-basho
 * tail region, then collecting the previous basho's region).
 */
export function collectPreviousBashoEntries(
  history: readonly MatchResultLog[],
  currentBashoId: string
): { bashoId: string; entries: MatchResultLog[] } | undefined {
  let i = history.length - 1;
  while (i >= 0 && history[i].bashoId === currentBashoId) i--;
  if (i < 0) return undefined;
  const bashoId = history[i].bashoId;
  const out: MatchResultLog[] = [];
  for (; i >= 0; i--) {
    if (history[i].bashoId !== bashoId) break;
    out.push(history[i]);
  }
  return { bashoId, entries: out.reverse() };
}
