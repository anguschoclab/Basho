/**
 * StateImpact Types
 *
 * Defines the structure for state impact patches used in the Collector-Resolver pattern.
 * Simulation passes return StateImpact objects describing what should change,
 * and a resolver applies these patches atomically to produce the final state.
 */

import type { WorldState } from "@/engine/types/world";
import type { HeyaTrainingState } from "@/engine/types/training";
import type { Sponsor, Koenkai } from "@/engine/types/sponsors";
import type { Staff } from "@/engine/types/staff";
import type { BashoResult, MatchSchedule, AwardLogEntry } from "@/engine/types/basho";
import type { GovernanceRuling } from "@/engine/types/economy";
import type { MyosekiStock, MyosekiTransaction } from "@/engine/types/myoseki";
import type { AlmanacSnapshot } from "@/engine/almanac/types";
import type {
  EngineEventType,
  EventCategory,
  EventImportance,
  NarrativeContext,
} from "@/engine/types/events";
import type { DeepPartial, Id } from "@/engine/types/common";
import type { Heya } from "@/engine/types/heya";
import type { Rikishi } from "@/engine/types/rikishi";
import type { RetiredRikishiSummary } from "@/engine/types/history";
import type { Oyakata } from "@/engine/types/oyakata";
import type { PersonIdentity } from "@/engine/types/person";
import type { HeyaCultureState } from "@/engine/types/uranai";

/**
 * Create a fresh deterministic timestamp generator.
 * Each call returns a new closure with its own counter.
 */
function createTimestampGenerator(): () => number {
  let counter = 0;
  return () => ++counter;
}

/** Tick-scoped timestamp generator. Reset at simulation boundaries. */
let _timestampGen = createTimestampGenerator();

/**
 * Reset the impact timestamp generator.
 * Call this when starting a new simulation or loading a saved world to ensure
 * timestamps start from zero for deterministic behavior.
 *
 * @example
 * ```ts
 * resetImpactTimestampCounter();
 * const impact1 = createEmptyImpact({ source: "test" });
 * const impact2 = createEmptyImpact({ source: "test" });
 * // impact1.metadata.timestamp === 1
 * // impact2.metadata.timestamp === 2
 * ```
 */
export function resetImpactTimestampCounter(): void {
  _timestampGen = createTimestampGenerator();
}

/**
 * Get the next deterministic timestamp.
 * Used to order impacts deterministically across simulation runs.
 *
 * @returns {number} The next timestamp value.
 *
 * @example
 * ```ts
 * const ts1 = getNextTimestamp(); // 1
 * const ts2 = getNextTimestamp(); // 2
 * ```
 */
export function getNextTimestamp(): number {
  return _timestampGen();
}

/**
 * The set of top-level WorldState fields writable via `worldFields` impacts.
 * Single source of truth — used by both `StateImpact.worldFields` and
 * `ImpactBuilder.updateWorldField`. (Previously the builder accepted ~57
 * fields while this interface only declared ~44 — fields like `awardLog`,
 * `staff`, `rikishi`, `currentBanzuke`, `settings`, `yokozunaVacancyStreak`
 * wrote into `worldFields` the type didn't admit.)
 *
 * ENTITY COLLECTIONS (staff/rikishi/heyas/oyakata/personIdentities) ARE
 * DELIBERATELY ABSENT — the §3 whole-object-replacement extinction. A
 * whole-collection worldField write is last-write-wins across the batch,
 * so any same-batch per-entity writer is silently clobbered; every one of
 * those collections has a per-entity update channel (staffUpdates,
 * rikishiUpdates, heyaUpdates, oyakataUpdates, personIdentityUpserts) that
 * composes under deep batch union. The contract scan in
 * tests/unit/engine/core/writableWorldFields.contract.test.ts pins the
 * narrowing, including the fields the basho_bouts passthrough legitimately
 * writes (transientContext/activeRikishiIds/shimpanPool/gyojiPool).
 */
