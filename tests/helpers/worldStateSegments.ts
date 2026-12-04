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
    // MIGRATED: all eleven competition subfields now live inside
    // world.competition physically — the map classifies top-level fields,
    // so the segment entry is the substructure itself.
    "competition",
  ],
  economy: [
    // MIGRATED: the nine economy/institutional subfields now live inside
    // world.economy physically — the map classifies top-level fields,
    // so the segment entry is the substructure itself.
    "economy",
  ],
  recruitment: [
    // MIGRATED: the eight recruitment subfields now live inside
    // world.recruitment physically — the map classifies top-level fields,
    // so the segment entry is the substructure itself.
    "recruitment",
  ],
  decisions: [
    // MIGRATED: the five decision/request-lifecycle subfields now live inside
    // world.decisions physically — the map classifies top-level fields,
    // so the segment entry is the substructure itself.
    "decisions",
  ],
  narrative: [
    // PARTIAL: events migrated into world.narrative physically — the shell is
    // a required field and the map classifies it. The remaining five fields
    // stay classified flat until their own slices land.
    "narrative",
    "activeChains", "chainCooldowns",
    "chronicle", "rivalriesState", "culture",
  ],
  history: [
    // MIGRATED: the ten history/records subfields now live inside
    // world.history physically — the map classifies top-level fields,
    // so the segment entry is the substructure itself.
    "history",
  ],
  runtime: [
    // MIGRATED (030c6b2aa): the ten runtime-control subfields now live inside
    // world.runtime physically — the map classifies top-level fields, so the
    // segment entry is the substructure itself. transientContext belongs to
    // this segment conceptually but is already self-namespaced at root.
    "runtime",
    "transientContext",
  ],
  session: [
    // UI/session state that is not simulation truth — target segment for a
    // future migration slice.
    "selectedRikishiId",
  ],
  training: [
    // MIGRATED: the four training-cycle subfields now live inside
    // world.training physically — the map classifies top-level fields,
    // so the segment entry is the substructure itself.
    "training",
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
