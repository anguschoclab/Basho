import { stableTieBreak } from "@/engine/utils/sort";
import { phase02_context } from "@/engine/tick/phases/phase02_context";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { WorldState } from "@/engine/types/world";
import type { HeyaTrainingState, SparringState } from "@/engine/types/training";
import type { BashoState } from "@/engine/types/basho";
import type { SerializedBashoState, RikishiAssessmentEntry } from "@/engine/types/save";
import type { SponsorPool } from "@/engine/types/sponsors";
import type { SerializedSponsorPool } from "@/engine/types/save";
import type { SerializedWorldState } from "@/engine/types/save";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Heya } from "@/engine/types/heya";
import { resetImpactTimestampCounter } from "@/engine/core/StateImpact";
import { reportWorldIdIntegrity } from "@/engine/core/idIntegrity";
import { RANK_HIERARCHY } from "@/engine/types/banzuke";
import { warn } from "@/engine/utils/Logger";
import { ensureAvatarIdentities } from "@/engine/generation/avatarGenerator";
import { BardEngine } from "@/engine/bard/BardEngine";
import { createDefaultRecords } from "@/engine/types/records";
import { computeConsecutiveBashoFought } from "@/engine/history/records";

/**
 * Serialization Service handles the transformation between runtime Maps
 * and JSON-safe SerializedWorldState objects.
 */

/**
 * Serializes a Map or Record to a sorted JSON-safe object.
 */
function mapToObject<T>(map: Map<string, T> | Record<string, T>): Record<string, T> {
  if (!(map instanceof Map)) return map;
  const obj: Record<string, T> = {};
  const keys = Array.from(map.keys()).sort(stableTieBreak);
  for (const key of keys) {
    const value = map.get(key);
    if (value !== undefined) obj[key] = value;
  }
  return obj;
}

/**
 * Deserializes a JSON object into a runtime Map with sorted keys.
 */
function objectToMap<T>(obj: Record<string, T | undefined>): Map<string, T> {
  const map = new Map<string, T>();
  if (!obj) return map;
  for (const key of Object.keys(obj).sort(stableTieBreak)) {
    const v = obj[key];
    if (v !== undefined) map.set(key, v);
  }
  return map;
}

/**
 * Restore derived rikishi fields introduced after older saves were written.
 * consecutiveBashoFought backfills from the careerHistory tail; later
 * publishes maintain the live counter.
 */
function backfillRikishiDerived(rikishi: Map<string, Rikishi>): Map<string, Rikishi> {
  for (const r of rikishi.values()) {
    if (r.consecutiveBashoFought === undefined) {
      r.consecutiveBashoFought = computeConsecutiveBashoFought(r.careerHistory);
    }
  }
  return rikishi;
}

/**
 * Serialize basho state.
 */
function serializeBashoState(basho: BashoState): SerializedBashoState {
  return {
    id: basho.id,
    year: basho.year,
    bashoNumber: basho.bashoNumber,
    bashoName: basho.bashoName,
    day: basho.day,
    currentDay: basho.currentDay,
    isActive: basho.isActive,
    matches: basho.matches,
    standings: mapToObject(basho.standings),
    ...(basho.kinboshiThisBasho ? { kinboshiThisBasho: basho.kinboshiThisBasho } : {}),
    // Mid-basho resume needs the accumulated schedule/results/metrics and
    // the exhibition flag — previously dropped on save (V16-B24).
    ...(basho.schedule ? { schedule: basho.schedule } : {}),
    ...(basho.results ? { results: basho.results } : {}),
    ...(basho.boutMetrics ? { boutMetrics: basho.boutMetrics } : {}),
    ...(basho.isExhibition ? { isExhibition: true } : {}),
    ...(basho.exhibitionName ? { exhibitionName: basho.exhibitionName } : {}),
    ...(basho.dohyoCondition ? { dohyoCondition: basho.dohyoCondition } : {}),
    ...(basho.maezumo ? { maezumo: basho.maezumo } : {}),
    ...(basho.postedThroughDay !== undefined ? { postedThroughDay: basho.postedThroughDay } : {}),
    ...(basho.reenteredOnDay ? { reenteredOnDay: basho.reenteredOnDay } : {}),
    // Attendance day entries are immutable facts — a mid-basho save must
    // restore them verbatim or finalized crowds would recompute on reload.
    ...(basho.attendance ? { attendance: basho.attendance } : {}),
  };
}

