/**
 * JSON-Safe Serialized & Save Format Types
 */

import type { Id, IdMap } from "@/engine/types/common";
import type {
  BashoName,
  BashoState,
  BoutResult,
  MatchSchedule,
  StandingsTable,
} from "@/engine/types/basho";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Heya } from "@/engine/types/heya";
import type { TalentPoolWorldState } from "@/engine/types/talent";
import type { CyclePhase, WorldState } from "@/engine/types/world";
import type { Sponsor, Koenkai } from "@/engine/types/sponsors";
import type { ClosedHeyaRecord, PreBashoAssessment } from "@/engine/types/world";
import type { Staff } from "@/engine/types/staff";
import type { RetiredRikishiSummary } from "@/engine/types/history";
import type { LineageEdge } from "@/engine/legacy/lineage";
import type { RivalriesState } from "@/constants/engine/rivalry";
import type { OzekiKadobanMap } from "@/engine/banzuke/ozekiLogic";
import type { HeyaTrainingState } from "@/engine/types/training";

/** Element type of PreBashoAssessment.rikishiAssessments. */
export type RikishiAssessmentEntry =
  PreBashoAssessment["rikishiAssessments"] extends Map<string, infer V> ? V : never;

/**
 * Serialized PreBashoAssessment — rikishiAssessments is stored as a record
 * (explicit mapToObject) or a Map (collection-codec reviver restores it).
 */
export type SerializedPreBashoAssessment = Omit<PreBashoAssessment, "rikishiAssessments"> & {
  rikishiAssessments: Map<string, RikishiAssessmentEntry> | Record<string, RikishiAssessmentEntry>;
};

/** Serialized form of sponsor pool for JSON storage. */
export interface SerializedSponsorPool {
  sponsors: Record<string, Sponsor>;
  koenkais: Record<string, Koenkai>;
}

/** Defines the structure for serialized basho state. */
export interface SerializedBashoState {
  /** Basho id — feeds bout-physics/tactic/officiating RNG seeds via
   *  `?? "basho"` fallbacks; dropping it switches every stream on reload. */
  id?: string;
  year: number;
  bashoNumber: 1 | 2 | 3 | 4 | 5 | 6;
  bashoName: BashoName;
  day: number;
  currentDay?: number;
  isActive?: boolean;
  matches: MatchSchedule[];
  standings: StandingsTable;
  /** Per-basho kinboshi tally (rikishiId → stars earned); survives save/load. */
  kinboshiThisBasho?: Record<Id, number>;
  /** Per-day match schedules — a mid-basho save must restore them or the
   *  remaining days can't run. */
  schedule?: MatchSchedule[][];
  /** Per-day bout results accumulated so far. */
  results?: BoutResult[][];
  /** Per-rikishi mid-basho metrics (see basho.ts boutMetrics). */
  boutMetrics?: BashoState["boutMetrics"];
  /** Exhibition/jungyo basho flag — exhibition results must not count toward
   *  records after reload. */
  isExhibition?: boolean;
  exhibitionName?: string;
  /** Venue clay condition (W J) — must round-trip so mid-basho saves keep
   *  the same bout modifiers. */
  dohyoCondition?: BashoState["dohyoCondition"];
  /** §3 maezumo preliminary roster — mid-basho saves keep enrolled shin-deshi. */
  maezumo?: BashoState["maezumo"];
  /** §3 rolling torikumi — highest day whose schedule has been posted. */
  postedThroughDay?: number;
  /** Mid-basho kyujo return day per rikishi (rikishiId → basho day). Read by
   *  the post-basho press / sai-shutsujo narrative — dropping it on save
   *  silently erases the comeback storyline (V22-46). */
  reenteredOnDay?: Record<Id, number>;
  /** Immutable per-day crowd facts — must round-trip verbatim or a mid-basho
   *  save recomputes finalized attendance on reload. */
  attendance?: import("@/engine/types/attendance").BashoAttendanceState;
}

