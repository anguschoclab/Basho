/**
 * src/engine/types/world.ts
 * =========================
 * World State Types
 *
 * Responsibilities:
 * - Define WorldState interface (core simulation state)
 * - Define cycle phases and transient context
 * - Define world-level metadata and settings
 * - Define calendar and time tracking types
 *
 * @example
 * ```ts
 * import { WorldState, CyclePhase } from "@/engine/types/world";
 * const world: WorldState = { ... };
 * ```
 */

import type { Id, IdMapRuntime } from "@/engine/types/common";
import type { EventsState } from "@/engine/types/events";
import type { BanzukeSnapshot, Division } from "@/engine/types/banzuke";
import type { BashoName, BashoResult, AwardLogEntry, BoutResult } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";
import type { BashoState } from "@/engine/types/basho";
import type { Staff } from "@/engine/types/staff";
import type { HeyaTrainingState, SparringState } from "@/engine/types/training";
import type { GovernanceRuling, IchimonName, Faction } from "@/engine/types/economy";
import type { MyosekiMarket } from "@/engine/types/myoseki";
import type { Rank } from "@/engine/types/banzuke";
import type { ExhibitionRegion } from "@/engine/worldCircuit/WorldCircuitService";
import type { AlmanacSnapshot } from "@/engine/almanac/types";
import type { GlobalCupState, GlobalCupHistoryEntry } from "@/engine/types/globalCup";
import type { BloodlineRegistry } from "@/engine/types/dynasty";
import type { LineageEdge } from "@/engine/legacy/lineage";
import type { HallOfFameState } from "@/engine/history/hallOfFame";
import type { HistoryIndex } from "@/engine/history/historyIndex";
import type { RetiredRikishiSummary } from "@/engine/types/history";
import type { SeededRNG } from "@/engine/core/rng";
import type { ScoutedRikishi } from "@/engine/recruitment/ScoutingService";
import type { OzekiKadobanMap } from "@/engine/banzuke/ozekiLogic";
import type { SponsorPool } from "@/engine/types/sponsors";
import type { MediaState } from "@/engine/types/media";
import type { PerceptionSnapshot } from "@/engine/npc/perception";
import type { RivalriesState } from "@/constants/engine/rivalry";
import type { TutorialState } from "@/engine/types/tutorial";
import type { TalentPoolWorldState } from "@/engine/types/talent";
import type { ActiveCrisis } from "@/engine/types/crises";
import type { WorldRecords } from "@/engine/types/records";
import type { Gyoji, Shimpan } from "@/engine/types/gyoji";
import type { PersonIdentity } from "@/engine/types/person";
import type { CulturalWorldState } from "@/engine/types/uranai";

/** Type representing cycle phase. */
export type CyclePhase = "pre_basho" | "active_basho" | "post_basho" | "interim" | "banzuke_reveal";

// ── Pipeline: Transient Context ───────────────────────────────────────────────
// Computed once per week by phase02_context.ts. Never persisted to save files.

/** Per-stat style drift multipliers from training philosophy + ichimon stat bonuses. */
export interface StyleDriftMults {
  power: number;
  speed: number;
  technique: number;
  balance: number;
  stamina: number;
  mental: number;
}

/** Pre-calculated modifier bundle derived by phase02_context each tick. */
export interface ActiveModifiers {
  /** Training facility growth multiplier (0.85 + training/100 * 0.35). */
  facilityGrowthMult: number;
  /** Nutrition facility multiplier (0.92 + nutrition/100 * 0.16). */
  nutritionMult: number;
  /** Degeiko multiplier from ichimon + faction influence + rivalry penalties. */
  degeikoMult: number;
  /** Per-stat style drift from training philosophy + ichimon stat bonuses. */
  styleDriftMults: StyleDriftMults;
  /** Multiplier applied to injury healing speed. Derived from recovery facility * nutrition. */
  recoveryMultiplier: number;
  /** True when the heya's bank balance < 0. Halves training gains. */
  financialPenalty: boolean;
  /** True when a player heya rikishi won yusho in most recent basho. Adds +0.15 to training gains. */
  moraleBoost: boolean;
  /** Stable-harmony training multiplier (P2). Defaults to 1 when absent. */
  harmonyMult?: number;
}

