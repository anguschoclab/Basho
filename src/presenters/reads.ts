/**
 * presenters/reads.ts — world-state read models and entity accessors.
 *
 * INTENTIONAL MODULE (Wave 7): every pure read the UI may perform over
 * world state — entity accessors, roster/lineage/finance/legacy derivations,
 * the fog-of-war perception channel, and content lookup services. Everything
 * here is read-only: no mutation, no command dispatch, no simulation.
 */

import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { RetiredRikishiSummary } from "@/engine/types/history";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Staff } from "@/engine/types/staff";
import type { BashoResult } from "@/engine/types/basho";
import type { TalentPoolWorldState } from "@/engine/types/talent";
import { rngFromSeed } from "@/engine/core/rng";
import { convertCandidateToRikishi } from "@/engine/generation/CandidateBuilder";
import {
  getActiveRikishi as engineGetActiveRikishi,
  getHeyaStaff as engineGetHeyaStaff,
} from "@/engine/core/queries";

// ── Canonical entity accessors ──────────────────────────────────────────────

export {
  getRikishi,
  getHeya,
  getOyakataForHeya,
  getAllHeyas,
  getHeyaRoster,
  getRikishiAnywhere,
  getRetiredRikishiSummary,
  isRetiredRikishiSummaryEntry,
  loadFullRikishiRecord,
  getPlayerHeya,
  getSekitoriInHeya,
  getActiveRikishi,
  getRikishiByDivision,
} from "@/engine/core/queries";

// ── Bookmark accessors ──────────────────────────────────────────────────────

export { getAllBookmarks, getBookmarksByType } from "@/engine/bookmark/BookmarkService";

// ── Accessor implementations (absorbed from worldAccess) ────────────────────

export function getOyakata(world: WorldState, id: string): Oyakata | undefined {
  return world.oyakata.get(id);
}

export function getAllRikishi(world: WorldState): Rikishi[] {
  return engineGetActiveRikishi(world);
}

export function getAllOyakata(world: WorldState): Oyakata[] {
  return Array.from(world.oyakata.values());
}

export function getStaffMember(world: WorldState, id: string): Staff | undefined {
  return world.staff.get(id);
}

export function getHeyaStaffList(world: WorldState, heyaId: string): Staff[] {
  return engineGetHeyaStaff(world, heyaId);
}

export function getHistory(world: WorldState): BashoResult[] {
  return world.history.ledger ?? [];
}

export function getHeyaCount(world: WorldState): number {
  return world.heyas.size;
}

export function getRikishiMap(world: WorldState): Map<string, Rikishi> {
  return world.rikishi;
}

export function getHistoricalRikishi(
  world: WorldState,
  id: string
): Rikishi | RetiredRikishiSummary | undefined {
  return world.historicalRikishi?.get(id);
}

export function getGlobalCupChampion(world: WorldState): Rikishi | undefined {
  const championId = world.competition.globalCup?.championId;
  return championId ? world.rikishi.get(championId) : undefined;
}

export function getTalentPool(world: WorldState): TalentPoolWorldState | undefined {
  return world.recruitment.talentPool;
}

/**
 * Resolve the sim-side rikishi for a UI compare entry. Roster entries carry a
 * rikishi `id` and resolve directly; scouting prospects carry `candidateId`
 * instead — materialize an honest proxy from the candidate's real stats +
 * combat profile. Returns undefined when neither path resolves, so callers
 * can render "unavailable" rather than fabricate a verdict.
 */
export function resolveBoutParticipant(
  world: WorldState,
  uiLike: { id?: string; candidateId?: string }
): Rikishi | undefined {
  const direct = uiLike.id ? world.rikishi.get(uiLike.id) : undefined;
  if (direct) return direct;
  const candidateId = uiLike.candidateId ?? uiLike.id;
  if (!candidateId) return undefined;
  const candidate = world.recruitment.talentPool?.candidates?.[candidateId];
  if (!candidate) return undefined;
  const rng = rngFromSeed(`compare_${candidateId}_${world.year}`, "scouting", "materialize");
  return convertCandidateToRikishi({
    candidate,
    rng,
    currentYear: world.year,
    heyaId: world.playerHeyaId ?? "",
  });
}

// ── Derivation reads (pure functions of world state) ────────────────────────

export { deriveStableHarmony } from "@/engine/welfare/harmony";
export { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
export { sortStandings } from "@/engine/utils/sort";
export { baseTenure } from "@/engine/legacy/tenure";
export { getMentor, menteesOf, getLineageTree } from "@/engine/legacy/lineage";
export { computeSignChance, deriveScoutStats } from "@/engine/recruitment/scoutMissions";
export { getHeyaRosterTarget } from "@/engine/generation/RecruitmentController";
export { calculateGains, computeDisplayTrainingMultiplier } from "@/engine/training/TrainingMath";
export { repairCostFor } from "@/engine/economy/facilityWear";
export {
  listVisibleCandidates,
  getCandidateScoutingLevel,
  getForeignCountInHeya,
  resolveForeignRegionalPresence,
} from "@/engine/generation/TalentPoolScouting";
export { listNPCWatchedCandidates, getTopSuitor } from "@/engine/generation/CandidatePoolService";
export { getHeyaForeignUsage } from "@/engine/utils/citizenshipUtils";
export { objectiveProgress } from "@/engine/types/objectives";
export { makeBashoKey } from "@/engine/history/historyIndex";
export {
  generateDynastyReport,
  getLegacyTierTrainingBonus,
  deriveLegacyTier,
} from "@/engine/legacy/legacyTiers";
export { findEligibleSuccessors } from "@/engine/legacy/successionEligibility";
export { evaluatePlayerFounding } from "@/engine/lifecycle/playerFounding";
export { compareBanzuke } from "@/engine/banzuke/banzukeOps";
export { deriveSignatureKimarite } from "@/engine/rikishi/signatureKimarite";
export { generateToshiyoriName } from "@/engine/shikona/toshiyoriNames";
export { getWorldCivilDate } from "@/engine/calendar/worldCivilDate";
export { findNextRokuyoDate } from "@/engine/uranai/calculations";
export { createDefaultRivalriesState } from "@/engine/narrative/rivalry/rivalriesState";
export { createDefaultRecords } from "@/engine/history/records";
export * as talentpool from "@/engine/generation/TalentPoolService";

// ── Fog-of-war perception channel — the ONLY talent-ability reads UI may use ──

export {
  perceivedTalentSeed,
  perceivedCandidateStat,
  perceivedCandidatePotentialStats,
  scoutNoiseSpreadForHeya,
} from "@/engine/recruitment/perceivedTalent";
export { perceivedCA, perceivedPA } from "@/engine/recruitment/perceivedAbility";
export { currentAbility, potentialAbility } from "@/engine/development/caPa";

// ── Division-scoped standings reads — the ONLY correct way to scan standings ──

export {
  scopedEntries,
  maxWinsInDivision,
  leaderWinsByDivision,
} from "@/engine/basho/scopedStandings";

// ── Content lookup services (read-only content access) ──────────────────────

export { GlossaryService } from "@/engine/narrative/glossary/GlossaryService";
export { MentorshipService } from "@/engine/training/MentorshipService";
export { SparringService } from "@/engine/training/SparringService";
