/**
 * Impact Builder
 *
 * Helper functions for constructing StateImpact objects.
 * Provides a fluent API for building impacts without manually constructing the structure.
 */

import type { DeepPartial, Id } from "@/engine/types/common";
import type { Heya } from "@/engine/types/heya";
import type { Rikishi } from "@/engine/types/rikishi";
import type { RetiredRikishiSummary } from "@/engine/types/history";
import type { Oyakata } from "@/engine/types/oyakata";
import type { WorldState } from "@/engine/types/world";
import type {
  EngineEventType,
  EventCategory,
  EventImportance,
  NarrativeContext,
} from "@/engine/types/events";
import type { HeyaTrainingState } from "@/engine/types/training";
import type { MyosekiStock, MyosekiTransaction } from "@/engine/types/myoseki";
import { DEFAULT_START_YEAR } from "@/constants/engine/calendar";
import type { Staff } from "@/engine/types/staff";
import type { StateImpact, WritableWorldFields } from "@/engine/core/StateImpact";
import type { PersonIdentity } from "@/engine/types/person";
import type { HeyaCultureState } from "@/engine/types/uranai";
import { createEmptyImpact, getNextTimestamp } from "@/engine/core/StateImpact";
import { deepMerge, setNestedField } from "@/engine/utils/objectMerge";

type ArrayAppendItem<K extends string> = K extends "history"
  ? import("@/engine/types/basho").BashoResult[]
  : K extends "almanacSnapshots"
    ? import("@/engine/almanac/types").AlmanacSnapshot[]
    : K extends "basho.matches"
      ? import("@/engine/types/basho").MatchSchedule[]
      : K extends "governanceLog"
        ? import("@/engine/types/economy").GovernanceRuling[]
        : K extends "awardLog"
          ? import("@/engine/types/basho").AwardLogEntry[]
          : K extends "myosekiMarket.history"
            ? MyosekiTransaction[]
            : K extends "pendingExhibitions"
              ? unknown[]
              : never;

const HEYA_CULTURE_RECORD_KEYS = [
  "payments",
  "knowledge",
  "scheduledActions",
  "activeEffects",
  "receipts",
  "readings",
  "cooldowns",
  "interactionFamiliarity",
] as const;

/**
 * Builder class for constructing StateImpact objects.
 * Provides a fluent API for building impacts.
 */
export class ImpactBuilder {
  private impact: StateImpact;
  private source: string;

  constructor(source: string) {
    this.source = source;
    this.impact = createEmptyImpact({
      source,
      timestamp: getNextTimestamp(),
    });
  }

  // ── Private helpers ─────────────────────────────────────────────────────────

  private ensureEntityMap<T>(field: string): Map<string, T> {
    if (!this.impact.entities) {
      this.impact.entities = {};
    }
    const entities = this.impact.entities as Record<string, unknown>;
    if (!entities[field]) {
      entities[field] = new Map<string, T>();
    }
    return entities[field] as Map<string, T>;
  }

  private ensureCollectionArray<K extends keyof NonNullable<StateImpact["collections"]>>(
    field: K
  ): NonNullable<NonNullable<StateImpact["collections"]>[K]> {
    if (!this.impact.collections) {
      this.impact.collections = {};
    }
    const collections = this.impact.collections as Record<string, unknown>;
    if (!collections[field]) {
      collections[field] = [];
    }
    return collections[field] as NonNullable<NonNullable<StateImpact["collections"]>[K]>;
  }

  private ensureDeletedArray(field: string): string[] {
    if (!this.impact.deletedEntities) {
      this.impact.deletedEntities = { heyaIds: [], oyakataIds: [], rikishiIds: [] };
    }
    const deletions = this.impact.deletedEntities as Record<string, unknown>;
    if (!deletions[field]) {
      deletions[field] = [];
    }
    return deletions[field] as string[];
  }