/** Defines the structure for serialized world state. */
/**
 * Serialized form of the runtime-control segment — only the PERSISTED subset.
 * The ephemeral run-mode flags (autonomousSim, autonomousPolicy,
 * suppressPhaseTransition) are deliberately absent here: they are run-scoped,
 * never part of a player save (the decision previously recorded in
 * NON_PERSISTED_WORLD_FIELDS under the flat underscore keys).
 */
export interface SerializedRuntimeControl {
  interimDaysRemaining?: number;
  postBashoDays?: number;
  daysSinceLastWeeklyTick?: number;
  populationTarget?: number;
  recruitmentWindow?: import("@/engine/types/world").RuntimeControlState["recruitmentWindow"];
  postBashoMeta?: import("@/engine/types/world").RuntimeControlState["postBashoMeta"];
  preBashoAssessment?: SerializedPreBashoAssessment;
}

/**
 * Serialized form of the recruitment segment — only the PERSISTED subset.
 * `perceptionCache` is deliberately absent: a derivable cache rebuilt on
 * load (the pre-migration serializer already excluded it — behavior
 * preserved exactly).
 */
/**
 * Serialized economy segment — all nine fields persist (no ephemeral
 * exceptions, unlike runtime/recruitment). Indexed accesses reference
 * EconomyState since the flat keys no longer exist on WorldState.
 */
export interface SerializedEconomyState {
  governanceLog?: import("@/engine/types/world").EconomyState["governanceLog"];
  factions?: import("@/engine/types/world").EconomyState["factions"];
  factionPostures?: import("@/engine/types/world").EconomyState["factionPostures"];
  jsaBoard?: import("@/engine/types/world").EconomyState["jsaBoard"];
  myosekiMarket?: import("@/engine/types/world").EconomyState["myosekiMarket"];
  sponsorPool?: SerializedSponsorPool;
  mediaState?: import("@/engine/types/world").EconomyState["mediaState"];
  rikishiCouncil?: import("@/engine/types/world").EconomyState["rikishiCouncil"];
  encouragementLog?: import("@/engine/types/world").EconomyState["encouragementLog"];
}

export interface SerializedRecruitmentState {
  talentPool?: TalentPoolWorldState;
  candidatePool?: TalentPoolWorldState;
  activeScoutMissions?: import("@/engine/types/world").RecruitmentState["activeScoutMissions"];
  staffCandidatePool?: import("@/engine/types/world").RecruitmentState["staffCandidatePool"];
  npcScoutingPriorities?: import("@/engine/types/world").RecruitmentState["npcScoutingPriorities"];
  npcBidPolicies?: import("@/engine/types/world").RecruitmentState["npcBidPolicies"];
  playerKnowledge?: import("@/engine/types/world").RecruitmentState["playerKnowledge"];
}

/**
 * Serialized history segment — all ten fields persist. The ledger key is
 * deliberately `ledger`, mirroring HistoryState and avoiding history.history.
 */
export interface SerializedHistoryState {
  ledger?: import("@/engine/types/world").HistoryState["ledger"];
  historyIndex?: import("@/engine/types/world").HistoryState["historyIndex"];
  hallOfFame?: import("@/engine/types/world").HistoryState["hallOfFame"];
  awardLog?: import("@/engine/types/world").HistoryState["awardLog"];
  almanacSnapshots?: import("@/engine/types/world").HistoryState["almanacSnapshots"];
  records?: import("@/engine/types/world").HistoryState["records"];
  globalKimariteStats?: import("@/engine/types/world").HistoryState["globalKimariteStats"];
  allTimeKimariteStats?: import("@/engine/types/world").HistoryState["allTimeKimariteStats"];
  objectivesState?: import("@/engine/types/world").HistoryState["objectivesState"];
  achievements?: import("@/engine/types/world").HistoryState["achievements"];
}

/** Serialized training segment — all four fields persist; runtime Maps use records. */
export interface SerializedTrainingState {
  heyaStates?: Record<Id, HeyaTrainingState>;
  sparringPairs?: IdMap<import("@/engine/types/training").SparringState>;
  bashoNpcPosture?: WorldState["training"]["bashoNpcPosture"];
  customKeshoConfigs?: WorldState["training"]["customKeshoConfigs"];
}