/**
 * Deserialize basho state.
 */
function deserializeBashoState(basho: SerializedBashoState): BashoState {
  return {
    id: basho.id,
    year: basho.year,
    bashoNumber: basho.bashoNumber,
    bashoName: basho.bashoName,
    day: basho.day,
    // Pass-through: currentDay is optional in BashoState — absence is legitimate
    // state and the `?? day` fallback invented data the save never had.
    currentDay: basho.currentDay,
    matches: basho.matches,
    standings: objectToMap(basho.standings),
    ...(basho.kinboshiThisBasho ? { kinboshiThisBasho: basho.kinboshiThisBasho } : {}),
    schedule: basho.schedule,
    results: basho.results,
    boutMetrics: basho.boutMetrics,
    isExhibition: basho.isExhibition,
    exhibitionName: basho.exhibitionName,
    isActive: basho.isActive ?? true,
    dohyoCondition: basho.dohyoCondition,
    ...(basho.maezumo ? { maezumo: basho.maezumo } : {}),
    ...(basho.postedThroughDay !== undefined ? { postedThroughDay: basho.postedThroughDay } : {}),
    ...(basho.reenteredOnDay ? { reenteredOnDay: basho.reenteredOnDay } : {}),
    ...(basho.attendance ? { attendance: basho.attendance } : {}),
  };
}

/**
 * Transform WorldState to SerializedWorldState.
 * NOTE: transientContext is intentionally excluded — it is ephemeral and
 * must be rebuilt by rebuildTransientContext() on load.
 */