  private setEntityUpdate<T>(
    field: string,
    id: string,
    update: DeepPartial<T>,
    useDeepMerge = false
  ): ImpactBuilder {
    const map = this.ensureEntityMap<DeepPartial<T>>(field);
    const existing = map.get(id);
    const merged = existing
      ? useDeepMerge
        ? (deepMerge(existing as Record<string, unknown>, update as Record<string, unknown>) as T)
        : { ...existing, ...update }
      : update;
    map.set(id, merged as DeepPartial<T>);
    return this;
  }

  private setNestedEntityUpdate<T extends Record<string, unknown>>(
    field: string,
    id: string,
    fieldPath: string,
    value: unknown
  ): ImpactBuilder {
    const map = this.ensureEntityMap<T>(field);
    const existing = map.get(id) || ({} as T);
    const updated = setNestedField(existing, fieldPath, value);
    map.set(id, updated as T);
    return this;
  }

  /**
   * Add a partial heya update to the impact.
   */
  updateHeya(id: string, update: DeepPartial<Heya>): ImpactBuilder {
    return this.setEntityUpdate("heyaUpdates", id, update);
  }

  /**
   * Add a partial rikishi update to the impact.
   */
  updateRikishi(id: string, update: DeepPartial<Rikishi>): ImpactBuilder {
    return this.setEntityUpdate("rikishiUpdates", id, update, true);
  }

  /**
   * Update a nested field in a rikishi (e.g., h2h[opponentId]).
   */
  updateRikishiNestedField(id: string, fieldPath: string, value: unknown): ImpactBuilder {
    return this.setNestedEntityUpdate("rikishiUpdates", id, fieldPath, value);
  }

  /**
   * Add a partial oyakata update to the impact.
   */
  updateOyakata(id: string, update: DeepPartial<Oyakata>): ImpactBuilder {
    return this.setEntityUpdate("oyakataUpdates", id, update);
  }

  /**
   * Replace an entry in world.historicalRikishi with a RetiredRikishiSummary (or full Rikishi).
   * Uses full replacement (no deep merge) — summaries are atomic replacements.
   * This is the corrected path for retired-rikishi summarization; the old
   * archival.ts incorrectly used updateRikishi, which wrote to world.rikishi.
   */
  updateHistoricalRikishi(id: string, update: RetiredRikishiSummary | Rikishi): ImpactBuilder {
    const map = this.ensureEntityMap<RetiredRikishiSummary | Rikishi>("historicalRikishiUpdates");
    map.set(id, update);
    return this;
  }

  /**
   * Add a partial sponsor update to the impact.
   */
  updateSponsor(id: string, update: Record<string, unknown>): ImpactBuilder {
    return this.setEntityUpdate("sponsorUpdates", id, update);
  }

  /**
   * Add a partial koenkai update to the impact.
   */
  updateKoenkai(id: string, update: Record<string, unknown>): ImpactBuilder {
    return this.setEntityUpdate("koenkaiUpdates", id, update);
  }

  /**
   * Add a partial training state update to the impact.
   */
  updateTrainingState(id: string, update: DeepPartial<HeyaTrainingState>): ImpactBuilder {
    return this.setEntityUpdate("trainingStateUpdates", id, update, true);
  }

  /**
   * Add a partial myoseki stock update to the impact.
   */
  updateMyosekiStock(id: string, update: DeepPartial<MyosekiStock>): ImpactBuilder {
    return this.setEntityUpdate("myosekiUpdates", id, update);
  }

  /**
   * Record a myoseki transaction in the history.
   */
  recordMyosekiTransaction(transaction: MyosekiTransaction): ImpactBuilder {
    return this.appendToWorldArray("myosekiMarket.history", [transaction]);
  }

  /**
   * Add a partial staff update to the impact.
   */
  updateStaff(id: string, update: DeepPartial<Staff>): ImpactBuilder {
    return this.setEntityUpdate("staffUpdates", id, update);
  }