/** Mutation ledger produced during a single pipeline run. */
export interface TickDeltas {
  revenue: number;
  expenses: number;
  /** RikishiID → list of stat changes applied this tick. */
  statChanges: Record<string, { stat: string; amount: number }[]>;
  /** IDs of rikishi who sustained a new injury this tick. */
  injuriesSustained: string[];
}

/** Ephemeral context injected into WorldState for the duration of a tick. */
export interface TransientContext {
  activeModifiers?: ActiveModifiers;
  deltas?: TickDeltas;
  boundaries?: {
    monthBoundary: boolean;
    yearBoundary: boolean;
  };
  /** Deferred month boundary — set when a month boundary lands on a non-weekly day,
   *  consumed on the next weekly tick. */
  pendingMonthBoundary?: boolean;
  /** Deferred year boundary — set when a year boundary lands on a non-weekly day,
   *  consumed on the next weekly tick. */
  pendingYearBoundary?: boolean;
  lastReport?: Record<string, unknown>;
  dailyInjuryRiskOverrides?: Record<string, number>;
}

/** Defines the structure for recruitment window. */
export interface RecruitmentWindow {
  openedAtWeek: number;
  closesAtWeek: number;
  vacancies: number;
  isOpen: boolean;
  phase: "post_basho" | "mid_interim";
}

/**
 * One completed yearly meta assessment. `familyShares` is an internal signal —
 * managers only ever see the banded MetaPerception derived from this window.
 */
export interface MetaHistoryEntry {
  year: number;
  tone: "classic" | "explosive" | "technical" | "defensive";
  familyShares: Record<"push" | "belt" | "speed" | "trick", number>;
}

/** Defines the structure for post basho meta. */
export interface PostBashoMeta {
  bashoNumber: number;
  metaBias: "oshi" | "yotsu" | "hybrid" | "neutral";
  yushoStyle: string;
  recognitionEligibleWeek: number;
}

/** Defines the structure for pre-basho assessment. */
export interface PreBashoAssessment {
  assessedAtWeek: number;
  rikishiAssessments: Map<
    string,
    {
      rikishiId: string;
      healthScore: number;
      injuryRisk: "low" | "medium" | "high";
      recommendedFocus: "protect" | "rebuild" | "normal";
      withdrawalRecommended: boolean;
    }
  >;
  overallHealthScore: number;
  withdrawalsThisAssessment: number;
}

/** Defines the structure for a closed or merged heya. */
export interface ClosedHeyaRecord extends Heya {
  closedAtYear: number;
  closedAtBasho?: BashoName;
  mergedInto?: Id;
  /** Merger reason passed to executeMerger (succession_no_heir, insolvency, mandated, …). */
  closureReason?: string;
}

export interface BookmarkEntry {
  entityType: string;
  entityId: string;
  note?: string;
  createdAt: number;
}

/**
 * Runtime-control substructure of WorldState — the first incrementally
 * migrated segmentation slice (Wave 6). Groups tick-loop control state that
 * was previously flat underscore-prefixed keys; the prefixes are dropped
 * because nesting makes poor-man's namespacing redundant.
 *
 * Mixed persistence by design: the progress fields are PERSISTED truth
 * (a mid-interim save must resume the count), while the run-mode flags are
 * deliberately non-persisted (see NON_PERSISTED_WORLD_FIELDS).
 */
export interface RuntimeControlState {
  interimDaysRemaining?: number;
  postBashoDays?: number;
  daysSinceLastWeeklyTick?: number;

  /**
   * Transient flag marking an autonomous run (AutoSim, holiday fast-forward).
   * When set, player-facing loop decisions are not generated and the within-tick
   * crisis halt is disabled, so the simulation never freezes waiting for an
   * interactive choice that nobody will make. Never persisted.
   */
  autonomousSim?: boolean;

  /** Delegation policy used to auto-resolve loop decisions during autonomous runs. Never persisted. */
  autonomousPolicy?: "conservative" | "balanced" | "aggressive";

  /**
   * Transient flag set by advanceOneDay's `suppressPhaseTransition` option —
   * while present, `checkPhaseTransition` cannot fire. Stripped from the
   * world before the tick returns; never persisted.
   */
  suppressPhaseTransition?: boolean;

