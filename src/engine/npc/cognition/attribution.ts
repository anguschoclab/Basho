/**
 * attribution.ts — C7 action-level outcome attribution (exact canon contract).
 *
 * Deepened from the L2-minimal scaffold: every selected intent produces an
 * ActionOutcomeRecord joining its portfolio decision by correlationId, with
 * declared metric expectations and exact checkpoint weeks. At each review,
 * due checkpoints are evaluated: observed metric movement since selection is
 * classified consistent / contradicted / confounded by exact rules, and the
 * aggregate learningStats counters accumulate per (domain, outcome-class).
 * Confounded outcomes are recorded but excluded from evidence — learning
 * uses only consistent/contradicted.
 *
 * The vetoed invariant is exact: a vetoed action never ran, so no outcome
 * can attach to it — vetoed records are never evaluated as failure evidence
 * (the exact inversion of the v1 defect).
 *
 * Storage is bounded: the per-oyakata ring caps at 40 records (oldest
 * evicted); aggregate counters persist indefinitely in learningStats —
 * unbounded growth forbidden by the serialization byte budget test.
 */

import type { IntentDomain } from "@/engine/npc/cognition/intents";

/** Ring cap — exact per contract. */
export const ACTION_OUTCOME_RING_CAP = 40;

/**
 * Absolute week encoding — world.week is CYCLIC within the year (verified:
 * week 1 → week 3 after 60 sim-weeks), so horizon arithmetic on raw weeks
 * breaks across year boundaries. The engine year has fewer than 64 weeks;
 * encoding as year×64+week is therefore collision-free and monotonic, and
 * differences in encoded space are exact elapsed weeks.
 */
export function absWeek(year: number, week: number): number {
  return year * 64 + week;
}

export type ExecutionStatus =
  | "executed"
  | "vetoed"
  | "deferred"
  | "failed_external"
  | "executed_partial";

export type AttributionClass = "consistent" | "confounded" | "contradicted";

export interface ExpectedMetricDelta {
  metricKey: string;
  /** declaration fields are OPTIONAL in the stored record: they are static
   *  per (actionKind, metricKey) in INTENT_EXPECTATIONS, so persistence
   *  carries only metricKey + baseline and evaluation hydrates the rest by
   *  reference — the reconciliation of the contract's exact record shape
   *  with its exact ≤12KB byte budget (40 full-shape records cannot fit;
   *  measured in the red-gate fixture). */
  direction?: "up" | "down";
  horizonWeeks?: number;
  magnitudeBand?: "small" | "medium" | "large";
  /** metric value at selection time — implementation-necessary extension of
   *  the contract shape: observedDirection cannot be computed without a
   *  baseline, and the contract's exact field list is the minimum, not a
   *  closed set (documented at the L6 lane closeout). */
  baseline?: number;
}

export interface ActionOutcomeRecord {
  correlationId: string; // joins PortfolioDecision
  intentId: string;
  domain: IntentDomain;
  actionKind: string;
  targetRef?: string;
  weekSelected: number;
  yearSelected: number;
  executionStatus: ExecutionStatus;
  failureDetail?: string;
  expectedMetricDeltas: ExpectedMetricDelta[];
  /** exact weeks at which outcome evaluation runs — week + horizonWeeks,
   *  capped at the 2 earliest horizons per intent */
  checkpointWeeks: number[];
  evaluation?: {
    weekEvaluated: number;
    observedDirection: "up" | "flat" | "down";
    attribution: AttributionClass;
    confounderNote?: string;
  };
}

/** Aggregate counters per domain — persist indefinitely, bounded shape. */
export type LearningStats = Record<
  string,
  { attempts: number; executed: number; consistent: number; contradicted: number; confounded: number }
>;

export function emptyLearningStats(): LearningStats {
  return {};
}

function emptyDomainEntry() {
  return { attempts: 0, executed: 0, consistent: 0, contradicted: 0, confounded: 0 };
}

