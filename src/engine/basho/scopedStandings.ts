/**
 * scopedStandings.ts
 * ==================
 * Canonical division-scoped standings reads — the single correct way to
 * compute leaders, max wins, and leaderboards off `BashoState.standings`.
 *
 * WHY THIS MODULE EXISTS: `basho.standings` is one flat map across EVERY
 * division, and the divisions fight structurally different tournaments
 * (makuuchi 15 bouts, lower divisions 7). Any min/max/leader scan over the
 * flat table compares incomparable formats — makuuchi win totals dominate
 * every scan, so lower-division contention logic dies on arrival and NPC
 * evaluation misfires (the §3 flat-standings defect class). The engine-
 * reviewer "Flat Standings Scan" gate flags unscoped iterations.
 *
 * Scoping keys off the RIKISHI'S division — never pool membership: mixed
 * juryo-crossover pools exist (a juryo rikishi called up into a makuuchi
 * card is still a juryo entrant for leader math). Entries whose rikishi is
 * absent from the lookup are excluded — pass a division-complete lookup
 * (`world.rikishi` always is; matchmaking pools are for their division).
 *
 * Precedent: boutContention.ts pioneered the WeakMap-cached per-division
 * leader scan; calculateDivisionStandings (PlayoffResolver) is the correct
 * table-building consumer for lifecycle publishing.
 */

import type { Division } from "@/engine/types/banzuke";
import type { Rikishi } from "@/engine/types/rikishi";

/** Minimal structural shape — anything carrying a division key scopes the scan. */
export type DivisionBearer = { division: Division };

export interface StandingsRecordLike {
  wins: number;
  losses: number;
  absences?: number;
}

// Per-table memo: leader scans recur per bout/pairing pass within one day,
// and standings are rebuilt as a new Map per resolution step, so the cache
// invalidates naturally; the lookup guard covers swapped rikishi maps.
const leaderWinsCache = new WeakMap<
  ReadonlyMap<string, StandingsRecordLike>,
  { lookup: ReadonlyMap<string, DivisionBearer>; byDivision: Map<Division, number> }
>();

/**
 * Max wins per division over the standings table, keyed off rikishi division.
 * Entries absent from the lookup contribute to NO division.
 */
export function leaderWinsByDivision(
  standings: ReadonlyMap<string, StandingsRecordLike>,
  lookup: ReadonlyMap<string, DivisionBearer>
): Map<Division, number> {
  const cached = leaderWinsCache.get(standings);
  if (cached && cached.lookup === lookup) return cached.byDivision;

  const byDivision = new Map<Division, number>();
  for (const [id, record] of standings) {
    const bearer = lookup.get(id);
    if (!bearer) continue;
    const current = byDivision.get(bearer.division) ?? 0;
    if (record.wins > current) byDivision.set(bearer.division, record.wins);
  }
  leaderWinsCache.set(standings, { lookup, byDivision });
  return byDivision;
}

/** Max wins among standings entries whose rikishi competes in `division`. */
export function maxWinsInDivision(
  standings: ReadonlyMap<string, StandingsRecordLike> | undefined,
  lookup: ReadonlyMap<string, DivisionBearer>,
  division: Division
): number {
  if (!standings || standings.size === 0) return 0;
  return leaderWinsByDivision(standings, lookup).get(division) ?? 0;
}

/**
 * Standings entries restricted to one division, in insertion order — the
 * building block for division-scoped leaderboards. Pair with sortStandings
 * for ranked output.
 */
export function scopedEntries(
  standings: ReadonlyMap<string, StandingsRecordLike>,
  lookup: ReadonlyMap<string, DivisionBearer>,
  division: Division
): Array<{ id: string; wins: number; losses: number }> {
  const out: Array<{ id: string; wins: number; losses: number }> = [];
  for (const [id, record] of standings) {
    const bearer = lookup.get(id);
    if (!bearer || bearer.division !== division) continue;
    out.push({ id, wins: record.wins, losses: record.losses });
  }
  return out;
}

/**
 * Convenience adapter: build the lookup from any rikishi-keyed map — the
 * world's rikishi map or a matchmaking pool's id map both satisfy it.
 */
export function rikishiLookup(
  rikishi: ReadonlyMap<string, Rikishi>
): ReadonlyMap<string, DivisionBearer> {
  return rikishi;
}
