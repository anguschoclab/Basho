// queries.ts
// =======================================================
// Centralized State Selectors (The "Find Rikishi" Problem)
// Single-source-of-truth query functions for all engine modules.
// Eliminates duplicated state traversal/filtering across modules.
// =======================================================

import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { RetiredRikishiSummary } from "@/engine/types/history";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Division } from "@/engine/types/banzuke";
import type { StyleBias } from "@/engine/types/training";
import type { Staff } from "@/engine/types/staff";
import type { Id } from "@/engine/types/common";
import { isSekitoriDivision } from "@/constants/engine/rankDisplay";
import {
  getAvailableStables,
  getActiveRikishi as getSelectorsActiveRikishi,
} from "@/engine/core/selectors";
import { opfsArchiveService } from "@/engine/persistence/storage/opfsArchive";
import { electronArchiveService } from "@/engine/persistence/storage/electronArchive";

// ─── Single-Entity Lookups ──────────────────────────────

/**
 * Get an active rikishi by ID.
 * @returns The Rikishi, or undefined if not found in active collection.
 */
export function getRikishi(world: WorldState, id: Id): Rikishi | undefined {
  return world.rikishi.get(id);
}

/**
 * Get a rikishi by ID from either active or historical collection.
 * The returned entry may be a full Rikishi (active, or retired-but-not-yet-summarized)
 * or a compact RetiredRikishiSummary (after year-end summarization).
 * Use isRetiredRikishiSummaryEntry() to discriminate, or getRetiredRikishiSummary() to
 * narrow to summaries only.
 * @returns The Rikishi | RetiredRikishiSummary, or undefined if not found.
 */
export function getRikishiAnywhere(
  world: WorldState,
  id: Id
): Rikishi | RetiredRikishiSummary | undefined {
  return world.rikishi.get(id) || world.historicalRikishi?.get(id);
}

/**
 * Returns a RetiredRikishiSummary from historicalRikishi, or undefined if the
 * entry is missing or is a full Rikishi (not yet summarized).
 */
export function getRetiredRikishiSummary(
  world: WorldState,
  id: Id
): RetiredRikishiSummary | undefined {
  const entry = world.historicalRikishi?.get(id);
  if (!entry) return undefined;
  if (isRetiredRikishiSummaryEntry(entry)) return entry;
  return undefined;
}

/**
 * Type guard: returns true if the entry is a RetiredRikishiSummary.
 */
export function isRetiredRikishiSummaryEntry(entry: unknown): entry is RetiredRikishiSummary {
  return (
    !!entry && typeof entry === "object" && (entry as { isSummary?: unknown }).isSummary === true
  );
}

/**
 * Load a full Rikishi record from cold storage by ID.
 * Use this when a RetiredRikishiSummary is present but the caller needs the
 * full career detail (e.g., a deep historical profile view).
 * @returns The full Rikishi, or null if not archived / not found.
 */
export async function loadFullRikishiRecord(id: Id): Promise<Rikishi | null> {
  const archiveService =
    typeof window !== "undefined" && window.__ELECTRON__ === true
      ? electronArchiveService
      : opfsArchiveService;
  return archiveService.retrieveFullRikishiRecord(id);
}

/**
 * Get a heya by ID.
 * @returns The Heya, or undefined if not found.
 */
export function getHeya(world: WorldState, id: Id): Heya | undefined {
  return world.heyas.get(id);
}

/**
 * Get the player's heya.
 * @returns The Heya, or undefined if playerHeyaId is not set or heya not found.
 */
export function getPlayerHeya(world: WorldState): Heya | undefined {
  if (!world.playerHeyaId) return undefined;
  return world.heyas.get(world.playerHeyaId);
}

/**
 * Resolve the Oyakata for a given heya, following heya → oyakataId → oyakata.
 * @returns The Oyakata, or undefined if heya or oyakata not found.
 */
export function getOyakataForHeya(world: WorldState, heyaId: Id): Oyakata | undefined {
  const heya = world.heyas.get(heyaId);
  if (!heya) return undefined;
  return world.oyakata.get(heya.oyakataId);
}

// ─── Roster Queries ─────────────────────────────────────

/**
 * Get the rikishi IDs for a heya, safely returning an empty array
 * if the heya is not found.
 */
export function getHeyaRosterIds(world: WorldState, heyaId: Id): Id[] {
  const heya = world.heyas.get(heyaId);
  return [...new Set(heya?.rikishiIds ?? [])];
}

// Memoization caches for roster queries (cleared when week changes).
// Keyed per-WorldState via WeakMap so that a second world in the same
// process (new game load, parallel sims, tests) can never inherit another
// world's roster — see V7-B13. Entries are GC'd with their world.
let rosterCache = new WeakMap<WorldState, Map<string, { week: number; roster: Rikishi[] }>>();
let styleBiasCache = new WeakMap<WorldState, Map<string, { week: number; bias: StyleBias }>>();

/**
 * Clear memoization caches for roster and style bias queries.
 * Should be called at the start of each new week to ensure cache invalidation.
 */