function serializeWorld(world: WorldState): SerializedWorldState {
  // transientContext is intentionally excluded — it is ephemeral
  return {
    seed: world.seed,
    year: world.year,
    week: world.week,
    cyclePhase: world.cyclePhase,
    heyas: mapToObject(world.heyas),
    personIdentities: mapToObject(world.personIdentities || new Map()),
    closedHeyas: mapToObject(world.closedHeyas || new Map()),
    rikishi: mapToObject(world.rikishi),
    historicalRikishi: mapToObject(world.historicalRikishi || new Map()),
    activeRikishiIds: Array.from(world.activeRikishiIds),
    oyakata: mapToObject(world.oyakata),
    staff: mapToObject(world.staff || new Map()),
    lineage: world.lineage || [],
    narrative: {
      events: world.narrative.events,
      activeChains: world.narrative.activeChains,
      chainCooldowns: world.narrative.chainCooldowns,
      chronicle: world.narrative.chronicle,
      rivalriesState: world.narrative.rivalriesState,
      culture: world.narrative.culture,
    },
    playerHeyaId: world.playerHeyaId,
    dayIndexGlobal: world.dayIndexGlobal,
    settings: world.settings,
    ftue: world.ftue,


    calendar: world.calendar,

    meta: world.meta,

    tutorialState: world.tutorialState,

    gyojiPool: world.gyojiPool,
    shimpanPool: world.shimpanPool,

    bloodlineRegistry: world.bloodlineRegistry,

    heyaBrandIdentities: world.heyaBrandIdentities
      ? mapToObject(world.heyaBrandIdentities)
      : undefined,

    gameOver: world.gameOver,

    // Runtime-control segment — persisted progress subset only; the ephemeral
    // run-mode flags are never written to saves.
    // Convert the nested Map explicitly — JSON.stringify would otherwise
    // reduce rikishiAssessments to {} and crash PreBashoAssessment on load.
    runtime: {
      interimDaysRemaining: world.runtime.interimDaysRemaining,
      postBashoDays: world.runtime.postBashoDays,
      daysSinceLastWeeklyTick: world.runtime.daysSinceLastWeeklyTick,
      populationTarget: world.runtime.populationTarget,
      recruitmentWindow: world.runtime.recruitmentWindow,
      postBashoMeta: world.runtime.postBashoMeta,
      preBashoAssessment: world.runtime.preBashoAssessment
        ? {
            ...world.runtime.preBashoAssessment,
            rikishiAssessments: mapToObject(world.runtime.preBashoAssessment.rikishiAssessments),
          }
        : undefined,
    },
    // Recruitment segment — persisted subset only; perceptionCache is a
    // derivable cache and never written to saves (pre-migration behavior).
    recruitment: {
      talentPool: world.recruitment.talentPool,
      candidatePool: world.recruitment.candidatePool,
      activeScoutMissions: world.recruitment.activeScoutMissions,
      staffCandidatePool: world.recruitment.staffCandidatePool,
      npcScoutingPriorities: world.recruitment.npcScoutingPriorities,
      npcBidPolicies: world.recruitment.npcBidPolicies,
      playerKnowledge: world.recruitment.playerKnowledge,
    },
    // Economy segment — all nine fields persist; sponsorPool keeps its
    // specialized Map-aware serialization.
    economy: {
      governanceLog: world.economy.governanceLog,
      factions: world.economy.factions,
      factionPostures: world.economy.factionPostures,
      jsaBoard: world.economy.jsaBoard,
      myosekiMarket: world.economy.myosekiMarket,
      sponsorPool: serializeSponsorPool(world.economy.sponsorPool),
      mediaState: world.economy.mediaState,
      rikishiCouncil: world.economy.rikishiCouncil,
      encouragementLog: world.economy.encouragementLog,
    },
    // Competition segment — bashoName/banzuke are JSON-safe; basho needs explicit Map handling.
    competition: {
      bashoName: world.competition?.bashoName,
      banzuke: world.competition?.banzuke,
      basho: world.competition?.basho ? serializeBashoState(world.competition.basho) : undefined,
      yokozunaVacancyStreak: world.competition?.yokozunaVacancyStreak,
      ozekiKadoban: world.competition?.ozekiKadoban || {},
      lastBoutResult: world.competition?.lastBoutResult,
      boutTactics: world.competition?.boutTactics,
      matchmakingOverride: world.competition?.matchmakingOverride,
      globalCup: world.competition?.globalCup,
      attendanceState: world.competition?.attendanceState,
      pendingExhibitions: world.competition?.pendingExhibitions,
    },
    decisions: {
      pendingCrisis: world.decisions?.pendingCrisis,
      pendingDecisions: world.decisions?.pendingDecisions,
      resolvedDecisionIds: world.decisions?.resolvedDecisionIds,
      pendingRikishiRequests: world.decisions?.pendingRikishiRequests,
      pendingDegeikoInvites: world.decisions?.pendingDegeikoInvites,
    },
    // Training segment — all four fields persist; per-heya runtime Maps use records.
    training: {
      heyaStates: mapToObject(world.training?.heyaStates || new Map()),
      sparringPairs: world.training?.sparringPairs ? mapToObject(world.training?.sparringPairs) : undefined,
      bashoNpcPosture: world.training?.bashoNpcPosture,
      customKeshoConfigs: world.training?.customKeshoConfigs,
    },
    // History segment — all ten fields persist; the completed-basho ledger
    // is namespaced as ledger to avoid the history.history collision.
    history: {
      ledger: world.history.ledger || [],
      historyIndex: world.history.historyIndex,
      hallOfFame: world.history.hallOfFame,
      awardLog: world.history.awardLog,
      almanacSnapshots: world.history.almanacSnapshots || [],
      records: world.history.records,
      globalKimariteStats: world.history.globalKimariteStats,
      allTimeKimariteStats: world.history.allTimeKimariteStats,
      objectivesState: world.history.objectivesState,
      achievements: world.history.achievements,
    },
    isInitialSeed: world.isInitialSeed,
  };
}

