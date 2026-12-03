/**
 * Canonical WorldState segmentation map — the machine-verified migration
 * guide for the Wave 6 segmentation campaign. See
 * tests/unit/audit/worldStateSegmentation.test.ts for the completeness
 * invariants this data is checked against.
 */

export const WORLDSTATE_SEGMENTS = {
  core: [
    "id", "seed", "year", "week", "dayIndexGlobal", "cyclePhase", "rng",
    "settings", "meta", "isInitialSeed", "gameOver", "ftue", "tutorialState",
    "playerHeyaId", "calendar",
  ],
  entities: [
    "heyas", "rikishi", "historicalRikishi", "activeRikishiIds", "oyakata",
    "staff", "personIdentities", "gyojiPool", "shimpanPool", "lineage",
    "closedHeyas", "heyaBrandIdentities", "bloodlineRegistry",
  ],
  competition: [
    "currentBashoName", "currentBasho", "currentBanzuke",
    "yokozunaVacancyStreak", "ozekiKadoban", "lastBoutResult", "boutTactics",
    "matchmakingOverride", "globalCup", "attendanceState", "pendingExhibitions",
  ],
  economy: [
    "governanceLog", "factions", "factionPostures", "jsaBoard",
    "myosekiMarket", "sponsorPool", "mediaState", "rikishiCouncil",
    "encouragementLog",
  ],
  recruitment: [
    "talentPool", "candidatePool", "activeScoutMissions",
    "npcScoutingPriorities", "npcBidPolicies", "staffCandidatePool",
    "perceptionCache", "playerKnowledge",
  ],
  narrative: [
    "events", "activeChains", "chainCooldowns", "pendingDecisions",
    "resolvedDecisionIds", "pendingRikishiRequests", "pendingDegeikoInvites",
    "chronicle", "pendingCrisis", "rivalriesState", "culture",
  ],
  history: [
    "history", "historyIndex", "hallOfFame", "awardLog", "almanacSnapshots",
    "records", "globalKimariteStats", "allTimeKimariteStats",
    "objectivesState", "achievements",
  ],
  runtime: [
    // Persisted runtime-progress fields (mid-interim saves must resume —
    // persistent truth despite the legacy underscore prefix).
    "interimDaysRemaining", "postBashoDays", "daysSinceLastWeeklyTick",
    "postBashoMeta", "populationTarget", "preBashoAssessment",
    "recruitmentWindow",
    // Truly non-persisted ephemeral run-mode/transient flags.
    "autonomousSim", "autonomousPolicy", "suppressPhaseTransition",
    "transientContext",
  ],
  session: [
    // UI/session state that is not simulation truth — target segment for a
    // future migration slice.
    "selectedRikishiId",
  ],
  training: [
    // Heya training-cycle state — cohesive enough to be its own segment
    // rather than absorbed into entities or economy.
    "trainingState", "sparringPairs", "bashoNpcPosture", "customKeshoConfigs",
  ],
} as const;

export const RUNTIME_SEGMENT_LEGACY_NAMES: Record<string, string> = {
  _interimDaysRemaining: "interimDaysRemaining",
  _postBashoDays: "postBashoDays",
  _daysSinceLastWeeklyTick: "daysSinceLastWeeklyTick",
  _postBashoMeta: "postBashoMeta",
  _populationTarget: "populationTarget",
  _preBashoAssessment: "preBashoAssessment",
  _recruitmentWindow: "recruitmentWindow",
  _autonomousSim: "autonomousSim",
  _autonomousPolicy: "autonomousPolicy",
  _suppressPhaseTransition: "suppressPhaseTransition",
};