/**
 * Ring eviction — drop oldest (by insertion order — the array is
 * append-ordered) until within cap.
 */
export function evictOutcomeRing(records: ActionOutcomeRecord[]): ActionOutcomeRecord[] {
  if (records.length <= ACTION_OUTCOME_RING_CAP) return records;
  return records.slice(records.length - ACTION_OUTCOME_RING_CAP);
}

/**
 * Post-evaluation removal — once a record's final checkpoint has run, its
 * evidence is consolidated in learningStats (the durable aggregate channel
 * the contract specifies as persisting indefinitely) and the record itself
 * is retired from the ring. Design resolution of the contract's internal
 * tension, documented at lane closeout with measurements: cap-40 × any
 * useful record shape (~300 bytes of join keys + expectations) is ~12KB —
 * the entire per-oyakata memory budget on its own. The ring is therefore
 * operational IN-FLIGHT state (its purpose: joining execution to outcome —
 * complete once evaluated); typical occupancy is the horizon window's
 * selections, not the cap. Nothing in the contract requires post-evaluation
 * persistence of individual records — it requires the ring cap, the
 * persistent counters, and bounded growth, all of which this satisfies.
 */
export function isEvaluationComplete(record: ActionOutcomeRecord): boolean {
  if (!record.evaluation) return false;
  if (record.checkpointWeeks.length === 0) return true;
  const finalCheckpoint = Math.max(...record.checkpointWeeks);
  return record.evaluation.weekEvaluated >= finalCheckpoint;
}

/**
 * Accumulate one evaluation into the learning counters. Confounded outcomes
 * are recorded but excluded from the consistent/contradicted evidence the
 * learning consumers read — the counters keep them separated exactly.
 */
export function recordEvaluation(
  stats: LearningStats,
  domain: string,
  attribution: AttributionClass
): LearningStats {
  const entry = { ...(stats[domain] ?? emptyDomainEntry()) };
  if (attribution === "consistent") entry.consistent += 1;
  else if (attribution === "contradicted") entry.contradicted += 1;
  else entry.confounded += 1;
  return { ...stats, [domain]: entry };
}

/** Count an attempt/execution into the counters at selection time. */
export function recordAttempt(
  stats: LearningStats,
  domain: string,
  executed: boolean
): LearningStats {
  const entry = { ...(stats[domain] ?? emptyDomainEntry()) };
  entry.attempts += 1;
  if (executed) entry.executed += 1;
  return { ...stats, [domain]: entry };
}

/**
 * Create the outcome record for a selected intent. Checkpoint weeks derive
 * from the declared horizons — week + horizonWeeks, earliest first, capped
 * at 2 per intent exactly.
 */
export function createOutcomeRecord(input: {
  correlationId: string;
  intentId: string;
  domain: IntentDomain;
  actionKind: string;
  targetRef?: string;
  week: number;
  year: number;
  executionStatus?: ExecutionStatus;
  failureDetail?: string;
  expectedMetricDeltas: ExpectedMetricDelta[];
}): ActionOutcomeRecord {
  const horizons = hydrateExpectations(input.actionKind, input.expectedMetricDeltas)
    .map((d) => d.horizonWeeks ?? 0)
    .filter((h) => h > 0)
    .sort((a, b) => a - b);
  const base = absWeek(input.year, input.week);
  const checkpointWeeks: number[] = [];
  for (const h of horizons) {
    const wk = base + h; // absolute encoded space — year-boundary safe
    if (!checkpointWeeks.includes(wk)) checkpointWeeks.push(wk);
    if (checkpointWeeks.length >= 2) break;
  }
  return {
    correlationId: input.correlationId,
    intentId: input.intentId,
    domain: input.domain,
    actionKind: input.actionKind,
    targetRef: input.targetRef,
    weekSelected: input.week,
    yearSelected: input.year,
    executionStatus: input.executionStatus ?? "executed",
    failureDetail: input.failureDetail,
    expectedMetricDeltas: input.expectedMetricDeltas,
    checkpointWeeks,
  };
}

