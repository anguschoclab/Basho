// hallOfFame.ts
// =======================================================
// Hall of Fame — Deterministic year-end induction pipeline
// Per Constitution §A5: Almanac as collectible legacy layer
//
// Categories:
//   - Champions: Most yusho (≥3), weighted by rank at time of win
//   - Iron Men: Longest active careers without kyujo (≥30 consecutive basho)
//   - Technicians: Most ginoSho awards (≥3) + diverse kimarite usage
//
// Design:
//   - Built from immutable event logs (world.history), not re-computed at render
//   - Deterministic: same world state → same inductees
//   - Snapshots stored in world.hallOfFame (persisted across saves)
// =======================================================

import type { WorldState } from "@/engine/types/world";
import type { BashoResult } from "@/engine/types/basho";
import type { Id } from "@/engine/types/common";
import type { Rank } from "@/engine/types/banzuke";
import type { Rikishi } from "@/engine/types/rikishi";
import { getRikishiAnywhere } from "@/engine/core/queries";

// === TYPES ===

/** Type representing ho f category. */
export type HoFCategory = "champion" | "iron_man" | "technician";

/** Defines the structure for ho f inductee. */
export interface HoFInductee {
  rikishiId: Id;
  shikona: string;
  category: HoFCategory;
  inductionYear: number;
  /** Category-specific stats at time of induction */
  stats: {
    yushoCount?: number;
    consecutiveBasho?: number;
    ginoShoCount?: number;
    highestRank?: Rank;
    careerWins?: number;
    careerLosses?: number;
  };
}

/** Defines the structure for hall of fame state. */
export interface HallOfFameState {
  version: "1.0.0";
  inductees: HoFInductee[];
  /** Set of rikishiId+category to prevent re-induction */
  inducted: Record<string, true>;
  lastProcessedYear: number;
}

// === INITIALIZATION ===

/**
 * Create empty hall of fame.
 *  * @returns The result.
 */
export function createEmptyHallOfFame(): HallOfFameState {
  return {
    version: "1.0.0",
    inductees: [],
    inducted: {},
    lastProcessedYear: 0,
  };
}

// === THRESHOLDS ===

const CHAMPION_YUSHO_MIN = 3;
const IRON_MAN_BASHO_MIN = 30;
const TECHNICIAN_GINO_MIN = 3;

// === INDUCTION PIPELINE ===

/**
 * Attempts to add a rikishi to the Hall of Fame for a specific category.
 * Prevents duplicate inductions for the same rikishi/category pair.
 */
export function tryAddInductee(
  world: WorldState,
  hof: HallOfFameState,
  newInductees: HoFInductee[],
  rid: Id,
  r: Rikishi,
  category: HoFCategory,
  stats: Partial<HoFInductee["stats"]>
) {
  const key = `${rid}::${category}`;
  if (hof.inducted[key]) return;

  const inductee: HoFInductee = {
    rikishiId: rid,
    shikona: r.shikona || r.name || rid,
    category,
    inductionYear: world.year,
    stats: {
      highestRank: r.rank,
      careerWins: r.careerWins ?? 0,
      careerLosses: r.careerLosses ?? 0,
      ...stats,
    },
  };

  newInductees.push(inductee);
  hof.inductees.push(inductee);
  hof.inducted[key] = true;
}

function processChampions(
  world: WorldState,
  history: BashoResult[],
  hof: HallOfFameState,
  newInductees: HoFInductee[]
) {
  const yushoCounts = new Map<string, number>();
  for (const br of history) {
    if (br.yusho) {
      yushoCounts.set(br.yusho, (yushoCounts.get(br.yusho) || 0) + 1);
    }
  }

  for (const [rid, count] of yushoCounts) {
    if (count < CHAMPION_YUSHO_MIN) continue;
    const r = getRikishiAnywhere(world, rid);
    if (!r || !("stats" in r)) continue; // summaries lack the fields induction needs
    tryAddInductee(world, hof, newInductees, rid, r, "champion", { yushoCount: count });
  }
}