export function clearQueryCaches(): void {
  rosterCache = new WeakMap();
  styleBiasCache = new WeakMap();
}

/**
 * Get the resolved Rikishi objects for a heya's roster.
 * Skips any IDs that don't resolve (dangling references).
 * Memoized per heya per week to avoid redundant lookups.
 *
 * @contract This returns all resolved rikishi, including retired members,
 * if their IDs are still present in `heya.rikishiIds`. For strictly active
 * (non-retired) roster queries, use `EntityCollection.getHeyaRoster(world, heyaId)`.
 */
export function getHeyaRoster(world: WorldState, heyaId: Id): Rikishi[] {
  const cacheKey = `${heyaId}`;
  const currentWeek = world.week ?? 0;
  let worldCache = rosterCache.get(world);
  const cached = worldCache?.get(cacheKey);

  if (cached && cached.week === currentWeek) {
    return cached.roster;
  }

  const ids = getHeyaRosterIds(world, heyaId);
  const roster: Rikishi[] = [];
  for (const id of ids) {
    const r = world.rikishi.get(id);
    if (r) roster.push(r);
  }

  if (!worldCache) {
    worldCache = new Map();
    rosterCache.set(world, worldCache);
  }
  worldCache.set(cacheKey, { week: currentWeek, roster });
  return roster;
}

/**
 * Count sekitori (makuuchi + juryo division) rikishi in a heya.
 */
export function getSekitoriInHeya(world: WorldState, heyaId: Id): number {
  const roster = getHeyaRoster(world, heyaId);
  let count = 0;
  for (const r of roster) {
    if (isSekitoriDivision(r.division)) count += 1;
  }
  return count;
}

/**
 * Determine the style bias (oshi / yotsu / neutral) of a heya's roster.
 * Identical logic that was duplicated in npcAI.ts and perception.ts.
 * Memoized per heya per week to avoid redundant calculations.
 */
export function getHeyaStyleBias(world: WorldState, heyaId: Id): StyleBias {
  const cacheKey = `${heyaId}`;
  const currentWeek = world.week ?? 0;
  let worldCache = styleBiasCache.get(world);
  const cached = worldCache?.get(cacheKey);

  if (cached && cached.week === currentWeek) {
    return cached.bias;
  }

  const roster = getHeyaRoster(world, heyaId);
  let oshi = 0;
  let yotsu = 0;
  for (const r of roster) {
    if (r.style === "oshi") oshi += 1;
    if (r.style === "yotsu") yotsu += 1;
  }
  const bias: StyleBias = oshi === yotsu ? "neutral" : oshi > yotsu ? "oshi" : "yotsu";

  if (!worldCache) {
    worldCache = new Map();
    styleBiasCache.set(world, worldCache);
  }
  worldCache.set(cacheKey, { week: currentWeek, bias });
  return bias;
}

// ─── Cross-Heya Queries ─────────────────────────────────

/**
 * Get all heyas as an array (stable iteration order from the Map).
 */
export function getAllHeyas(world: WorldState): Heya[] {
  return getAvailableStables(world);
}

/**
 * Get all NPC-managed heyas (excludes the player heya).
 */
export function getNPCHeyas(world: WorldState): Heya[] {
  const playerHeyaId = world.playerHeyaId;
  const out: Heya[] = [];
  for (const heya of getAvailableStables(world)) {
    if (heya.id !== playerHeyaId) out.push(heya);
  }
  return out;
}

// ─── Rikishi Collection Queries ─────────────────────────

/**
 * Get all active rikishi as an array.
 * "Active" = present in world.rikishi (the map is the canonical set).
 * NOTE: Also available from selectors.ts for cached access.
 */
// @keep-export getSelectorsActiveRikishi
export { getSelectorsActiveRikishi as getActiveRikishi };

/**
 * Get all active rikishi in a specific division.
 */
export function getRikishiByDivision(world: WorldState, division: Division): Rikishi[] {
  const out: Rikishi[] = [];
  for (const r of getSelectorsActiveRikishi(world)) {
    if (r.division === division) out.push(r);
  }
  return out;
}

/**
 * Get the currently active basho state, or undefined if no basho is active.
 */
export function getCurrentBasho(world: WorldState) {
  return world.competition.basho;
}
/**
 * Get all staff associated with a specific heyaId.
 */
export function getHeyaStaff(world: WorldState, heyaId: Id): Staff[] {
  const heya = world.heyas.get(heyaId);
  const staffIds = heya?.staffIds ?? [];
  const staffList: Staff[] = [];
  for (const id of staffIds) {
    const s = world.staff.get(id);
    if (s) staffList.push(s);
  }
  return staffList;
}

/**
 * Immutably update a heya in the world, returning a new WorldState.
 * Returns the same world reference if the heyaId is not found.
 */
export function updateHeyaInWorld(world: WorldState, heyaId: Id, patch: Partial<Heya>): WorldState {
  const heya = world.heyas.get(heyaId);
  if (!heya) return world;
  const updatedHeyas = new Map(world.heyas);
  updatedHeyas.set(heyaId, { ...heya, ...patch });
  return { ...world, heyas: updatedHeyas };
}