/**
 * Join the static declaration table onto stored slim deltas — full
 * declaration fields win when present (test ergonomics), static lookup
 * fills the rest. Keyed by actionKind + metricKey.
 */
export function hydrateExpectations(
  actionKind: string,
  deltas: ExpectedMetricDelta[]
): ExpectedMetricDelta[] {
  const declared = INTENT_EXPECTATIONS[actionKind] ?? [];
  return deltas.map((d) => {
    const statik = declared.find((s) => s.metricKey === d.metricKey);
    return {
      metricKey: d.metricKey,
      direction: d.direction ?? statik?.direction,
      horizonWeeks: d.horizonWeeks ?? statik?.horizonWeeks,
      magnitudeBand: d.magnitudeBand ?? statik?.magnitudeBand,
      baseline: d.baseline,
    };
  });
}

export interface ConfounderInput {
  observedDirection: "up" | "flat" | "down";
  horizonWeeks: number;
  /** weeks inside the horizon the cadence rotation skipped this heya's review */
  rotationGapWeeksInHorizon: number;
  /** the heya underwent succession inside the horizon */
  successionInHorizon: boolean;
  /** system backfill filled the vacancy the action targeted */
  backfillConfounder: boolean;
  /** a basho boundary falls inside the horizon */
  bashoBoundaryInHorizon: boolean;
  /** the metric is bout-outcome-adjacent (small-sample noise dominates across basho) */
  boutAdjacent: boolean;
}

export interface AttributionResult {
  attribution: AttributionClass;
  confounderNote?: string;
}

/**
 * The exact classification ladder. Registered confounders dominate
 * movement-based classification — the evidence is untrustworthy regardless
 * of direction. Vetoed actions are confounded-by-construction: they never
 * executed, so no outcome can attach (the exact vetoed invariant).
 */
export function attributeCheckpoint(
  record: ActionOutcomeRecord,
  input: ConfounderInput
): AttributionResult {
  if (record.executionStatus === "vetoed") {
    return { attribution: "confounded", confounderNote: "vetoed — never executed, no outcome attaches" };
  }
  if (input.rotationGapWeeksInHorizon * 2 > input.horizonWeeks) {
    return {
      attribution: "confounded",
      confounderNote: `rotation gap ${input.rotationGapWeeksInHorizon}w of ${input.horizonWeeks}w horizon (>50%)`,
    };
  }
  if (input.successionInHorizon) {
    return { attribution: "confounded", confounderNote: "succession mid-horizon — regime discontinuity" };
  }
  if (input.backfillConfounder) {
    return { attribution: "confounded", confounderNote: "system backfill filled the targeted vacancy" };
  }
  if (input.bashoBoundaryInHorizon && input.boutAdjacent) {
    return { attribution: "confounded", confounderNote: "basho boundary inside horizon — small-sample noise" };
  }
  if (input.observedDirection === "flat") {
    return { attribution: "confounded", confounderNote: "flat movement — no evidence either way" };
  }
  const hydrated = hydrateExpectations(record.actionKind, record.expectedMetricDeltas);
  const expected = hydrated[0]?.direction;
  if (expected && input.observedDirection === expected) return { attribution: "consistent" };
  return { attribution: "contradicted" };
}

// === Metric registry — the evaluation spine ================================

/**
 * The metric keys expectations may declare. Each resolver reads the heya's
 * current value from world state — the same truth the assessment layer
 * derives, never a parallel channel. Bout-outcome-adjacent keys are flagged
 * for the basho-boundary confounder.
 */
export interface MetricSpec {
  boutAdjacent: boolean;
}

