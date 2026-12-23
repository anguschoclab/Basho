/**
 * dayContext.ts — per-day derived context for bout-narrative beats.
 *
 * Several beats recompute world-scale derivations that cannot change while a
 * day's bouts resolve:
 *
 *  - the makuuchi-maegashira rank floor (rank structure is frozen for the
 *    whole basho — re-ranking only happens at banzuke publication),
 *  - the day's sanshō-conditional events, indexed by rikishi (the committee's
 *    morning announcement is the sole writer and always lands before the
 *    bout loop — phase01_basho_bouts / TournamentSimulator),
 *  - the day-start sanyaku health snapshot behind pre_bout.stars_align.
 *
 * Today those are re-derived inside per-bout beat functions — a full
 * world.rikishi scan (~600+ entries) or forward event-log find (≤10k entries,
 * miss case scans everything) for every bout of the day. This module computes
 * each derivation at most once per day and shares it across every bout.
 *
 * Construction contract: build the context from the world BEFORE the first
 * bout of the day resolves and thread it through the bout pipeline (the same
 * pattern the D12 rivalry accumulator established). Fields are lazy — each is
 * computed on first access from the world captured at construction — so days
 * that never need a field never pay for it. Because the captured reference is
 * immutable, lazy evaluation cannot observe mid-day drift.
 *
 * Deliberate semantic note (documented in the perf plan): stars_align now
 * reads the health snapshot frozen at context construction instead of
 * re-scanning live state per bout. A sanyaku injured in bout N no longer
 * flips the beat for bout N+1 of day 1 — the beat means "entering the day",
 * which matches its narrative intent. Everything else is bit-exact.
 *
 * Callers without a batch driver (playoffs, interactive single-bout path)
 * build a fresh inline context per bout via buildPipeline — same cost as the
 * status quo, never worse.
 */
import type { WorldState } from "@/engine/types/world";
import type { EngineEvent } from "@/engine/types/events";

const SANYAKU_STAR_RANKS = new Set(["yokozuna", "ozeki", "sekiwake", "komusubi"]);

export interface BoutDayContext {
  /** Max rankNumber among makuuchi maegashira (0 when none) — basho-frozen. */
  readonly makuuchiMaegashiraFloor: number;
  /**
   * The log's sansho_conditional events grouped by rikishiId, each list in
   * log order. Beats apply their own remaining filters (day, condition) over
   * the small per-rikishi list — exactly equivalent to a forward `.find()`
   * over the full log.
   */
  readonly sanshoConditionalByRikishi: ReadonlyMap<string, readonly EngineEvent[]>;
  /** True when no sanyaku-ranked makuuchi rikishi is kyujo or injured. */
  readonly sanyakuAllHealthy: boolean;
}

function computeMaegashiraFloor(world: WorldState): number {
  let floor = 0;
  for (const other of world.rikishi.values()) {
    if (other.division !== "makuuchi" || other.rank !== "maegashira") continue;
    if ((other.rankNumber ?? 0) > floor) floor = other.rankNumber ?? 0;
  }
  return floor;
}

function computeSanshoIndex(world: WorldState): ReadonlyMap<string, readonly EngineEvent[]> {
  const log = world.narrative.events?.log ?? [];
  const index = new Map<string, EngineEvent[]>();
  for (const e of log) {
    if (e.data?.status !== "sansho_conditional") continue;
    const rikishiId = e.data?.rikishiId;
    if (typeof rikishiId !== "string") continue;
    const list = index.get(rikishiId);
    if (list) list.push(e);
    else index.set(rikishiId, [e]);
  }
  return index;
}

function computeSanyakuAllHealthy(world: WorldState): boolean {
  for (const r of world.rikishi.values()) {
    if (
      r.division === "makuuchi" &&
      SANYAKU_STAR_RANKS.has(r.rank ?? "") &&
      (r.isKyujo || r.injured)
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Capture `world` and lazily derive each field at most once. The same context
 * object is shared across all of a day's bouts in the batch paths.
 */
export function buildBoutDayContext(world: WorldState): BoutDayContext {
  let floor: number | undefined;
  let sansho: ReadonlyMap<string, readonly EngineEvent[]> | undefined;
  let healthy: boolean | undefined;
  return {
    get makuuchiMaegashiraFloor() {
      if (floor === undefined) floor = computeMaegashiraFloor(world);
      return floor;
    },
    get sanshoConditionalByRikishi() {
      if (sansho === undefined) sansho = computeSanshoIndex(world);
      return sansho;
    },
    get sanyakuAllHealthy() {
      if (healthy === undefined) healthy = computeSanyakuAllHealthy(world);
      return healthy;
    },
  };
}