  recruitmentWindow?: RecruitmentWindow;

  postBashoMeta?: PostBashoMeta;

  /**
   * Worldgen seed for the active-rikishi demographic floor
   * (Σ of NPC per-heya rosterTargets at generation time, ~585).
   * RecruitmentController computes the live target from current heyas each
   * tick; this field is only the fallback for degenerate worlds with no
   * heyas (and a persisted record of the worldgen seed).
   */
  populationTarget?: number;

  preBashoAssessment?: PreBashoAssessment;
}

/**
 * Standing recruitment bid policy written by weekly NPC AI (WS4).
 */
export interface NpcBidPolicy {
  shouldBid: boolean;
  maxBid: number;
  bidStrategy: "aggressive" | "moderate" | "conservative";
  /**
   * Meta-adaptation lever (WS2): candidates whose dominant family matches
   * get their bid multiplied by (1 + weight).
   */
  familyBias?: { family: "push" | "belt" | "speed" | "trick"; weight: number };
  /**
   * C11.5 rivalry distortion: when a heya-level rivalry runs heated+,
   * candidates whose style counters the RIVAL STABLE's dominant family get
   * their bid multiplied by (1 + weight) — the ×1.3 counter-style utility.
   */
  rivalryCounterBias?: { family: "push" | "belt" | "speed" | "trick"; weight: number };
  /**
   * L5 meta-lever 4 — foreign-slot usage strategy: foreign recruits whose
   * dominant family matches the committed posture's target draw a bid
   * multiplier. Written weekly from the oyakata's committed adaptation.
   */
  foreignStyleTarget?: "push" | "belt" | "speed" | "trick";
}

/**
 * Recruitment-domain substructure of WorldState — the second incrementally
 * migrated segmentation slice (Wave 6), following the runtime template.
 * Groups the talent pipeline: pools, scout missions, NPC recruiting posture,
 * staff candidates, and the player's fog-of-war knowledge.
 *
 * Mixed persistence by design: everything here is persisted truth EXCEPT
 * `perceptionCache`, which is a derivable cache rebuilt on load (the
 * pre-migration serializer already excluded it — behavior preserved).
 */
/**
 * Economy/institutional-domain state — governance rulings, faction politics,
 * the myoseki elder-stock market, sponsors, media, and the rikishi council.
 * Segmented out of flat WorldState in the economy migration slice.
 * All fields persist; the serialized save schema mirrors this nesting.
 */
export interface EconomyState {
  governanceLog?: GovernanceRuling[];
  factions?: Record<IchimonName, Faction>;
  /** WS5 — per-ichimon posture elected weekly by the faction leader heya. */
  factionPostures?: Partial<Record<IchimonName, import("@/engine/types/economy").FactionPosture>>;
  sponsorPool?: SponsorPool;
  mediaState?: MediaState;
  myosekiMarket?: MyosekiMarket;
  /**
   * Sitting JSA board of directors — written by the biennial clan-quota
   * election (runElections) and read by career projections. Absent until
   * the first election resolves.
   */
  jsaBoard?: import("@/engine/types/economy").JsaBoard;
  // B6: Injured rikishi encouragement log
  encouragementLog?: Array<{ from: string; to: string; basho: string }>;
  /** §3 Rikishi-kai / Rikishi-ken (力士会, Sekitori Wrestlers' Council) state. */
  rikishiCouncil?: import("@/engine/types/rikishiCouncil").RikishiCouncilState;
  /** C10 transfer market state — listings, offers, completion log (L4B). */
  transferMarket?: import("@/engine/transfers/stateMachine").TransferMarketState;
}

export interface RecruitmentState {
  talentPool?: TalentPoolWorldState;
  candidatePool?: TalentPoolWorldState;

  /** Active scout missions dispatched to talent pools (P4). */
  activeScoutMissions?: import("@/engine/recruitment/scoutMissions").ScoutMission[];

  /** Monthly-refreshed pool of staff candidates (P2). */
  staffCandidatePool?: import("@/engine/types/staff").StaffCandidate[];

  /** Derivable perception cache — NOT persisted, rebuilt on load. */
  perceptionCache?: Record<Id, PerceptionSnapshot>;

  /** Standing recruitment bid policies written by weekly NPC AI (WS4). */
  npcBidPolicies?: Record<Id, NpcBidPolicy>;