  /**
   * Add a new staff member to the world.
   */
  addStaff(staff: Staff): ImpactBuilder {
    this.ensureCollectionArray("staffToAdd").push(staff);
    return this;
  }

  /**
   * Add a new oyakata member to the world.
   */
  addOyakata(oyakata: Oyakata): ImpactBuilder {
    this.ensureCollectionArray("oyakataToAdd").push(oyakata);
    return this;
  }

  /**
   * Add a new heya to the world (stable founding).
   */
  addHeya(heya: Heya): ImpactBuilder {
    this.ensureCollectionArray("heyaToAdd").push(heya);
    return this;
  }

  /**
   * Remove an oyakata from the world.
   */
  removeOyakata(id: string): ImpactBuilder {
    this.ensureCollectionArray("oyakataToRemove").push(id);
    return this;
  }

  /**
   * Remove a staff member from the world.
   */
  removeStaff(id: string): ImpactBuilder {
    this.ensureCollectionArray("staffToRemove").push(id);
    return this;
  }

  /**
   * Update a nested field in a training state.
   */
  updateTrainingStateNestedField(id: string, fieldPath: string, value: unknown): ImpactBuilder {
    return this.setNestedEntityUpdate("trainingStateUpdates", id, fieldPath, value);
  }

  /**
   * Add a rikishi to the active roster.
   */
  addRikishi(rikishi: Rikishi): ImpactBuilder {
    this.ensureCollectionArray("rikishiToAdd").push(rikishi);
    this.ensureCollectionArray("activeRikishiIdsToAdd").push(rikishi.id);
    return this;
  }

  /**
   * Remove a rikishi from the active roster.
   */
  removeRikishi(id: string): ImpactBuilder {
    this.ensureCollectionArray("rikishiToRemove").push(id);
    this.ensureCollectionArray("activeRikishiIdsToRemove").push(id);
    return this;
  }

  /**
   * Retire a rikishi: moves from active to historical and sets retirement metadata.
   */
  retireRikishi(
    id: string,
    year: number = DEFAULT_START_YEAR,
    reason: string = "Retirement"
  ): ImpactBuilder {
    this.updateRikishi(id, {
      isRetired: true,
      retirementYear: year,
      retirementReason: reason,
    });
    this.ensureCollectionArray("rikishiToHistorical").push(id);
    this.ensureCollectionArray("activeRikishiIdsToRemove").push(id);
    return this;
  }

  /**
   * Move a rikishi from historical back to active collection.
   */
  unretireRikishi(id: string): ImpactBuilder {
    this.ensureCollectionArray("rikishiFromHistorical").push(id);
    this.ensureCollectionArray("activeRikishiIdsToAdd").push(id);
    return this;
  }

  /**
   * Delete a heya from the world.
   */
  deleteHeya(id: string): ImpactBuilder {
    this.ensureDeletedArray("heyaIds").push(id);
    return this;
  }

  /**
   * Update a top-level world field.
   * The writable set is shared with StateImpact.worldFields — see
   * WritableWorldFields in StateImpact.ts.
   */
  /**
   * Write runtime-control segment subfields (interimDaysRemaining,
   * postBashoDays, recruitmentWindow, ...). Granular and composable: each
   * subfield merges independently, exactly as the pre-segmentation flat
   * world fields did. Never use `updateWorldField` for runtime subfields —
   * `runtime` is deliberately excluded from WritableWorldFields because
   * whole-object replacement would clobber sibling subfields.
   */
  updateRuntime(
    fields: Partial<import("@/engine/types/world").RuntimeControlState>
  ): ImpactBuilder {
    if (!this.impact.runtimeUpdates) {
      this.impact.runtimeUpdates = {};
    }
    Object.assign(this.impact.runtimeUpdates, fields);
    return this;
  }