export type WritableWorldFields = Pick<
  WorldState,
  | "year"
  | "week"
  | "dayIndexGlobal"
  | "cyclePhase"
  | "closedHeyas"
  | "calendar"
  | "activeRikishiIds"
  | "bloodlineRegistry"
  | "transientContext"
  | "settings"
  | "meta"
  | "playerHeyaId"
  | "lineage"
  | "tutorialState"
  | "gyojiPool"
  | "shimpanPool"
  | "heyaBrandIdentities"
  | "gameOver"
>;

/**
 * A partial state patch describing changes to apply.
 * Simulation passes return StateImpact objects instead of mutating state directly.
 *
 * CONTRACT:
 * - Determinism: Must be applied atomically by ImpactResolver.
 * - Immutability: Objects provided as partials (e.g., in entity updates or collections)
 *   must be deeply immutable; do not leak shared references into the patch.
 * - Idempotency: Impact fields should describe the absolute final state of the updated
 *   properties, not relative increments, as patches are merged sequentially.
 */
export interface StateImpact {
  /**
   * Entity updates - partial objects to merge into existing entities.
   * The resolver will shallow merge these partials with existing entities.
   */
  entities?: {
    /** Map of heya ID → partial heya update */
    heyaUpdates?: Map<string, DeepPartial<Heya>>;
    /** Map of rikishi ID → partial rikishi update */
    rikishiUpdates?: Map<string, DeepPartial<Rikishi>>;
    /** Map of oyakata ID → partial oyakata update */
    oyakataUpdates?: Map<string, DeepPartial<Oyakata>>;
    /** Map of sponsor ID → partial sponsor update */
    sponsorUpdates?: Map<string, DeepPartial<Sponsor>>;
    /** Map of koenkai ID → partial koenkai update */
    koenkaiUpdates?: Map<string, DeepPartial<Koenkai>>;
    /** Map of heya ID → partial training state update */
    trainingStateUpdates?: Map<string, DeepPartial<HeyaTrainingState>>;
    /** Map of myoseki ID → partial myoseki stock update */
    myosekiUpdates?: Map<string, DeepPartial<MyosekiStock>>;
    /** Map of staff ID → partial staff update */
    staffUpdates?: Map<string, DeepPartial<Staff>>;
    /** Map of historical rikishi ID → full replacement (RetiredRikishiSummary or full Rikishi) */
    historicalRikishiUpdates?: Map<string, RetiredRikishiSummary | Rikishi>;
    // Add other entity types as needed
  };

  /**
   * Collection operations (add/remove/move between collections).
   * Used for operations that modify entity collections rather than individual entities.
   */
  collections?: {
    /** Rikishi to add to active roster */
    rikishiToAdd?: Rikishi[];
    /** Rikishi IDs to remove from active roster (delete) */
    rikishiToRemove?: string[];
    /** Rikishi IDs to move from active to historical collection */
    rikishiToHistorical?: string[];
    /** Rikishi IDs to move from historical back to active */
    rikishiFromHistorical?: string[];
    /** Rikishi IDs to add to activeRikishiIds set */
    activeRikishiIdsToAdd?: string[];
    /** Rikishi IDs to remove from activeRikishiIds set */
    activeRikishiIdsToRemove?: string[];
    /** Oyakata to add to the world */
    oyakataToAdd?: Oyakata[];
    /** Oyakata IDs to remove from the world (delete) */
    oyakataToRemove?: string[];
    /** Staff to add to active roster */
    staffToAdd?: Staff[];
    /** Staff IDs to remove from active roster (delete) */
    staffToRemove?: string[];
    /** Heyas to add to the world (stable founding) */
    heyaToAdd?: Heya[];
    // Add other collection operations as needed
  };

  /**
   * Entity deletions - IDs of entities to remove from the world.
   */
  deletedEntities?: {
    /** Heya IDs to delete */
    heyaIds?: string[];
    /** Oyakata IDs to delete */
    oyakataIds?: string[];
    /** Rikishi IDs to delete */
    rikishiIds?: string[];
  };

  /**
   * Top-level world field updates.
   * Used for scalar fields on WorldState that don't fit entity/collection patterns.
   */
  worldFields?: Partial<WritableWorldFields>;