  /** Player fog-of-war knowledge: scouted rikishi and bookmarks. */
  playerKnowledge?: {
    scouting?: Record<string, ScoutedRikishi>;
    bookmarks?: BookmarkEntry[];
  };
}

/**
 * History/records-domain substructure of WorldState — the fourth
 * incrementally migrated segmentation slice (Wave 6), following runtime,
 * recruitment, and economy. Groups completed-basho history, indexed records,
 * honors, almanac snapshots, technique tallies, objectives, and achievements.
 *
 * The pre-segmentation flat `history` ledger is deliberately renamed to
 * `ledger` here: `world.history.history` would be needlessly confusing and
 * would defeat flat-vs-nested grep auditability. All fields persist.
 */
export interface HistoryState {
  /** Completed-basho ledger (formerly flat `world.history`). */
  ledger: BashoResult[];
  historyIndex?: HistoryIndex;
  hallOfFame?: HallOfFameState;
  /** Persistent cross-basho award log (yusho, sansho, bout of the basho). */
  awardLog?: AwardLogEntry[];
  almanacSnapshots?: AlmanacSnapshot[];
  records: WorldRecords;
  /** Cumulative count of techniques used in the world (for drift calculations).
   * Reset yearly by EraDriftService — this is the "current era" view. */
  globalKimariteStats: Record<string, number>;
  /** All-time cumulative count of techniques — never reset by era drift. */
  allTimeKimariteStats?: Record<string, number>;
  /** All-time technique counts segmented by the division the bout was fought in
   * (higher of the two participants for cross-division call-ups). Never reset —
   * measurement instrument for the emergent metagame per division. */
  allTimeKimariteByDivision?: Partial<Record<Division, Record<string, number>>>;
  /** Yearly player objectives (T1.1). Active in career mode only. */
  objectivesState?: import("@/engine/types/objectives").ObjectivesState;
  /** Player achievement cabinet (T1.5) — awarded once, cosmetic. */
  achievements?: import("@/engine/achievements/AchievementService").PlayerAchievement[];
}

/**
 * Training-domain substructure of WorldState — the fifth incremental
 * segmentation slice (Wave 6). Groups per-heya training plans, sparring
 * chemistry, active-basho NPC posture, and player custom kesho configuration.
 * All fields persist.
 *
 * The pre-segmentation flat `trainingState` map is deliberately renamed to
 * `heyaStates` here: `world.training.trainingState` would be needlessly
 * repetitive. The map remains keyed by heya id.
 */
export interface TrainingState {
  heyaStates?: IdMapRuntime<HeyaTrainingState>;
  sparringPairs?: IdMapRuntime<SparringState>;
  /**
   * Player-heya stat deltas for the most recent training week — bounded
   * telemetry channel replacing the TRAINING_STAT_DELTA event firehose.
   * Overwritten (never appended) by each weekly training tick.
   */
  weeklyStatDeltas?: import("@/engine/types/training").WeeklyTrainingDelta[];
  /**
   * W AB6 — resolved practice-session reports, capped ring buffer
   * (KEIKO_REPORT_CAP sessions). Wholesale-replace array per impact
   * composition discipline — writers read, append, slice, rewrite.
   */
  keikoReports?: import("@/engine/types/training").KeikoReport[];
  bashoNpcPosture?: Record<Id, "conservative" | "standard" | "aggressive">;
  customKeshoConfigs?: Record<string, Partial<import("@/engine/types/keshoMawashi").KeshoMawashi>>;
}

/**
 * Competition-domain substructure of WorldState — the sixth incremental
 * segmentation slice (Wave 6). Groups the active/upcoming tournament, the
 * published banzuke, kadoban/vacancy bookkeeping, bout tactics, matchmaking
 * overrides, the Global Cup, league attendance, and the exhibition calendar.
 * All fields persist.
 *
 * The `current` prefix was meaningful at world root but is noise inside the
 * segment, so the three current-prefixed flat fields are renamed here:
 * currentBasho → basho, currentBashoName → bashoName, currentBanzuke →
 * banzuke (mirroring the trainingState → heyaStates precedent).
 */
/**
 * Decision/request lifecycle state (segmented in the decisions migration).
 */