  /**
   * Write recruitment-segment subfields (talentPool, candidatePool,
   * playerKnowledge, ...). Granular and composable: each subfield merges
   * independently, exactly as the pre-segmentation flat world fields did.
   * Never use `updateWorldField` for recruitment subfields — `recruitment`
   * is deliberately excluded from WritableWorldFields because whole-object
   * replacement would clobber sibling subfields.
   */
  updateRecruitment(
    fields: Partial<import("@/engine/types/world").RecruitmentState>
  ): ImpactBuilder {
    if (!this.impact.recruitmentUpdates) {
      this.impact.recruitmentUpdates = {};
    }
    Object.assign(this.impact.recruitmentUpdates, fields);
    return this;
  }

  /**
   * Granular updates to world.economy subfields — same composability contract
   * as updateRecruitment: key-level merge, never whole-object replacement.
   */
  updateEconomy(fields: Partial<import("@/engine/types/world").EconomyState>): ImpactBuilder {
    if (!this.impact.economyUpdates) {
      this.impact.economyUpdates = {};
    }
    Object.assign(this.impact.economyUpdates, fields);
    return this;
  }

  /**
   * Granular updates to world.history subfields — same composability contract
   * as the other segment channels: key-level merge, never whole-object replacement.
   */
  updateHistory(fields: Partial<import("@/engine/types/world").HistoryState>): ImpactBuilder {
    if (!this.impact.historyUpdates) {
      this.impact.historyUpdates = {};
    }
    Object.assign(this.impact.historyUpdates, fields);
    return this;
  }

  /**
   * Granular updates to world.training subfields — same composability contract
   * as the other segment channels: key-level merge, never whole-object replacement.
   */
  updateTraining(fields: Partial<import("@/engine/types/world").TrainingState>): ImpactBuilder {
    if (!this.impact.trainingUpdates) {
      this.impact.trainingUpdates = {};
    }
    Object.assign(this.impact.trainingUpdates, fields);
    return this;
  }

  /**
   * Granular updates to world.competition subfields — same composability contract
   * as the other segment channels: key-level merge, never whole-object replacement.
   */
  updateDecisions(fields: Partial<import("@/engine/types/world").DecisionsState>): ImpactBuilder {
    if (!this.impact.decisionsUpdates) {
      this.impact.decisionsUpdates = {};
    }
    Object.assign(this.impact.decisionsUpdates, fields);
    return this;
  }

  updateNarrative(fields: Partial<import("@/engine/types/world").NarrativeState>): ImpactBuilder {
    if (!this.impact.narrativeUpdates) {
      this.impact.narrativeUpdates = {};
    }
    Object.assign(this.impact.narrativeUpdates, fields);
    return this;
  }

  updateCompetition(
    fields: Partial<import("@/engine/types/world").CompetitionState>
  ): ImpactBuilder {
    if (!this.impact.competitionUpdates) {
      this.impact.competitionUpdates = {};
    }
    Object.assign(this.impact.competitionUpdates, fields);
    return this;
  }

  updateWorldField<K extends keyof WritableWorldFields>(
    field: K,
    value: WorldState[K]
  ): ImpactBuilder {
    if (!this.impact.worldFields) {
      this.impact.worldFields = {};
    }
    (this.impact.worldFields as Record<string, unknown>)[field] = value;
    return this;
  }

  /**
   * Append items to a world array field.
   * @param field - The world field array to append to (history, almanacSnapshots, basho.matches, governanceLog, pendingExhibitions)
   * @param items - Items to append
   */
  appendToWorldArray<
    K extends
      | "history"
      | "awardLog"
      | "almanacSnapshots"
      | "basho.matches"
      | "governanceLog"
      | "myosekiMarket.history"
      | "pendingExhibitions",
  >(field: K, items: ArrayAppendItem<K>): ImpactBuilder {
    if (!this.impact.arrayAppends) {
      this.impact.arrayAppends = [];
    }
    (this.impact.arrayAppends as Array<{ field: string; items: unknown[] }>).push({ field, items });
    return this;
  }

