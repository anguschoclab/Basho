/**
 * Cross-cutting types for the advanced AI layer.
 *
 * These types are consumed by StrategicPlanner, TacticalCoordinator,
 * BoutAI, CornerAdvice, and AdvisorService. They are pure data contracts;
 * no logic lives here.
 */

import type { Id } from "@/engine/types/common";
import type { ManagerTraits, OyakataArchetype } from "@/engine/types/oyakata";
import type { WorldState } from "@/engine/types/world";
import type { PerceptionSnapshot } from "@/engine/npc/perception";

export type AIGoalDomain =
  "rank" | "finance" | "rivalry" | "recruitment" | "reputation" | "training" | "governance";

export interface AIGoal {
  domain: AIGoalDomain;
  target: string;
  priority: number;
  deadlineWeek?: number;
}

type AIConstraintType =
  | "max_intensity"
  | "min_reserve"
  | "avoid_rival"
  | "protect_rikishi"
  | "focus_rival"
  | "invest_academy"
  | "use_favors";

export interface AIConstraint {
  domain: AIGoalDomain;
  type: AIConstraintType;
  value: unknown;
}

/** World-state snapshot taken when a plan starts; used to score its outcome. */
export interface PlanBaseline {
  /** Runway band as an ordinal (desperate=0 … secure=4). */
  runwayOrdinal: number;
  rosterSize: number;
  sekitoriCount: number;
  /** Highest rivalry heat across pairs involving heya rikishi. */
  maxRivalryHeat: number;
  /** Basho titles won by heya rikishi at plan start. */
  yushoWins: number;
  /** Political capital at plan start (faction_ascension outcomes). */
  politicalCapital?: number;
  /** Whether the heya operated a youth academy at plan start. */
  hasAcademy?: boolean;
}

export interface AIPlan {
  heyaId: Id;
  archetype: OyakataArchetype;
  planId: string;
  goals: AIGoal[];
  constraints: AIConstraint[];
  estimatedWeeks: number;
  startedWeek: number;
  /** C7 — one-shot horizon extension already consumed (+50%). */
  extendedOnce?: boolean;
  reasoning: string[];
  /** Baseline snapshot captured when the plan was created. */
  baseline?: PlanBaseline;
}

type AIRecommendationCategory = "training" | "recruitment" | "finance" | "bout" | "governance";

type AIRecommendationPriority = "low" | "medium" | "high" | "critical";

export interface AIRecommendation {
  id: string;
  category: AIRecommendationCategory;
  priority: AIRecommendationPriority;
  title: string;
  detail: string;
  relatedEntityId?: string;
  suggestedAction?: string;
  reasoning: string[];
  /**
   * C13.3 tradeoff framing (L7) — qualitative considerations on each side.
   * Present wherever a genuine tradeoff exists; never a single "optimal"
   * answer. Pure intel rows may carry neither.
   */
  considerationsFor?: string[];
  considerationsAgainst?: string[];
}

/** Context object passed to all advanced AI decision modules. */
export interface AIContext {
  world: WorldState;
  heyaId: Id;
  oyakata?: {
    id: Id;
    archetype: OyakataArchetype;
    traits: ManagerTraits;
    mood?: string;
    grudges?: Id[];
  };
  perception?: PerceptionSnapshot;
  leaguePerception?: LeaguePerception;
  memory?: OyakataMemory;
}

// === Memory & Perception types =================================================

/** A single historical observation stored in oyakata memory. */
export interface OyakataObservation {
  tick: number;
  type: "perception" | "incident" | "alignment";
  /** Hand-written observation text — present on perception/alignment
   *  observations. Incident observations carry the structured
   *  event reference instead (D4 narrative relocation: event text resolution
   *  does not run worker-side, and this memory is never displayed). */
  summary?: string;
  /** Structured source-event type for incident observations. */
  eventType?: string;
  /** Structured source-event payload for incident observations — the
   *  apply-time-enriched data, sufficient for render-side resolution. */
  eventData?: Record<string, unknown>;
  importance: number;
}

/** Per-rikishi learned model of preferred tactics. */
export interface OpponentTacticModel {
  rikishiId: Id;
  sampleSize: number;
  /** Tally of tactical families observed in recent bouts. */
  familyCounts: {
    push: number;
    belt: number;
    trick: number;
    speed: number;
  };
  /** Tally of observed tactic/kimarite labels behind mostUsedTactic. */
  tacticCounts?: Record<string, number>;
  /** Most frequently observed BoutTactic. */
  mostUsedTactic?: string;
  /** Last updated week. */
  lastUpdated: number;
}