export interface DecisionsState {
  pendingCrisis?: ActiveCrisis;
  pendingDecisions?: Array<{
    id: string;
    type: string;
    description: string;
    deadlineWeek: number;
    options: Array<{ id: string; label: string; impact: string }>;
    required: boolean;
  }>;
  resolvedDecisionIds?: string[];
  pendingRikishiRequests?: import("@/engine/npc/agency/types").RikishiRequest[];
  pendingDegeikoInvites?: Array<{
    id: string;
    fromHeyaId: Id;
    rikishiIds: Id[];
    week: number;
  }>;
}

/**
 * Narrative-system state (segmented in the narrative migration) — the event
 * log, event chains, chronicle, rivalries, and cultural/uranai world state.
 * `events` is required inside the segment, mirroring its pre-migration
 * required-on-world semantics; the remaining fields stay optional as before.
 */
export interface NarrativeState {
  events: EventsState;
  activeChains?: Record<Id, import("@/engine/events/chains/types").ActiveChain>;
  chainCooldowns?: Record<string, number>;
  chronicle?: {
    eraLabels: Array<{
      year: number;
      basho: string;
      label: string;
      description: string;
    }>;
    topChampions: Array<{
      rikishiId: string;
      shikona: string;
      totalYusho: number;
      peakRank: string;
    }>;
    greatestRivalries: Array<{
      rikishiAId: string;
      rikishiBId: string;
      shikonaA: string;
      shikonaB: string;
      totalBouts: number;
    }>;
    globalCups?: GlobalCupHistoryEntry[];
  };
  /**
   * W AB9 — scheduled danpatsu-shiki (retirement hair-cutting ceremonies).
   * Keyed by rikishiId so multi-retirement batches compose under deep
   * merge (a wholesale array would clobber intra-builder writes). Entries
   * fire months after retirement and are cleared by explicit undefined.
   */
  pendingDanpatsu?: Record<Id, {
    rikishiId: Id;
    personId?: string;
    scheduledYear: number;
    scheduledMonth: number;
    prestige: "yokozuna" | "ozeki" | "sekitori" | "popular";
  }>;
  rivalriesState?: RivalriesState;
  culture?: CulturalWorldState;
}

export interface CompetitionState {
  bashoName?: BashoName;
  basho?: BashoState;
  /** C11.4 — active torikumi-influence registrations for the current basho. */
  torikumiInfluence?: import("@/engine/matchmaking/torikumiInfluence").TorikumiInfluenceState;
  banzuke?: BanzukeSnapshot;
  /** Consecutive basho with no active yokozuna — used for prestige promotion. */
  yokozunaVacancyStreak?: number;
  ozekiKadoban?: OzekiKadobanMap;
  lastBoutResult?: BoutResult;
  boutTactics?: Record<string, string>;
  matchmakingOverride?: {
    type: "avoid_rival";
    requesterId: string;
  };
  /** Global Cup tournament state */
  globalCup?: GlobalCupState;
  /** League-wide commercial climate: interest, sellout streaks, trailing gate revenue. */
  attendanceState?: import("@/engine/types/attendance").LeagueAttendanceState;
  /** Pending exhibition tour invitations (WorldCircuitService) */
  pendingExhibitions?: PendingExhibition[];
}

export interface WorldState {
  staff: IdMapRuntime<Staff>;
  lineage?: LineageEdge[];
  id: string;
  seed: string;
  year: number;
  week: number;
  dayIndexGlobal: number;
  cyclePhase: CyclePhase;

  /** Consecutive basho with no active yokozuna — used for prestige promotion. */
  rng?: SeededRNG;

  heyas: IdMapRuntime<Heya>;

  rikishi: IdMapRuntime<Rikishi>;
  /**
   * Retired rikishi. Entries may be either full Rikishi (between retirement
   * and year-end summarization, so the retirement ceremony UI has full data)
   * or compact RetiredRikishiSummary objects (after year-end summarization).
   * Use isRetiredRikishiSummary() to discriminate.
   */
  historicalRikishi: IdMapRuntime<Rikishi | RetiredRikishiSummary>;
  /** Set of active (non-retired) rikishi IDs for efficient iteration. */
  activeRikishiIds: Set<string>;
  /** Canonical registry of persistent human identity and birth data, keyed by stable personId. */
  personIdentities?: Map<string, PersonIdentity>;
  /** Per-heya cultural/uranai policy, knowledge, payments, schedules and active effects. */
  oyakata: IdMapRuntime<Oyakata>;