  /**
   * Queue an event to be logged.
   */
  logEvent(
    type: EngineEventType,
    category: EventCategory,
    data: NarrativeContext,
    options?: {
      heyaId?: Id;
      rikishiId?: Id;
      importance?: EventImportance;
      causalEventId?: Id;
    }
  ): ImpactBuilder {
    if (!this.impact.events) {
      this.impact.events = [];
    }
    this.impact.events.push({
      type,
      category,
      data,
      heyaId: options?.heyaId,
      rikishiId: options?.rikishiId,
      importance: options?.importance,
      causalEventId: options?.causalEventId,
    });
    return this;
  }

  /**
   * Queue a MANAGEMENT_DECISION event — the canonical wrapper so call sites
   * don't repeat the event-type literal.
   */
  logManagementDecision(
    category: EventCategory,
    data: NarrativeContext,
    options?: {
      heyaId?: Id;
      rikishiId?: Id;
      importance?: EventImportance;
      causalEventId?: Id;
    }
  ): ImpactBuilder {
    return this.logEvent("MANAGEMENT_DECISION", category, data, options);
  }

  /**
   * Add custom metadata to the impact.
   */
  addMetadata(key: string, value: unknown): ImpactBuilder {
    if (!this.impact.metadata) {
      this.impact.metadata = {
        source: this.source,
        timestamp: getNextTimestamp(),
      };
    }
    (this.impact.metadata as Record<string, unknown>)[key] = value;
    return this;
  }

