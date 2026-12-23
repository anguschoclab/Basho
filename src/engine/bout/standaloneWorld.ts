/**
 * src/engine/bout/standaloneWorld.ts
 * ===================================
 * Standalone narrative world — the null-object WorldState for worldless bouts.
 *
 * Exhibition previews (`useExhibitionBout`) and compare-mode trial clashes
 * (`simulateBout`) resolve bouts WITHOUT a world: the bout is a culturally
 * neutral standalone showcase whose impact is discarded, so no live world is
 * threaded through. The narrative layer, however, requires a structurally
 * complete WorldState — it reads `world.rikishi` (sibling/rivalry lookups),
 * `world.history.records` (record-chase beats), and `world.year` (age math)
 * through unguarded property access. The previous inline fallback cast a
 * two-key object to WorldState; any siblinged rikishi crashed at
 * `world.rikishi.get` and any veteran kachi-koshi crashed at
 * `world.history.records` (NaN ages fail the `< 38` guard open), silently
 * stalling the onboarding wizard.
 *
 * Design rules:
 * - Type-complete with NO casts: the explicit `WorldState` return type makes
 *   the compiler enforce every required field.
 * - Empty, never synthetic: no rikishi/heyas/people are fabricated. Absence
 *   is meaningful — world-dependent beats (sibling leads, demotion scans,
 *   stablemate interviews) self-suppress instead of inventing context.
 * - Concrete `year` from the basho: ages must compute as real numbers or
 *   age-gated narrative guards fail open on NaN.
 * - Fresh object per call: the Maps/Sets are mutable; a shared singleton
 *   would cross-contaminate callers.
 */

import type { WorldState } from "@/engine/types/world";
import { createDefaultRecords } from "@/engine/history/records";
import {
  DEFAULT_START_DAY,
  DEFAULT_START_MONTH,
  DEFAULT_START_WEEK,
} from "@/constants/engine/calendar";

/**
 * Construct a type-complete, entity-empty WorldState suitable ONLY as the
 * narrative context of a standalone (worldless) bout. Never use this as a
 * simulation world — there is no roster, no economy, no basho state.
 */
export function createStandaloneNarrativeWorld(year: number): WorldState {
  return {
    id: "standalone-narrative-world",
    seed: "standalone-narrative-world",
    year,
    week: DEFAULT_START_WEEK,
    dayIndexGlobal: 0,
    cyclePhase: "interim",
    staff: new Map(),
    heyas: new Map(),
    rikishi: new Map(),
    historicalRikishi: new Map(),
    activeRikishiIds: new Set(),
    personIdentities: new Map(),
    oyakata: new Map(),
    meta: { tone: "classic", drift: {} },
    settings: { archiveMode: "standard" },
    runtime: {},
    recruitment: {},
    economy: {},
    history: {
      ledger: [],
      awardLog: [],
      almanacSnapshots: [],
      records: createDefaultRecords(),
      globalKimariteStats: {},
      allTimeKimariteStats: {},
    },
    training: { heyaStates: new Map() },
    competition: {},
    decisions: {},
    narrative: { events: { version: "1.0.0", log: [], dedupe: {} } },
    calendar: {
      year,
      month: DEFAULT_START_MONTH,
      currentWeek: DEFAULT_START_WEEK,
      currentDay: DEFAULT_START_DAY,
    },
  };
}
