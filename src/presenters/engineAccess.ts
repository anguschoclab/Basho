export type { AIRecommendation } from "@/engine/npc/types";
export type {
  NotableBoutEntry,
  NarrativeHighlight,
  PromotionHistoryEntry,
} from "@/engine/almanac/types";
export { getCombatArchetypeDescription } from "@/engine/bout/archetype";
export { compareBanzuke } from "@/engine/banzuke/banzukeOps";
export { formatRankPosition } from "@/engine/banzuke/banzukeHelpers";
export { RANK_HIERARCHY } from "@/engine/types/banzuke";
export { BardEngine } from "@/engine/bard/BardEngine";
export {
  getReplayPhaseDurations,
  buildBoutScript,
  type BoutScript,
  type BoutAnimationFamily,
  type ReplayPhase,
} from "@/engine/bout/ReplayMetadata";
export type { PbpLine, PbpPhase } from "@/engine/bout/boutNarrative";
export type { PbpTag } from "@/engine/bout/narrative/pbpTypes";
export { deriveSignatureKimarite } from "@/engine/rikishi/signatureKimarite";
export { PHYSIO_SESSION_COST } from "@/engine/health/physioPurchase";
export { INJURY_TYPE_LABELS, BODY_AREA_LABELS } from "@/engine/health/BodyDefinitions";
export type { EngineCommand } from "@/engine/worker/types";
export {
  deriveStableHarmony,
  type HarmonyBand,
  type StableHarmony,
} from "@/engine/welfare/harmony";
export { repairCostFor } from "@/engine/economy/facilityWear";
export {
  SCOUT_TIERS,
  type ScoutMissionTier,
  computeSignChance,
  deriveScoutStats,
} from "@/engine/recruitment/scoutMissions";
export { getHeyaRosterTarget } from "@/engine/generation/RecruitmentController";
export { calculateGains } from "@/engine/training/TrainingMath";
export { DRILL_STAT_HINTS } from "@/constants/engine/training";
export type { BoutContext } from "@/engine/bout/boutPhysics";
export { resolveBout, simulateBout } from "@/engine/bout/boutResolver";
export { TACTIC_PROFILES, type TacticProfile } from "@/engine/bout/tacticProfiles";
export { EntityCollection } from "@/engine/core/EntityCollection";
export { retireRikishiImpact } from "@/engine/core/ImpactBuilder";
export { resolveImpacts } from "@/engine/core/ImpactResolver";
export {
  toFatigueBand,
  toScandalBand,
  toPotentialBand,
  toRivalryHeatBand,
  toStatBand,
  type PotentialBand,
} from "@/engine/narrative/descriptorBands";
export type { FacilityAxis } from "@/engine/economy/facilities";
export { GlossaryService, type GlossaryTerm } from "@/engine/narrative/glossary/GlossaryService";
export { objectiveProgress } from "@/engine/types/objectives";
export type { HoFCategory, HoFInductee } from "@/engine/history/hallOfFame";
export { makeBashoKey } from "@/engine/history/historyIndex";
export { getMentor, menteesOf, getLineageTree } from "@/engine/legacy/lineage";
export type { HolidayTarget, SafetyGate, DelegationPolicy } from "@/engine/calendar/holiday";
export type { PerceptionSnapshot } from "@/engine/npc/perception";
export {
  getPlayerHeya,
  getHeya,
  getHeyaRoster,
  updateHeyaInWorld,
  getSekitoriInHeya,
  getActiveRikishi,
  getRikishiByDivision,
} from "@/engine/core/queries";
export { createDefaultRivalriesState } from "@/engine/narrative/rivalry/rivalriesState";
export type { RivalriesState, RivalryPairState, RivalryTrigger } from "@/constants/engine/rivalry";
export type { RivalryHeatBand } from "@/engine/narrative/NarrativeBands";
export { SeededRNG, rngFromSeed, type SeededRNG as SeededRNGType } from "@/engine/core/rng";
export { makeDeterministicSeed } from "@/engine/utils/seed";
export { toIdMap, toKeyedMap } from "@/engine/utils/collections";
export {
  deleteSave,
  exportSave,
  importSave,
  type SaveSlotInfo,
} from "@/engine/persistence/saveload";
export { getActiveRikishi as selectActiveRikishi } from "@/engine/core/selectors";
export { generateToshiyoriName } from "@/engine/shikona/toshiyoriNames";
export { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
export type { HeyaFinanceResult } from "@/engine/economy/FinanceCalculator";
export { baseTenure } from "@/engine/legacy/tenure";
export { InfrastructureService } from "@/engine/economy/InfrastructureService";
export { listNPCWatchedCandidates, getTopSuitor } from "@/engine/generation/CandidatePoolService";
export {
  listVisibleCandidates,
  getCandidateScoutingLevel,
  getForeignCountInHeya,
} from "@/engine/generation/TalentPoolScouting";
export { FOREIGN_RIKISHI_LIMIT_PER_HEYA } from "@/engine/generation/TalentPoolService";
export * as talentpool from "@/engine/generation/TalentPoolService";
export { DynastyService } from "@/engine/legacy/DynastyService";
export {
  generateDynastyReport,
  getLegacyTierTrainingBonus,
  deriveLegacyTier,
} from "@/engine/legacy/legacyTiers";
export { findEligibleSuccessors } from "@/engine/legacy/successionEligibility";
export { MentorshipService } from "@/engine/training/MentorshipService";
export { SparringService } from "@/engine/training/SparringService";
export { computeDisplayTrainingMultiplier } from "@/engine/training/TrainingMath";
export { evaluatePlayerFounding } from "@/engine/lifecycle/playerFounding";
export { NarrativeService } from "@/engine/narrative/NarrativeService";
export { error, warn } from "@/engine/utils/Logger";
export { getHeyaForeignUsage, NATURALIZATION_YEARS } from "@/engine/utils/citizenshipUtils";
export { formatSaveDate } from "@/engine/utils/formatters";
export { clamp } from "@/engine/utils/math";
export { sortStandings } from "@/engine/utils/sort";
// Fog-of-war projections — the ONLY talent-ability channel components may
// consume. perceivedTalentSeed is the candidate-side estimate; perceivedCA/
// perceivedPA/star bands are the rikishi-side 0–200 lens (development/caPa).
export {
  perceivedTalentSeed,
  perceivedCandidateStat,
  perceivedCandidatePotentialStats,
  scoutNoiseSpreadForHeya,
} from "@/engine/recruitment/perceivedTalent";
export {
  perceivedCA,
  perceivedPA,
  paStarBand,
  caStars,
  PA_NOISE_MULT,
} from "@/engine/recruitment/perceivedAbility";
export {
  currentAbility,
  potentialAbility,
  abilityToStars,
  paPotentialBand,
  TRAINABLE_STAT_KEYS,
  CA_STAT_WEIGHTS,
} from "@/engine/development/caPa";

export { CULTURAL_ACTION_COSTS } from "@/engine/uranai/culturalActions";
export { findNextRokuyoDate } from "@/engine/uranai/calculations";
export { getWorldCivilDate } from "@/engine/calendar/worldCivilDate";
export { formatCivilDate } from "@/engine/calendar/civilDate";