  /**
   * Merge another StateImpact into this builder's accumulator.
   * Useful for composing sub-system impacts without a separate mergeImpacts call.
   */
  merge(other: StateImpact): ImpactBuilder {
    // Merge entity updates via Map-based dispatch (avoids iterating all 8 keys)
    if (other.entities) {
      for (const key in other.entities) {
        if (!Object.prototype.hasOwnProperty.call(other.entities, key)) continue;
        const map = other.entities[key as keyof typeof other.entities];
        if (!map || (map as Map<string, unknown>).size === 0) continue;
        switch (key) {
          case "heyaUpdates":
            for (const [id, update] of map as Map<string, unknown>) {
              this.updateHeya(id, update as DeepPartial<Heya>);
            }
            break;
          case "rikishiUpdates":
            for (const [id, update] of map as Map<string, unknown>) {
              this.updateRikishi(id, update as DeepPartial<Rikishi>);
            }
            break;
          case "oyakataUpdates":
            for (const [id, update] of map as Map<string, unknown>) {
              this.updateOyakata(id, update as DeepPartial<Oyakata>);
            }
            break;
          case "sponsorUpdates":
            for (const [id, update] of map as Map<string, unknown>) {
              this.updateSponsor(id, update as Record<string, unknown>);
            }
            break;
          case "koenkaiUpdates":
            for (const [id, update] of map as Map<string, unknown>) {
              this.updateKoenkai(id, update as Record<string, unknown>);
            }
            break;
          case "trainingStateUpdates":
            for (const [id, update] of map as Map<string, unknown>) {
              this.updateTrainingState(id, update as DeepPartial<HeyaTrainingState>);
            }
            break;
          case "myosekiUpdates":
            for (const [id, update] of map as Map<string, unknown>) {
              this.updateMyosekiStock(id, update as DeepPartial<MyosekiStock>);
            }
            break;
          case "staffUpdates":
            for (const [id, update] of map as Map<string, unknown>) {
              this.updateStaff(id, update as DeepPartial<Staff>);
            }
            break;
          case "historicalRikishiUpdates":
            for (const [id, update] of map as Map<string, unknown>) {
              this.updateHistoricalRikishi(id, update as RetiredRikishiSummary | Rikishi);
            }
            break;
        }
      }
    }

    // Merge collections via Map-based dispatch
    if (other.collections) {
      for (const key in other.collections) {
        if (!Object.prototype.hasOwnProperty.call(other.collections, key)) continue;
        const arr = other.collections[key as keyof typeof other.collections];
        if (!Array.isArray(arr) || arr.length === 0) continue;
        switch (key) {
          case "rikishiToAdd":
            for (const r of arr) this.addRikishi(r as Rikishi);
            break;
          case "rikishiToRemove":
            for (const id of arr) this.removeRikishi(id as string);
            break;
          case "rikishiToHistorical":
            this.ensureCollectionArray("rikishiToHistorical").push(...(arr as string[]));
            break;
          case "rikishiFromHistorical":
            for (const id of arr) this.unretireRikishi(id as string);
            break;
          default:
            (
              this.ensureCollectionArray(
                key as keyof NonNullable<StateImpact["collections"]>
              ) as unknown[]
            ).push(...(arr as unknown[]));
        }
      }
    }

    // Merge deletions
    if (other.deletedEntities) {
      for (const key in other.deletedEntities) {
        if (!Object.prototype.hasOwnProperty.call(other.deletedEntities, key)) continue;
        const ids = other.deletedEntities[key as keyof typeof other.deletedEntities];
        if (Array.isArray(ids) && ids.length > 0) {
          this.ensureDeletedArray(key).push(...ids);
        }
      }
    }

    // Merge canonical person identities and per-heya cultural patches. These
    // are first-class impact operations, not world-field snapshots; dropping
    // them here silently strips nested service impacts when producers compose.
    if (other.personIdentityUpserts) {
      for (const person of other.personIdentityUpserts.values()) this.upsertPersonIdentity(person);
    }
    if (other.culturePatches) {
      for (const [heyaId, patch] of other.culturePatches) this.patchHeyaCulture(heyaId, patch);
    }

    // Merge world fields and segmented world substructure channels.
    if (other.worldFields) {
      if (!this.impact.worldFields) this.impact.worldFields = {};
      Object.assign(this.impact.worldFields, other.worldFields);
    }
    this.mergeSegmentChannels(other);

    // Merge array appends
    if (other.arrayAppends) {
      for (const append of other.arrayAppends) {
        this.appendToWorldArray(
          append.field as Parameters<ImpactBuilder["appendToWorldArray"]>[0],
          append.items
        );
      }
    }

    // Merge events
    if (other.events) {
      for (const ev of other.events) {
        this.logEvent(ev.type, ev.category, ev.data, {
          heyaId: ev.heyaId,
          rikishiId: ev.rikishiId,
          importance: ev.importance,
        });
      }
    }
    return this;
  }

  private mergeSegmentChannels(other: StateImpact): void {
    if (other.runtimeUpdates) {
      if (!this.impact.runtimeUpdates) this.impact.runtimeUpdates = {};
      Object.assign(this.impact.runtimeUpdates, other.runtimeUpdates);
    }
    if (other.recruitmentUpdates) {
      if (!this.impact.recruitmentUpdates) this.impact.recruitmentUpdates = {};
      Object.assign(this.impact.recruitmentUpdates, other.recruitmentUpdates);
    }
    if (other.economyUpdates) {
      if (!this.impact.economyUpdates) this.impact.economyUpdates = {};
      Object.assign(this.impact.economyUpdates, other.economyUpdates);
    }
    if (other.historyUpdates) {
      if (!this.impact.historyUpdates) this.impact.historyUpdates = {};
      Object.assign(this.impact.historyUpdates, other.historyUpdates);
    }
    if (other.trainingUpdates) {
      if (!this.impact.trainingUpdates) this.impact.trainingUpdates = {};
      Object.assign(this.impact.trainingUpdates, other.trainingUpdates);
    }
    if (other.decisionsUpdates) {
      if (!this.impact.decisionsUpdates) this.impact.decisionsUpdates = {};
      Object.assign(this.impact.decisionsUpdates, other.decisionsUpdates);
    }
    if (other.narrativeUpdates) {
      if (!this.impact.narrativeUpdates) this.impact.narrativeUpdates = {};
      Object.assign(this.impact.narrativeUpdates, other.narrativeUpdates);
    }
    if (other.competitionUpdates) {
      if (!this.impact.competitionUpdates) this.impact.competitionUpdates = {};
      Object.assign(this.impact.competitionUpdates, other.competitionUpdates);
    }
  }