  /**
   * Runtime-control segment updates — granular subfield writes merged
   * shallowly into `world.runtime` at resolution time. This channel exists
   * because the runtime segment's subfields are independently writable
   * (they were independent top-level fields before segmentation): a
   * whole-object `worldFields.runtime` write would clobber sibling
   * subfields, so `runtime` is deliberately absent from WritableWorldFields.
   * Merge semantics: key-level last-write-wins, matching the pre-migration
   * flat-field behavior exactly.
   */
  runtimeUpdates?: Partial<import("@/engine/types/world").RuntimeControlState>;

  /**
   * Recruitment-segment granular updates — same composability contract as
   * runtimeUpdates: each subfield merges independently, exactly as the
   * pre-segmentation flat world fields did. `recruitment` is deliberately
   * excluded from WritableWorldFields; never write it whole-object.
   */
  recruitmentUpdates?: Partial<import("@/engine/types/world").RecruitmentState>;
  /**
   * Granular updates to world.economy subfields — key-level merge composes
   * multiple producers in one phase without clobbering siblings.
   */
  economyUpdates?: Partial<import("@/engine/types/world").EconomyState>;

  /**
   * Granular updates to world.history subfields — same composability
   * contract as the other segment channels. `history` is deliberately
   * excluded from WritableWorldFields; never write it whole-object.
   */
  historyUpdates?: Partial<import("@/engine/types/world").HistoryState>;

  /**
   * Granular updates to world.training subfields — same composability
   * contract as the other segment channels. `training` is deliberately
   * excluded from WritableWorldFields; never write it whole-object.
   */
  trainingUpdates?: Partial<import("@/engine/types/world").TrainingState>;

  /**
   * Granular updates to world.competition subfields — same composability
   * contract as the other segment channels. `competition` is deliberately
   * excluded from WritableWorldFields; never write it whole-object.
   */
  competitionUpdates?: Partial<import("@/engine/types/world").CompetitionState>;
  decisionsUpdates?: Partial<import("@/engine/types/world").DecisionsState>;
  narrativeUpdates?: Partial<import("@/engine/types/world").NarrativeState>;

  /** Canonical person identity upserts, merged by person id. */
  personIdentityUpserts?: Map<string, PersonIdentity>;
  /** Per-heya cultural state patches, merged by heya id. */
  culturePatches?: Map<string, Partial<HeyaCultureState>>;

  /**
   * Array append operations for world arrays.
   * Used to append items to world arrays like history, almanacSnapshots, basho.matches, governanceLog.
   */
  arrayAppends?: Array<
    | { field: "history"; items: BashoResult[] }
    | { field: "almanacSnapshots"; items: AlmanacSnapshot[] }
    | { field: "basho.matches"; items: MatchSchedule[] }
    | { field: "governanceLog"; items: GovernanceRuling[] }
    | { field: "awardLog"; items: AwardLogEntry[] }
    | { field: "myosekiMarket.history"; items: MyosekiTransaction[] }
    | { field: "pendingExhibitions"; items: unknown[] }
  >;

  /**
   * Events to log (deferred from EventBus calls).
   * Events are queued in impacts and applied atomically by the resolver.
   * This ensures events are part of the transaction and order is deterministic.
   */
  events?: Array<{
    type: EngineEventType;
    category: EventCategory;
    heyaId?: Id;
    rikishiId?: Id;
    data: NarrativeContext;
    importance?: EventImportance;
    causalEventId?: Id;
  }>;

  /**
   * Metadata about this impact.
   * Used for debugging, UI visualization, and impact tracking.
   */
  metadata?: {
    /** Source of this impact (e.g., "prestigeDecay", "governanceReview") */
    source: string;
    /** Optional timestamp for ordering/debugging */
    timestamp?: number;
    /** Optional additional metadata */
    [key: string]: unknown;
  };
}