/** Serialized competition segment — fields migrate incrementally; both current entries are JSON-safe. */
export interface SerializedNarrativeState {
  events?: import("@/engine/types/events").EventsState;
  activeChains?: Record<string, import("@/engine/events/chains/types").ActiveChain>;
  chainCooldowns?: Record<string, number>;
  chronicle?: import("@/engine/types/world").NarrativeState["chronicle"];
  rivalriesState?: import("@/engine/types/world").NarrativeState["rivalriesState"];
  culture?: import("@/engine/types/world").NarrativeState["culture"];
}

export interface SerializedDecisionsState {
  pendingCrisis?: import("@/engine/types/world").DecisionsState["pendingCrisis"];
  pendingDecisions?: import("@/engine/types/world").DecisionsState["pendingDecisions"];
  resolvedDecisionIds?: string[];
  pendingRikishiRequests?: import("@/engine/types/world").DecisionsState["pendingRikishiRequests"];
  pendingDegeikoInvites?: import("@/engine/types/world").DecisionsState["pendingDegeikoInvites"];
}

export interface SerializedCompetitionState {
  bashoName?: BashoName;
  banzuke?: import("@/engine/types/banzuke").BanzukeSnapshot;
  basho?: SerializedBashoState;
  yokozunaVacancyStreak?: number;
  ozekiKadoban?: OzekiKadobanMap;
  lastBoutResult?: BoutResult;
  boutTactics?: Record<string, string>;
  matchmakingOverride?: WorldState["competition"]["matchmakingOverride"];
  globalCup?: import("@/engine/types/globalCup").GlobalCupState;
  attendanceState?: import("@/engine/types/attendance").LeagueAttendanceState;
  pendingExhibitions?: WorldState["competition"]["pendingExhibitions"];
}

export interface SerializedWorldState {
  /** Canonical person identity registry, serialized as sorted records. */
  personIdentities?: Record<string, import("@/engine/types/person").PersonIdentity>;
  /** Cultural/uranai heya state. */
  culture?: import("@/engine/types/uranai").CulturalWorldState;
  seed: string;
  year: number;
  week: number;
  cyclePhase: CyclePhase;
  competition?: SerializedCompetitionState;
  decisions?: SerializedDecisionsState;
  narrative?: SerializedNarrativeState;

  heyas: IdMap<Heya>;
  closedHeyas: IdMap<ClosedHeyaRecord>;
  rikishi: IdMap<Rikishi>;
  historicalRikishi: IdMap<Rikishi | RetiredRikishiSummary>;
  /** Array of active (non-retired) rikishi IDs for efficient iteration. */
  activeRikishiIds: string[];
  oyakata: IdMap<Oyakata>;
  staff: IdMap<Staff>;


  lineage: LineageEdge[];

  rivalriesState?: RivalriesState;

  playerHeyaId?: Id;



  dayIndexGlobal: number;

  /** First-Time User Experience tracking */
  ftue?: {
    isActive: boolean;
    bashoCompleted: number;
    suppressedEvents: string[];
  };

  settings: {
    archiveMode: "aggressive" | "standard" | "preserve_player" | "keep_all";
    careerMode?: "career" | "sandbox" | "ironman";
  };

  /** Ironman career end state (T1.2) — present once the run is over. */
  gameOver?: WorldState["gameOver"];

  /** Global Cup tournament state (Phase 5+) */
  /** Chronicle records (Phase 5+) */
  chronicle?: WorldState["chronicle"];

  // ── Calendar & phase counters ───────────────────────────────────────────
  // Without these the tick pipeline restarts mid-cycle on load: phase00_preflight
  // falls back to its own defaults and the weekly gate fires immediately.
  calendar?: WorldState["calendar"];

  /** Runtime-control segment — persisted progress subset only. */
  runtime?: SerializedRuntimeControl;
  recruitment?: SerializedRecruitmentState;
  economy?: SerializedEconomyState;
  history?: SerializedHistoryState;
  training?: SerializedTrainingState;

  // ── Era drift & meta ────────────────────────────────────────────────────
  meta?: WorldState["meta"];