  /**
   * Build and return the StateImpact.
   */
  /** Upsert immutable canonical person identity data. */
  upsertPersonIdentity(person: PersonIdentity): ImpactBuilder {
    if (!this.impact.personIdentityUpserts) this.impact.personIdentityUpserts = new Map();
    this.impact.personIdentityUpserts.set(person.id, person);
    return this;
  }

  /** Patch one heya-scoped cultural state object without touching other heyas. */
  patchHeyaCulture(heyaId: string, patch: Partial<HeyaCultureState>): ImpactBuilder {
    if (!this.impact.culturePatches) this.impact.culturePatches = new Map();
    const existing = this.impact.culturePatches.get(heyaId);
    if (!existing) {
      const owned: Partial<HeyaCultureState> = { ...patch };
      for (const key of HEYA_CULTURE_RECORD_KEYS) {
        if (patch[key]) owned[key] = { ...(patch[key] as Record<string, unknown>) } as never;
      }
      this.impact.culturePatches.set(heyaId, owned);
      return this;
    }

    for (const key of Object.keys(patch) as Array<keyof HeyaCultureState>) {
      if (!(HEYA_CULTURE_RECORD_KEYS as readonly string[]).includes(key)) {
        (existing as Record<string, unknown>)[key] = patch[key];
      }
    }
    for (const key of HEYA_CULTURE_RECORD_KEYS) {
      const additions = patch[key] as Record<string, unknown> | undefined;
      if (!additions) continue;
      const target = existing[key] as Record<string, unknown> | undefined;
      if (!target) {
        (existing as Record<string, unknown>)[key] = { ...additions };
      } else {
        for (const [rowKey, rowValue] of Object.entries(additions)) target[rowKey] = rowValue;
      }
    }
    return this;
  }

  build(): StateImpact {
    return this.impact;
  }
}

/** Compose two partial heya-culture patches without clobbering sibling nested
 * records. Producers write incremental single-key rows (one payment, one
 * receipt, one cooldown), so a flat spread of the top-level patch object would
 * silently discard every earlier nested row queued on the same builder/impact.
 * Undefined nested values are preserved — they carry removal semantics for the
 * resolver's mergeRecordWithRemovals. */
export function mergeHeyaCulturePatch(
  existing: Partial<HeyaCultureState> | undefined,
  patch: Partial<HeyaCultureState>
): Partial<HeyaCultureState> {
  if (!existing) return patch;
  const merged: Partial<HeyaCultureState> = { ...existing, ...patch };
  for (const key of [
    "payments",
    "knowledge",
    "scheduledActions",
    "activeEffects",
    "receipts",
    "readings",
    "cooldowns",
    "interactionFamiliarity",
  ] as const) {
    if (existing[key] || patch[key])
      merged[key] = { ...(existing[key] ?? {}), ...(patch[key] ?? {}) } as never;
  }
  return merged;
}

/**
 * Create a new ImpactBuilder with the specified source.
 */
export function createImpactBuilder(source: string): ImpactBuilder {
  return new ImpactBuilder(source);
}

/**
 * Returns a view of `world` with the builder's already-queued `worldFields`
 * applied — the read-current-then-write base for producers that snapshot an
 * absolute world field (`records`, `myosekiMarket`, `bloodlineRegistry`, ...).
 *
 * `updateWorldField` stores complete snapshots and `merge` is last-wins per
 * field, so a producer that snapshots `world.X` must compose on the value
 * already queued on the builder — otherwise its write silently drops every
 * earlier same-batch write to `X` (S1 class bugs).
 *
 * Only `worldFields` are reflected (they are complete absolute snapshots);
 * queued entity/collection writes are NOT visible through this view. For
 * full progressive resolution use `resolveImpacts(world, [builder.build()])`.
 */