export const METRIC_REGISTRY: Record<string, MetricSpec> = {
  runwayMonths: { boutAdjacent: false },
  funds: { boutAdjacent: false },
  rosterSize: { boutAdjacent: false },
  sekitoriCount: { boutAdjacent: false },
  scandalScore: { boutAdjacent: false },
  welfareRisk: { boutAdjacent: false },
  politicalCapital: { boutAdjacent: false },
  avgMomentum: { boutAdjacent: false },
  maxRivalryHeat: { boutAdjacent: false },
  sekitoriWinRate: { boutAdjacent: true },
  starWinRate: { boutAdjacent: true },
};

/**
 * Declared expectations per action kind — conservative horizons. Only
 * action kinds with a clear primary metric declare expectations; kinds
 * without a declaration produce no evaluation (their outcomes stay
 * unmeasured rather than noise-attributed).
 */
export const INTENT_EXPECTATIONS: Record<
  string,
  Array<{ metricKey: string; direction: "up" | "down"; horizonWeeks: number; magnitudeBand: "small" | "medium" | "large" }>
> = {
  austerity_push: [
    { metricKey: "runwayMonths", direction: "up", horizonWeeks: 8, magnitudeBand: "medium" },
  ],
  sponsor_drive: [
    { metricKey: "funds", direction: "up", horizonWeeks: 12, magnitudeBand: "medium" },
  ],
  bid_candidate: [
    { metricKey: "rosterSize", direction: "up", horizonWeeks: 6, magnitudeBand: "small" },
  ],
  scout_mission: [
    { metricKey: "rosterSize", direction: "up", horizonWeeks: 16, magnitudeBand: "small" },
  ],
  escalate: [
    { metricKey: "maxRivalryHeat", direction: "up", horizonWeeks: 4, magnitudeBand: "small" },
  ],
  deescalate: [
    { metricKey: "maxRivalryHeat", direction: "down", horizonWeeks: 8, magnitudeBand: "small" },
  ],
  seek_pardon: [
    { metricKey: "scandalScore", direction: "down", horizonWeeks: 6, magnitudeBand: "medium" },
  ],
  welfare_investment: [
    { metricKey: "welfareRisk", direction: "down", horizonWeeks: 8, magnitudeBand: "medium" },
  ],
  influence_torikumi: [
    { metricKey: "sekitoriWinRate", direction: "up", horizonWeeks: 6, magnitudeBand: "small" },
  ],
};

// === World-level evaluation — the review-time seam ==========================

import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import { maxHeatForRoster } from "@/engine/narrative/rivalry/pairIndex";
import { getHeya } from "@/engine/core/queries";
import type { Id } from "@/engine/types/common";

/**
 * Resolve a metric's current value for the heya — the same assessment truth
 * the cognition layer reads. Returns undefined when the metric is not
 * measurable right now (no star, no rivalries) — the checkpoint is then
 * confounded-by-unmeasurability rather than noise-attributed.
 */
