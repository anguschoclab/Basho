/**
 * src/engine/bout/boutContention.ts
 * =================================
 * Yusho contention and playoff scenario detection.
 * Extracted from boutResolver.ts for SRP separation.
 *
 * BashoState.standings is a single flat map across EVERY division — all
 * leader math must scope to the bout's division (a Juryo leader must not
 * suppress a Makuuchi yusho race). For cross-division callup bouts each side
 * is measured against its own division's leader.
 */

import type { Rikishi } from "@/engine/types/rikishi";
import type { BashoState, StandingsTableRuntime } from "@/engine/types/basho";
import type { WorldState } from "@/engine/types/world";
import { CONTENTION_WINDOW, FINAL_DAY } from "@/constants/engine/physics";

// Per-bout memo: the two isYushoContention leader scans (east + west division,
// plus isPlayoffScenario's third) share one full standings pass. Keyed on the
// standings Map object — standings are rebuilt as a new Map per bout, so the
// cache invalidates naturally; the rikishi-map guard covers swapped worlds.
const leaderWinsCache = new WeakMap<
  StandingsTableRuntime,
  { rikishi: WorldState["rikishi"]; byDivision: Map<Rikishi["division"], number> }
>();

function leaderWinsByDivision(
  basho: BashoState,
  world: WorldState
): Map<Rikishi["division"], number> {
  const standings = basho.standings;
  const cached = leaderWinsCache.get(standings);
  if (cached && cached.rikishi === world.rikishi) return cached.byDivision;

  const byDivision = new Map<Rikishi["division"], number>();
  for (const [rid, record] of standings) {
    const r = world.rikishi.get(rid);
    if (!r) continue;
    const current = byDivision.get(r.division) ?? 0;
    if (record.wins > current) byDivision.set(r.division, record.wins);
  }
  leaderWinsCache.set(standings, { rikishi: world.rikishi, byDivision });
  return byDivision;
}

/** Max wins among standings entries whose rikishi competes in `division`. */
export function getLeaderWins(
  basho: BashoState,
  world: WorldState,
  division: Rikishi["division"]
): number {
  const standings = basho.standings;
  if (!standings || standings.size === 0) return 0;
  return leaderWinsByDivision(basho, world).get(division) ?? 0;
}

export function isYushoContention(
  east: Rikishi,
  west: Rikishi,
  basho: BashoState,
  world: WorldState
): boolean {
  const standings = basho.standings;
  if (!standings || standings.size === 0) return false;

  const inWindow = (r: Rikishi) =>
    getLeaderWins(basho, world, r.division) - (standings.get(r.id)?.wins ?? 0) <= CONTENTION_WINDOW;
  return inWindow(east) && inWindow(west);
}

export function isPlayoffScenario(
  east: Rikishi,
  west: Rikishi,
  basho: BashoState,
  world: WorldState
): boolean {
  if (basho.day !== FINAL_DAY || east.division !== west.division) return false;

  const standings = basho.standings;
  if (!standings || standings.size === 0) return false;

  const maxWins = getLeaderWins(basho, world, east.division);
  const eastWins = standings.get(east.id)?.wins ?? 0;
  const westWins = standings.get(west.id)?.wins ?? 0;

  return eastWins === maxWins && westWins === maxWins && eastWins === westWins;
}

export interface TitleDeciderInfo {
  /** The one-back fighter(s) who can still tie the top with a win. */
  contenderIds: string[];
  /** Standings leader(s) in this division (max wins). */
  leaderIds: string[];
  /** Both fighters are one back — whoever wins forces a playoff. */
  bothCanTie: boolean;
  /** Division-leader win total entering the day. */
  leaderWins: number;
}

/**
 * W AA — "must win to force a playoff": the one-behind case isPlayoffScenario
 * misses. Fires on the final day when exactly one side (or both) can reach
 * the division lead with a win — covering contender-vs-scrub and
 * contender-vs-leader. Both-tied-at-top stays isPlayoffScenario's lane.
 */
export function getTitleDecider(
  east: Rikishi,
  west: Rikishi,
  basho: BashoState,
  world: WorldState
): TitleDeciderInfo | null {
  if (basho.day !== FINAL_DAY || east.division !== west.division) return null;

  const standings = basho.standings;
  if (!standings || standings.size === 0) return null;

  const maxWins = getLeaderWins(basho, world, east.division);
  const eastWins = standings.get(east.id)?.wins ?? 0;
  const westWins = standings.get(west.id)?.wins ?? 0;

  // Both already tied at the top — the plain playoff-scenario lane.
  if (eastWins === maxWins && westWins === maxWins) return null;

  const eastCan = eastWins + 1 === maxWins;
  const westCan = westWins + 1 === maxWins;
  if (!eastCan && !westCan) return null;

  const contenderIds = [eastCan ? east.id : null, westCan ? west.id : null].filter(
    (id): id is string => id !== null
  );
  const leaderIds: string[] = [];
  for (const [rid, rec] of standings) {
    if (rec.wins !== maxWins) continue;
    const r = world.rikishi.get(rid);
    if (r?.division === east.division) leaderIds.push(rid);
  }

  return { contenderIds, leaderIds, bothCanTie: eastCan && westCan, leaderWins: maxWins };
}