export function worldWithQueuedFields(world: WorldState, builder: ImpactBuilder): WorldState {
  const built = builder.build();
  const queued = built.worldFields;
  let out = queued ? ({ ...world, ...queued } as WorldState) : world;
  // Segment channels must fold into the nested substructures or downstream
  // read-modify-write producers compose on stale state — the same hole as
  // the flat worldFields era, one level down. Copy-on-write: never mutate
  // the input world's nested objects.
  if (built.recruitmentUpdates) {
    out = { ...out, recruitment: { ...out.recruitment, ...built.recruitmentUpdates } };
  }
  if (built.economyUpdates) {
    out = { ...out, economy: { ...out.economy, ...built.economyUpdates } };
  }
  if (built.historyUpdates) {
    out = { ...out, history: { ...out.history, ...built.historyUpdates } };
  }
  if (built.trainingUpdates) {
    out = { ...out, training: { ...(out.training ?? {}), ...built.trainingUpdates } };
  }
  if (built.competitionUpdates) {
    out = { ...out, competition: { ...(out.competition ?? {}), ...built.competitionUpdates } };
  }
  if (built.decisionsUpdates) {
    out = { ...out, decisions: { ...(out.decisions ?? {}), ...built.decisionsUpdates } };
  }
  if (built.narrativeUpdates) {
    out = {
      ...out,
      narrative: {
        ...(out.narrative ?? {}),
        ...built.narrativeUpdates,
      } as import("@/engine/types/world").NarrativeState,
    };
  }
  if (built.runtimeUpdates) {
    out = { ...out, runtime: { ...out.runtime, ...built.runtimeUpdates } };
  }
  return out;
}

/**
 * Convenience function to create a simple heya update impact.
 */
export function updateHeyaImpact(id: string, update: DeepPartial<Heya>, source: string): StateImpact {
  return createImpactBuilder(source).updateHeya(id, update).build();
}

/**
 * Convenience function to create a simple rikishi update impact.
 */
export function updateRikishiImpact(
  id: string,
  update: DeepPartial<Rikishi>,
  source: string
): StateImpact {
  return createImpactBuilder(source).updateRikishi(id, update).build();
}

/**
 * Convenience function to create a retirement impact.
 * Supports both signatures:
 *   retireRikishiImpact(id, source)
 *   retireRikishiImpact(id, year, reason, source)
 */
export function retireRikishiImpact(id: string, source: string): StateImpact;
export function retireRikishiImpact(
  id: string,
  year: number,
  reason: string,
  source: string
): StateImpact;
export function retireRikishiImpact(
  id: string,
  arg2: string | number,
  arg3?: string,
  arg4?: string
): StateImpact {
  if (typeof arg2 === "number") {
    return createImpactBuilder(arg4 ?? "retireRikishi")
      .retireRikishi(id, arg2, arg3 ?? "")
      .build();
  }
  return createImpactBuilder(arg2).retireRikishi(id).build();
}

/**
 * Convenience function to create an event logging impact.
 */
export function logEventImpact(
  type: EngineEventType,
  category: EventCategory,
  data: NarrativeContext,
  source: string,
  options?: {
    heyaId?: Id;
    rikishiId?: Id;
    importance?: EventImportance;
  }
): StateImpact {
  return createImpactBuilder(source).logEvent(type, category, data, options).build();
}

/**
 * Convenience function to create a world field update impact.
 */
export function updateWorldFieldImpact<K extends keyof WritableWorldFields>(
  field: K,
  value: WorldState[K],
  source: string
): StateImpact {
  return createImpactBuilder(source).updateWorldField(field, value).build();
}