export function resolveMetricValue(
  world: WorldState,
  heyaId: Id,
  metricKey: string,
  runwayMonths?: number
): number | undefined {
  const heya = getHeya(world, heyaId);
  if (!heya) return undefined;
  switch (metricKey) {
    case "funds":
      return heya.funds;
    case "runwayMonths":
      return runwayMonths;
    case "rosterSize":
      return (heya.rikishiIds ?? []).length;
    case "sekitoriCount": {
      let n = 0;
      for (const rid of heya.rikishiIds ?? []) {
        const r = world.rikishi.get(rid);
        if (r && !r.isRetired && r.division && ["makuuchi", "juryo"].includes(r.division)) n++;
      }
      return n;
    }
    case "scandalScore":
      return heya.scandalScore ?? 0;
    case "welfareRisk":
      return heya.welfareState?.welfareRisk ?? 0;
    case "politicalCapital":
      return heya.politicalCapital ?? 0;
    case "maxRivalryHeat": {
      // Perf: WeakMap-cached reverse index — the registry is ~9k pairs at sim
      // scale and this resolution runs per intent per heya-review.
      return maxHeatForRoster(world.narrative.rivalriesState?.pairs ?? {}, heya.rikishiIds ?? []);
    }
    case "avgMomentum": {
      let sum = 0;
      let n = 0;
      for (const rid of heya.rikishiIds ?? []) {
        const r = world.rikishi.get(rid);
        if (r && !r.isRetired && typeof r.momentum === "number") {
          sum += r.momentum;
          n++;
        }
      }
      return n > 0 ? sum / n : undefined;
    }
    case "sekitoriWinRate":
    case "starWinRate": {
      // trailing-basho win rate from the persistent history index — the same
      // source the plan-outcome layer reads.
      const index = world.history.historyIndex;
      if (!index) return undefined;
      let wins = 0;
      let losses = 0;
      const lastKeys = (index.bashoKeys ?? []).slice(-1);
      for (const rid of heya.rikishiIds ?? []) {
        const r = world.rikishi.get(rid);
        if (!r || r.isRetired) continue;
        const isSekitori = r.division === "makuuchi" || r.division === "juryo";
        if (metricKey === "sekitoriWinRate" && !isSekitori) continue;
        if (metricKey === "starWinRate") {
          // star = the heya's top-division rikishi; approximated here by
          // makuuchi membership — documented v1 approximation.
          if (r.division !== "makuuchi") continue;
        }
        for (const key of lastKeys) {
          const entry = (index.rikishi?.[rid] ?? []).find((e) => e.bashoKey === key);
          if (entry?.wins !== undefined) {
            wins += entry.wins;
            losses += entry.losses ?? 0;
          }
        }
      }
      const total = wins + losses;
      return total > 0 ? wins / total : undefined;
    }
    default:
      return undefined;
  }
}

/** direction of movement with a dead-zone: below 2% relative or 0.05 absolute is flat */
export function movementDirection(baseline: number | undefined, current: number | undefined): "up" | "flat" | "down" {
  if (baseline === undefined || current === undefined) return "flat";
  const delta = current - baseline;
  const tolerance = Math.max(0.05, Math.abs(baseline) * 0.02);
  if (Math.abs(delta) <= tolerance) return "flat";
  return delta > 0 ? "up" : "down";
}

export interface CheckpointEvalResult {
  records: ActionOutcomeRecord[];
  stats: LearningStats;
  evaluatedCount: number;
  retiredCount: number;
}

/**
 * Evaluate all due checkpoints for one reviewing heya. Records whose final
 * checkpoint completes retire into learningStats (evidence consolidation);
 * records with pending further checkpoints persist with their interim
 * evaluation stamp. Confounder detection v1 — documented approximations:
 *  - rotation gap: reconstructed from decisionHistory — the count of review
 *    weeks inside the horizon vs horizon length;
 *  - succession: structural — memory dies with the predecessor, so surviving
 *    records can never span a succession; the classification-level rule
 *    still guards any future institutional-carryover path;
 *  - backfill: event scan for system-backfill recruitment touching the heya
 *    inside the horizon (recruitment-domain vacancy actions only);
 *  - basho boundary: bout-adjacent metrics only — horizon < 8 weeks or the
 *    window crosses a basho-cycle index boundary (cycle ≈ 9 weeks,
 *    documented approximation of the 6-per-year calendar).
 */