  /**
   * Global Meta State (Era Drift) (E4)
   * Tracks the current style tone of the era and individual technique drift.
   * `history` records completed yearly assessments (capped window) and is the
   * only meta signal managers are allowed to perceive — live stats are hidden.
   */
  meta: {
    tone: "classic" | "explosive" | "technical" | "defensive";
    drift: Record<string, number>;
    history?: MetaHistoryEntry[];
  };
  tutorialState?: TutorialState;
  playerHeyaId?: Id;

  closedHeyas?: Map<Id, ClosedHeyaRecord>;

  /**
   * Map of heya IDs to sparring partnership states.
   * Tracks intra-heya sparring pairs that provide chemistry-based stat bonuses.
   */
  /**
   * Per-NPC-heya basho posture (WS3) — written daily by phase01_basho_npc_tactics
   * during active_basho and consumed by chooseNpcSideTactic in the bout resolver.
   */

  /** Global Cup tournament state */

  calendar?: {
    /** Proleptic Gregorian civil year. Distinct from institutional reporting `world.year` during refactor. */
    year?: number;
    currentWeek: number;
    month?: number;
    currentDay?: number;
  };

  /**
   * League-wide commercial climate: public interest, sellout/full-house
   * streaks, and trailing gate revenue. Written once per basho conclusion.
   */

  settings: {
    archiveMode: "aggressive" | "standard" | "preserve_player" | "keep_all";
    enableStyleDrift?: boolean;
    /**
     * Game mode chosen in the new-game wizard. "sandbox" exempts the player
     * heya from forced succession (age-65 + board-mandated triggers).
     * "ironman" plays career rules but any forced player succession ends
     * the run via `gameOver` instead of continuing the dynasty.
     * Absent/undefined behaves as "career".
     */
    careerMode?: "career" | "sandbox" | "ironman";
  };

  /**
   * Ironman career end state. Set once — the tick pipeline halts while it
   * is present and the UI surfaces the end-of-career dialog.
   */
  gameOver?: {
    reason: string;
    oyakataName: string;
    year: number;
  };

  /**
   * Ephemeral computed context for the current tick. Never written to save files.
   * Populated by phase02_context at the start of each pipeline run.
   */
  transientContext?: TransientContext;

  /** Runtime-control state — tick-loop progress and run-mode flags. See RuntimeControlState. */
  runtime: RuntimeControlState;

  /** Recruitment-domain state — talent pipeline, scouting, NPC recruiting posture. See RecruitmentState. */
  recruitment: RecruitmentState;

  /** Economy/institutional-domain state — governance, factions, myoseki market, sponsors, media. See EconomyState. */
  economy: EconomyState;

  /** History/records-domain state — completed basho ledger, honors, records, objectives, achievements. See HistoryState. */
  history: HistoryState;

  /** Training-domain state — heya training, sparring, NPC posture, custom kesho. See TrainingState. */
  training: TrainingState;

  /** Competition-domain state — basho, banzuke, cup, attendance, exhibitions. See CompetitionState. */
  competition: CompetitionState;
  decisions: DecisionsState;
  /** Narrative-system state — events, chains, chronicle, rivalries, culture. See NarrativeState. */
  narrative: NarrativeState;

  // Heya brand identities for kesho-mawashi generation
  heyaBrandIdentities?: IdMapRuntime<import("@/engine/types/keshoMawashi").HeyaBrandIdentity>;

  /** Pending exhibition tour invitations (WorldCircuitService) */

  /** Bloodline trait registry (BloodlineService) */
  bloodlineRegistry?: BloodlineRegistry;

  // Officials: gyoji and shimpan pools for bout officiation
  gyojiPool?: Gyoji[];
  shimpanPool?: Shimpan[];
}

/** Pending exhibition tour invitation (WorldCircuitService). */
export interface PendingExhibition {
  id: string;
  heyaId: string;
  region: ExhibitionRegion;
  prestige: number;
  dominantStyle?: string;
  requiresRank?: Rank;
  expiresAtWeek: number;
}