/** Per-oyakata persistent memory used by the AI layers. */
export interface OyakataMemory {
  observations: OyakataObservation[];
  coreDirectives: string[];
  lastConsolidationTick: number;
  /** Currently active strategic plan. */
  activePlan?: AIPlan;
  /** History of plans and their outcomes. */
  planHistory: {
    planId: string;
    startedWeek: number;
    endedWeek?: number;
    outcome?: "success" | "partial" | "abandoned";
    summary?: string;
    /** L6 — context fingerprint at failure time (runway band + scandal/
     *  governance states); the willingness penalty weights by overlap with
     *  the current context. Absent on pre-L6 legacy records. */
    contextTags?: string[];
  }[];
  /** Recent weekly decisions for outcome learning. */
  decisionHistory: {
    week: number;
    year: number;
    planId?: string;
    /** Ordinal of the active plan's primary metric that week (higher = better). */
    metricOrdinal?: number;
    /** L6 — count of portfolio-selected intents executed that week. Stall
     *  evidence requires execution; undefined on legacy entries (treated
     *  as executed — conservative continuity). */
    executedCount?: number;
    summary: string;
  }[];
  /** Learned opponent tactic models keyed by rikishi id. */
  opponentModels: Record<Id, OpponentTacticModel>;
  /** Last week each agent-decision domain executed (cooldowns). */
  lastExecutedAt?: Record<string, number>;
  /** C5/C6/C7 cognition kernel state — portfolio log, cadence, postures. */
  cognitionState?: import("@/engine/npc/cognition/intents").CognitionState;
  /** Canon §8 meta-adaptation state (reaction lag + committed posture). */
  metaAdaptation?: {
    observedFamily?: "push" | "belt" | "speed" | "trick";
    sinceWeek: number;
    confirmations: number;
    committedPosture?: "none" | "embrace_meta" | "counter_meta";
    committedFamily?: "push" | "belt" | "speed" | "trick";
    /** L5 — commitment window floor: posture never re-rolls while week < this. */
    committedUntilWeek?: number;
  };
  /** C8/L6 — hidden mood-pressure accumulator + vendetta/scan bookkeeping.
   *  The active mood lives on the oyakata entity; this is the transition
   *  function's persistent state. */
  moodState?: import("@/engine/npc/cognition/moodTransitions").MoodState;
  /** C7/L6 — action-outcome attribution ring (cap 40) + aggregate counters. */
  actionOutcomes?: import("@/engine/npc/cognition/attribution").ActionOutcomeRecord[];
  learningStats?: import("@/engine/npc/cognition/attribution").LearningStats;
}

/** Promotion / demotion pressure snapshot for one division. */
export interface DivisionPressure {
  division: string;
  leaders: { rikishiId: Id; shikona: string; wins: number; losses: number }[];
  relegationLine: { rikishiId: Id; shikona: string; wins: number; losses: number }[];
  hasActiveYushoRace: boolean;
  daysRemaining: number;
}

/** Snapshot of the yusho race. */
export interface YushoRaceSnapshot {
  leaders: { rikishiId: Id; shikona: string; wins: number; losses: number }[];
  isClinched: boolean;
}

/** A cluster of rivalries involving a common rikishi or heya. */
export interface RivalryCluster {
  keyRikishiId: Id;
  rivalIds: Id[];
  averageHeat: number;
}

/** League-wide derived view used by strategic planners. */
export interface LeaguePerception {
  generatedAtWeek: number;
  generatedAtYear: number;
  /** Promotion/demotion pressure per division. */
  divisionPressures: Record<string, DivisionPressure>;
  /** Overall yusho race. */
  yushoRace: YushoRaceSnapshot;
  /** Heya IDs with critical runway or welfare risk. */
  financiallyFragileHeyas: Id[];
  /** Detected rivalry clusters. */
  rivalryClusters: RivalryCluster[];
  /** True if a high-potential recruit is visible in the talent pool. */
  topRecruitAvailable: boolean;
  /** Banded political standing: which heya leads each ichimon. */
  ichimonLeaders?: Partial<
    Record<string, { heyaId: Id; capitalBand: "dominant" | "strong" | "modest" }>
  >;
  /** Banded meta-drift read built from completed yearly assessments (canon §7). */
  meta?: MetaPerception;
}

/**
 * Manager-facing read of the era meta. Banded only — canon §7 forbids exposing
 * raw drift factors or kimarite counts to managers.
 */
export interface MetaPerception {
  /** Publicly announced era tone (narrative headline — safe to surface). */
  eraTone: "classic" | "explosive" | "technical" | "defensive";
  /** Style family that led the most recent completed assessment. */
  dominantFamily: "push" | "belt" | "speed" | "trick" | "none";
  /** How decisive the dominant family's lead is. */
  dominanceBand: "unclear" | "emerging" | "established";
  /** Per-family banded presence relative to the prior assessment. */
  familyPresence: Record<
    "push" | "belt" | "speed" | "trick",
    "ascendant" | "present" | "waning" | "absent"
  >;
  /** Direction of the dominant family's share across the history window. */
  trend: "strengthening" | "stable" | "reversing";
  /** Banded injury pressure across the active roster (kyujo is public). */
  injuryClimate: "low" | "normal" | "elevated";
}