/** Narrative segment revival — events are required inside the shell; chain bookkeeping is optional. */
function deserializeNarrative(s: SerializedWorldState): import("@/engine/types/world").NarrativeState {
  return {
    events: s.narrative?.events || { version: "1.0.0", log: [], dedupe: {} },
    activeChains: s.narrative?.activeChains,
    chainCooldowns: s.narrative?.chainCooldowns,
    chronicle: s.narrative?.chronicle,
    rivalriesState: s.narrative?.rivalriesState,
    culture: s.narrative?.culture,
  };
}

/** Pending / in-flight decision + chain + mission state (keeps deserializeWorld under budget). */
function deserializePendingFields(_s: SerializedWorldState): Partial<WorldState> {
  return {};
}

/** Pre-basho assessment revival — rikishiAssessments may arrive as a live Map, a Record, or a legacy husk. */
function deserializePreBashoAssessment(
  s: SerializedWorldState,
): import("@/engine/types/world").RuntimeControlState["preBashoAssessment"] {
  const flat = s.runtime?.preBashoAssessment;
  if (!flat) return undefined;
  return {
    ...flat,
    rikishiAssessments:
      flat.rikishiAssessments instanceof Map
        ? flat.rikishiAssessments
        : objectToMap(
            (flat.rikishiAssessments ?? {}) as Record<
              string,
              RikishiAssessmentEntry
            >
          ),
  };
}

/**
 * Transform SerializedWorldState to live WorldState.
 * After reconstruction, rebuildTransientContext() is called so the UI
 * immediately has valid activeModifiers without requiring a tick.
 */