  // ── Player-owned state ──────────────────────────────────────────────────
  tutorialState?: WorldState["tutorialState"];

  // ── Institutional / governance ──────────────────────────────────────────
  gyojiPool?: WorldState["gyojiPool"];
  shimpanPool?: WorldState["shimpanPool"];
  /** Sitting JSA board — the clan-quota election result persists. */

  // ── Long-horizon career state ───────────────────────────────────────────
  bloodlineRegistry?: WorldState["bloodlineRegistry"];
  /** League-wide commercial climate — public interest, streaks, trailing
   *  gate revenue. Written once per basho conclusion. */

  // ── Relationships & assignments ─────────────────────────────────────────
  /** Runtime Map — stored as a record, rehydrated by objectToMap. */
  /** Runtime Map — stored as a record, rehydrated by objectToMap. */
  heyaBrandIdentities?: IdMap<import("@/engine/types/keshoMawashi").HeyaBrandIdentity>;

  // ── Pending / in-flight state ───────────────────────────────────────────
  activeChains?: WorldState["activeChains"];
  chainCooldowns?: WorldState["chainCooldowns"];

  // ── NPC & scheduling internals ──────────────────────────────────────────
  isInitialSeed?: boolean;
}

/**
 * WorldState fields deliberately NOT persisted, with the reason.
 * `saveLoadIntegrity.test.ts` asserts that every WorldState key is either
 * present in SerializedWorldState or listed here — so adding a new field to
 * WorldState fails the suite until an explicit persist-or-exclude decision
 * is made.
 */
// NOTE: nested segments exclude their ephemeral subfields STRUCTURALLY —
// perceptionCache is absent from SerializedRecruitmentState, the runtime
// run-mode flags from SerializedRuntimeControl. Only top-level exclusions
// belong in this registry.
export const NON_PERSISTED_WORLD_FIELDS: Record<string, string> = {
  id: "Regenerated deterministically as `world_${seed}` on load.",
  rng: "Stateless — rngForWorld derives from world.seed on every call.",
  transientContext: "Ephemeral tick context; rebuilt by phase02_context on load.",
  selectedRikishiId: "UI selection, not simulation state.",
};

/**
 * Type representing save version.
 * When adding a new version: add the literal here, add it to KNOWN_SAVE_VERSIONS,
 * and bump CURRENT_SAVE_VERSION. Prior versions are rejected by
 * MigrationService — there is no migration path (v19: zero back-compat).
 */
export type SaveVersion =
  | "1.0.0"
  | "1.1.0"
  | "1.2.0"
  | "1.3.0"
  | "1.4.0"
  | "1.5.0"
  | "1.6.0"
  | "1.7.0"
  | "1.8.0"
  | "1.9.0"
  | "1.10.0"
  | "1.11.0"
  | "1.12.0"
  | "1.13.0"
  | "1.14.0"
  | "1.15.0"
  | "1.16.0"
  | "1.17.0"
  | "1.18.0"
  | "1.19.0";

/** All recognized save versions (oldest first). Used by SaveSlotService and MigrationService. */
export const KNOWN_SAVE_VERSIONS: readonly SaveVersion[] = [
  "1.0.0",
  "1.1.0",
  "1.2.0",
  "1.3.0",
  "1.4.0",
  "1.5.0",
  "1.6.0",
  "1.7.0",
  "1.8.0",
  "1.9.0",
  "1.10.0",
  "1.11.0",
  "1.12.0",
  "1.13.0",
  "1.14.0",
  "1.15.0",
  "1.16.0",
  "1.17.0",
  "1.18.0",
  "1.19.0",
] as const;

/** The version new saves are written with. */
export const CURRENT_SAVE_VERSION: SaveVersion = "1.19.0";

/** Defines the structure for save game. */
export interface SaveGame {
  version: SaveVersion;
  createdAtISO: string;
  lastSavedAtISO: string;

  ruleset: {
    banzukeAlgorithm: "slot_fill_v1";
    kimariteRegistryVersion: string;
  };

  world: SerializedWorldState;

  saveSlotName?: string;
  playTimeMinutes?: number;
}