/**
 * Type guard to check if an object is a valid StateImpact.
 * Verifies that the object has at least one of the required impact fields.
 *
 * @param {unknown} value - The value to check.
 * @returns {value is StateImpact} True if the value is a valid StateImpact.
 *
 * @example
 * ```ts
 * const impact = { entities: { rikishiUpdates: new Map() } };
 * if (isStateImpact(impact)) {
 *   // TypeScript knows impact is StateImpact
 *   console.log(impact.entities);
 * }
 * ```
 */
export function isStateImpact(value: unknown): value is StateImpact {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const impact = value as Partial<StateImpact>;

  // At least one of the main fields should be present
  return !!(
    impact.entities ||
    impact.collections ||
    impact.deletedEntities ||
    impact.worldFields ||
    impact.runtimeUpdates ||
    impact.recruitmentUpdates ||
    impact.economyUpdates ||
    impact.historyUpdates ||
    impact.trainingUpdates ||
    impact.competitionUpdates ||
    impact.decisionsUpdates ||
    impact.narrativeUpdates ||
    impact.arrayAppends ||
    impact.events
  );
}

/**
 * Canonical impact-emptiness test — true when ANY channel carries ANY payload.
 *
 * Segmentation surfaced a defect class: hand-rolled emptiness checks across
 * the codebase tested only a subset of channels (typically `worldFields`) and
 * went silently blind when an impact carried effects exclusively through
 * newer channels (recruitmentUpdates / economyUpdates / historyUpdates / trainingUpdates / competitionUpdates / runtimeUpdates / culturePatches /
 * personIdentityUpserts). Every consumer deciding "did this impact do
 * anything?" — phase passthrough tests, NPC strategy execution gates,
 * overlay absorption — must use this helper rather than rolling its own
 * subset test. Channel-aware: empty objects/arrays/Maps in a channel do not
 * count as effects.
 */
export function impactHasEffects(impact: StateImpact): boolean {
  const nonEmptyKeys = (obj: object | undefined): boolean => !!obj && Object.keys(obj).length > 0;

  if (nonEmptyKeys(impact.worldFields)) return true;
  if (nonEmptyKeys(impact.recruitmentUpdates)) return true;
  if (nonEmptyKeys(impact.economyUpdates)) return true;
  if (nonEmptyKeys(impact.historyUpdates)) return true;
  if (nonEmptyKeys(impact.trainingUpdates)) return true;
  if (nonEmptyKeys(impact.competitionUpdates)) return true;
  if (nonEmptyKeys(impact.decisionsUpdates)) return true;
  if (nonEmptyKeys(impact.runtimeUpdates)) return true;
  if ((impact.events?.length ?? 0) > 0) return true;
  if ((impact.personIdentityUpserts?.size ?? 0) > 0) return true;
  if ((impact.culturePatches?.size ?? 0) > 0) return true;
  if (impact.arrayAppends?.some((a) => a.items.length > 0)) return true;

  // Map-valued channels: entities / deletedEntities — any sub-map with any entry.
  for (const bag of [impact.entities, impact.deletedEntities] as const) {
    if (!bag) continue;
    for (const v of Object.values(bag)) {
      if (v instanceof Map && v.size > 0) return true;
      if (Array.isArray(v) && v.length > 0) return true;
    }
  }
  // Array-valued channel: collections — any sub-array with any entry.
  if (impact.collections) {
    for (const v of Object.values(impact.collections)) {
      if (Array.isArray(v) && v.length > 0) return true;
    }
  }
  return false;
}

/**
 * Creates an empty StateImpact with optional metadata.
 * Always generates a timestamp for tracking and ordering.
 *
 * @param {StateImpact["metadata"]} [metadata] - Optional metadata to include.
 * @returns {StateImpact} An empty StateImpact with the provided metadata.
 *
 * @example
 * ```ts
 * const impact = createEmptyImpact({ source: "trainingTick" });
 * // impact.metadata.source === "trainingTick"
 * // impact.metadata.timestamp === 1 (or next counter value)
 * ```
 */
export function createEmptyImpact(metadata?: StateImpact["metadata"]): StateImpact {
  return {
    metadata: {
      ...metadata,
      source: metadata?.source || "unknown",
      timestamp: metadata?.timestamp ?? getNextTimestamp(),
    },
  };
}