function deserializeWorld(serialized: SerializedWorldState): WorldState {
  // Reset impact timestamp counter for deterministic simulation when loading saved world
  resetImpactTimestampCounter();
  BardEngine.resetCache(); // V14-B09: loaded world = new world-lifetime
  const s = serialized;

  // Sanitization Pass
  const heyasObj = s.heyas || {};
  const rikishiObj = s.rikishi || {};
  for (const k of Object.keys(heyasObj)) {
    const heya = heyasObj[k];
    if (heya) sanitizeHeya(heya);
  }
  for (const k of Object.keys(rikishiObj)) {
    const rikishi = rikishiObj[k];
    if (rikishi) sanitizeRikishi(rikishi);
  }

  const liveWorld = {
    id: `world_${serialized.seed}`,
    seed: serialized.seed,
    year: serialized.year,
    week: serialized.week,
    dayIndexGlobal: serialized.dayIndexGlobal ?? 0,
    cyclePhase: serialized.cyclePhase || "interim",

    heyas: objectToMap(heyasObj),
    personIdentities: objectToMap(s.personIdentities || {}),
    closedHeyas: objectToMap(s.closedHeyas || {}),
    rikishi: backfillRikishiDerived(objectToMap(rikishiObj)),
    historicalRikishi: objectToMap(s.historicalRikishi || {}),
    activeRikishiIds: new Set(s.activeRikishiIds || []),
    oyakata: objectToMap(s.oyakata || {}),
    staff: objectToMap(s.staff || {}),

    lineage: s.lineage || [],
    narrative: deserializeNarrative(s),

    ftue: serialized.ftue,
    // Restore era drift rather than resetting it — a loaded save must continue
    // the metagame it was saved in, not revert to a fresh "classic" era.
    meta: s.meta ?? { tone: "classic" as const, drift: {} },
    playerHeyaId: serialized.playerHeyaId,
    settings: s.settings || { archiveMode: "standard" },


    calendar: s.calendar,

    tutorialState: s.tutorialState,

    gyojiPool: s.gyojiPool,
    shimpanPool: s.shimpanPool,

    bloodlineRegistry: s.bloodlineRegistry,

    heyaBrandIdentities: s.heyaBrandIdentities ? objectToMap(s.heyaBrandIdentities) : undefined,

    ...deserializePendingFields(s),
    gameOver: s.gameOver,

    recruitment: {
      talentPool: s.recruitment?.talentPool,
      candidatePool: s.recruitment?.candidatePool,
      activeScoutMissions: s.recruitment?.activeScoutMissions,
      staffCandidatePool: s.recruitment?.staffCandidatePool,
      npcScoutingPriorities: s.recruitment?.npcScoutingPriorities,
      npcBidPolicies: s.recruitment?.npcBidPolicies,
      playerKnowledge: s.recruitment?.playerKnowledge,
    },
    economy: {
      governanceLog: s.economy?.governanceLog,
      factions: s.economy?.factions,
      factionPostures: s.economy?.factionPostures,
      jsaBoard: s.economy?.jsaBoard,
      myosekiMarket: s.economy?.myosekiMarket,
      sponsorPool: deserializeSponsorPool(s.economy?.sponsorPool),
      mediaState: s.economy?.mediaState,
      rikishiCouncil: s.economy?.rikishiCouncil,
      encouragementLog: s.economy?.encouragementLog,
    },
    competition: {
      bashoName: s.competition?.bashoName,
      banzuke: s.competition?.banzuke,
      basho: s.competition?.basho ? deserializeBashoState(s.competition.basho) : undefined,
      yokozunaVacancyStreak: s.competition?.yokozunaVacancyStreak,
      ozekiKadoban: s.competition?.ozekiKadoban,
      lastBoutResult: s.competition?.lastBoutResult,
      boutTactics: s.competition?.boutTactics,
      matchmakingOverride: s.competition?.matchmakingOverride,
      globalCup: s.competition?.globalCup,
      attendanceState: s.competition?.attendanceState,
      pendingExhibitions: s.competition?.pendingExhibitions,
    },
    decisions: s.decisions ? {
      pendingCrisis: s.decisions.pendingCrisis,
      pendingDecisions: s.decisions.pendingDecisions,
      resolvedDecisionIds: s.decisions.resolvedDecisionIds,
      pendingRikishiRequests: s.decisions.pendingRikishiRequests,
      pendingDegeikoInvites: s.decisions.pendingDegeikoInvites,
    } : {},
    training: {
      heyaStates: objectToMap<HeyaTrainingState>(s.training?.heyaStates || {}),
      sparringPairs: s.training?.sparringPairs ? objectToMap<SparringState>(s.training.sparringPairs) : undefined,
      bashoNpcPosture: s.training?.bashoNpcPosture,
      customKeshoConfigs: s.training?.customKeshoConfigs,
    },
    history: {
      ledger: s.history?.ledger || [],
      historyIndex: s.history?.historyIndex,
      hallOfFame: s.history?.hallOfFame,
      awardLog: s.history?.awardLog,
      almanacSnapshots: s.history?.almanacSnapshots || [],
      records: s.history?.records || createDefaultRecords(),
      globalKimariteStats: s.history?.globalKimariteStats ?? {},
      allTimeKimariteStats: s.history?.allTimeKimariteStats,
      objectivesState: s.history?.objectivesState,
      achievements: s.history?.achievements,
    },
    runtime: {
      interimDaysRemaining: s.runtime?.interimDaysRemaining,
      postBashoDays: s.runtime?.postBashoDays,
      daysSinceLastWeeklyTick: s.runtime?.daysSinceLastWeeklyTick,
      populationTarget: s.runtime?.populationTarget,
      recruitmentWindow: s.runtime?.recruitmentWindow,
      postBashoMeta: s.runtime?.postBashoMeta,
      preBashoAssessment: deserializePreBashoAssessment(s),
    },
    isInitialSeed: s.isInitialSeed,
  };

  // Backfill avatar identities for entities saved before v2 avatars (or any
  // entity missing one) — deterministic, seeded by each entity's stable id.
  ensureAvatarIdentities(liveWorld);

  // Surface ID violations sanitize could not repair.
  reportWorldIdIntegrity(liveWorld, "SerializationService");

  // Rebuild ephemeral transientContext so the UI has valid activeModifiers
  // immediately after a save is loaded, without requiring an advance.
  try {
    const contextImpact = phase02_context(liveWorld);
    return resolveImpacts(liveWorld, [contextImpact]);
  } catch {
    // Non-fatal: UI falls back to raw multipliers if context rebuild fails
    return liveWorld;
  }
}