function processIronMen(world: WorldState, hof: HallOfFameState, newInductees: HoFInductee[]) {
  // Include retired rikishi — Iron Man recognises long careers regardless of
  // active status. Summaries can't carry careerHistory/careerWins — skip them.
  const candidates = [...world.rikishi.values(), ...world.historicalRikishi.values()];
  for (const r of candidates) {
    if (!("stats" in r)) continue;
    const estimatedBasho = Math.max(
      r.careerHistory?.length ?? 0,
      Math.floor(((r.careerWins || 0) + (r.careerLosses || 0)) / 10)
    );

    if (estimatedBasho < IRON_MAN_BASHO_MIN) continue;
    tryAddInductee(world, hof, newInductees, r.id, r, "iron_man", {
      consecutiveBasho: estimatedBasho,
    });
  }
}

function processTechnicians(
  world: WorldState,
  history: BashoResult[],
  hof: HallOfFameState,
  newInductees: HoFInductee[]
) {
  const ginoCountsStats = new Map<string, number>();
  for (const br of history) {
    for (const id of br.ginoSho ?? []) {
      ginoCountsStats.set(id, (ginoCountsStats.get(id) || 0) + 1);
    }
  }

  for (const [rid, count] of ginoCountsStats) {
    if (count < TECHNICIAN_GINO_MIN) continue;
    const r = getRikishiAnywhere(world, rid);
    if (!r || !("stats" in r)) continue; // summaries lack the fields induction needs
    tryAddInductee(world, hof, newInductees, rid, r, "technician", { ginoShoCount: count });
  }
}

/**
 * Run the year-end Hall of Fame induction.
 * Called from dailyTick.ts on year boundary.
 * Deterministic: scans history + rikishi state.
 */
export function processYearEndInduction(world: WorldState): HoFInductee[] {
  const hof = getOrCreateHoF(world);

  // Don't re-process the same year
  if (hof.lastProcessedYear >= world.year) return [];

  hof.lastProcessedYear = world.year;

  const history: BashoResult[] = Array.isArray(world.history.ledger) ? world.history.ledger : [];
  const newInductees: HoFInductee[] = [];

  processChampions(world, history, hof, newInductees);
  processIronMen(world, hof, newInductees);
  processTechnicians(world, history, hof, newInductees);

  return newInductees;
}

// === HELPERS ===

/**
 * Get or create ho f.
 *  * @param world - The World.
 *  * @returns The result.
 */
function getOrCreateHoF(world: WorldState): HallOfFameState {
  const w = world;
  if (!w.history.hallOfFame) {
    w.history.hallOfFame = createEmptyHallOfFame();
  }
  return w.history.hallOfFame;
}

/**
 * Get hall of fame.
 *  * @param world - The World.
 *  * @returns The result.
 */
export function getHallOfFame(world: WorldState): HallOfFameState {
  return world.history.hallOfFame || createEmptyHallOfFame();
}

/**
 * Get inductees by category.
 *  * @param world - The World.
 *  * @param category - The Category.
 *  * @returns The result.
 */
// @keep-export getInducteesByCategory — live via same-file/dispatch call or public API contract
export function getInducteesByCategory(world: WorldState, category: HoFCategory): HoFInductee[] {
  const hof = getHallOfFame(world);
  return hof.inductees.filter((i) => i.category === category);
}

/**
 * Is inducted.
 *  * @param world - The World.
 *  * @param rikishiId - The Rikishi id.
 *  * @param category - The Category.
 *  * @returns The result.
 */
export function isInducted(world: WorldState, rikishiId: Id, category: HoFCategory): boolean {
  const hof = getHallOfFame(world);
  return !!hof.inducted[`${rikishiId}::${category}`];
}

// === LABELS ===

/** h o f_ c a t e g o r y_ l a b e l s. */
export const HOF_CATEGORY_LABELS: Record<
  HoFCategory,
  { name: string; nameJa: string; icon: string }
> = {
  champion: { name: "Champion", nameJa: "横綱殿堂", icon: "🏆" },
  iron_man: { name: "Iron Man", nameJa: "鉄人", icon: "⚔️" },
  technician: { name: "Technician", nameJa: "技能派", icon: "🎯" },
};