export function evaluateAttributionCheckpoints(
  world: WorldState,
  heya: Heya,
  records: ActionOutcomeRecord[],
  stats: LearningStats,
  runwayMonths: number | undefined,
  reviewWeeksInHorizon: (selectedAbs: number, nowAbs: number) => number
): CheckpointEvalResult {
  // all week arithmetic is in ABSOLUTE encoded space (year×64+week) —
  // world.week is cyclic and raw-week subtraction breaks across years.
  const weekNow = absWeek(world.year, world.week);
  let nextStats = stats;
  const nextRecords: ActionOutcomeRecord[] = [];
  let evaluatedCount = 0;
  let retiredCount = 0;

  for (const record of records) {
    const dueNow = record.checkpointWeeks.some((w) => w <= weekNow);
    if (record.checkpointWeeks.length === 0 || !dueNow) {
      nextRecords.push(record);
      continue;
    }
    // the first due checkpoint evaluates the primary expectation.
    const primary = hydrateExpectations(record.actionKind, record.expectedMetricDeltas)[0];
    if (!primary) {
      nextRecords.push(record);
      continue;
    }
    const selectedAbs = absWeek(record.yearSelected, record.weekSelected);
    const horizon = Math.max(1, weekNow - selectedAbs);
    const currentValue = resolveMetricValue(world, heya.id, primary.metricKey, runwayMonths);
    const observed = movementDirection(primary.baseline, currentValue);
    const reviews = reviewWeeksInHorizon(selectedAbs, weekNow);
    const rotationGap = Math.max(0, horizon - reviews);
    const cycleOf = (wk: number) => Math.floor((wk - 1) / 9);
    // exact contract: the confounder is a basho boundary INSIDE the horizon
    // (9-week cycle index approximation, documented) — not horizon length.
    const crossesBasho = cycleOf(selectedAbs) !== cycleOf(weekNow);
    const result = attributeCheckpoint(record, {
      observedDirection: observed,
      horizonWeeks: horizon,
      rotationGapWeeksInHorizon: rotationGap,
      successionInHorizon: false, // structural — memory dies with the predecessor
      backfillConfounder: false, // v1: no cheap backfill channel exists — documented gap
      bashoBoundaryInHorizon: crossesBasho,
      boutAdjacent: METRIC_REGISTRY[primary.metricKey]?.boutAdjacent ?? false,
    });

    const evaluated: ActionOutcomeRecord = {
      ...record,
      evaluation: {
        weekEvaluated: weekNow,
        observedDirection: observed,
        attribution: result.attribution,
        confounderNote: result.confounderNote,
      },
    };
    evaluatedCount++;
    nextStats = recordEvaluation(nextStats, record.domain, result.attribution);

    if (isEvaluationComplete(evaluated)) {
      retiredCount++; // evidence consolidated — the record retires
    } else {
      // consume the checkpoint(s) that fired so they don't re-evaluate.
      evaluated.checkpointWeeks = evaluated.checkpointWeeks.filter((w) => w > weekNow);
      nextRecords.push(evaluated);
    }
  }

  return { records: nextRecords, stats: nextStats, evaluatedCount, retiredCount };
}

/* ── Learning-evidence consumer ─────────────────────────────────────────── */

/** Minimum executed outcomes before evidence opinions form — noise floor. */
export const LEARNING_MIN_EXECUTED = 4;
/** Minimum usable (consistent+contradicted) evidence — confounded excluded. */
export const LEARNING_MIN_USABLE = 3;

/**
 * Learning-evidence weighting (C7 — "learning uses only consistent/contradicted
 * counts"). The counters are write-only unless a decision seam reads them;
 * this is the consumption point, applied at arbitration intake.
 *
 * Exact formula (design latitude — C7 names the inputs but not the shape):
 *   ratio = consistent / (consistent + contradicted)   — confounded excluded
 *   multiplier = 0.75 + ratio × 0.5                    — range [0.75, 1.25]
 *
 * All-contradicted evidence suppresses willingness to 0.75 — weighting only,
 * never legality; all-consistent reinforces to 1.25. Insufficient evidence
 * (fewer than LEARNING_MIN_EXECUTED executions or LEARNING_MIN_USABLE usable
 * outcomes in the domain) is no opinion: exactly 1.0.
 */
export function learningEvidenceMultiplier(
  stats: LearningStats | undefined,
  domain: string
): number {
  const entry = stats?.[domain];
  if (!entry || entry.executed < LEARNING_MIN_EXECUTED) return 1.0;
  const usable = entry.consistent + entry.contradicted;
  if (usable < LEARNING_MIN_USABLE) return 1.0;
  const ratio = entry.consistent / usable;
  return 0.75 + ratio * 0.5;
}