function serializeSponsorPool(pool?: SponsorPool): SerializedSponsorPool | undefined {
  if (!pool) return undefined;
  return {
    sponsors: mapToObject(pool.sponsors || new Map()),
    koenkais: mapToObject(pool.koenkais || new Map()),
  };
}

function deserializeSponsorPool(data?: SerializedSponsorPool): SponsorPool | undefined {
  if (!data) return undefined;
  return {
    sponsors: objectToMap(data.sponsors || {}),
    koenkais: objectToMap(data.koenkais || {}),
  };
}

function sanitizeRikishi(r: Rikishi): void {
  if (r.economics) {
    const e = r.economics;
    if (typeof e.cash !== "number") e.cash = 0;
    if (typeof e.retirementFund !== "number") e.retirementFund = 0;
    if (typeof e.popularity !== "number") e.popularity = 30;
    if (typeof e.careerKenshoWon !== "number") e.careerKenshoWon = 0;
    if (typeof e.kinboshiCount !== "number") e.kinboshiCount = 0;
    if (typeof e.totalEarnings !== "number") e.totalEarnings = 0;
    if (typeof e.currentBashoEarnings !== "number") e.currentBashoEarnings = 0;
  }
  if (typeof r.debutYear !== "number") {
    const firstSnapshotYear = r.careerHistory?.length
      ? Math.min(...r.careerHistory.map((c) => c.year))
      : undefined;
    r.debutYear = firstSnapshotYear ?? r.birthYear + 16;
  }
  if (typeof r.talentSeed !== "number") {
    let hash = 0;
    const idStr = String(r.id || "");
    for (let i = 0; i < idStr.length; i++) hash = ((hash << 5) - hash + idStr.charCodeAt(i)) | 0;
    r.talentSeed = 30 + Math.abs(hash % 61);
  }
  if (!RANK_HIERARCHY[r.rank]) {
    warn(
      `Rikishi ${r.id} has invalid rank '${r.rank}', resetting to jonokuchi`,
      "SerializationService"
    );
    r.rank = "jonokuchi";
    r.division = RANK_HIERARCHY.jonokuchi.division;
  }
  if (Array.isArray(r.tsukebitoIds)) {
    r.tsukebitoIds = [...new Set(r.tsukebitoIds)];
  }
  if (Array.isArray(r.menteeIds)) {
    r.menteeIds = [...new Set(r.menteeIds)];
  }
}

function sanitizeHeya(h: Heya): void {
  if (typeof h.funds !== "number") h.funds = 0;
  if (Array.isArray(h.rikishiIds)) {
    h.rikishiIds = [...new Set(h.rikishiIds)];
  }
  if (Array.isArray(h.staffIds)) {
    h.staffIds = [...new Set(h.staffIds)];
  }
}

/**
 * Namespace preserving the public SerializationService.* surface.
 */
export const SerializationService = {
  mapToObject,
  objectToMap,
  serializeBashoState,
  deserializeBashoState,
  serializeWorld,
  deserializeWorld,
  serializeSponsorPool,
  deserializeSponsorPool,
  sanitizeRikishi,
  sanitizeHeya,
};
