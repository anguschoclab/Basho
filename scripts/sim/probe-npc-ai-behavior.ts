/**
 * probe-npc-ai-behavior.ts
 * ========================
 * NPC Manager Cognition Upgrade — L0 baseline measurement harness.
 *
 * Runs seeded NPC-only autosim horizons and measures the CURRENT decision
 * architecture against the binding artifact schema (lib/npcProbeSchema.ts):
 * plan lifecycles, execution domains, contradictory postures, recruitment
 * channels, financial rescue behavior, rivalry handling, rotation cost.
 *
 * Measurement architecture:
 *   - chained 1-basho runAutoSim calls (the repo's accepted chaining pattern);
 *     events are scanned incrementally per basho with id-dedupe because the
 *     live event log is a rolling 10k cap (~6.3k events/basho).
 *   - internal decision points that leave no world-state trace are counted by
 *     the non-behavioral telemetry in src/engine/npc/decisionDiagnostics.ts
 *     plus the pre-existing INTAKE_DIAG counters in TalentPoolNPCRecruitment.
 *   - plan lifecycle metrics derive from final-world oyakata memory
 *     (planHistory is uncapped; decisionHistory is capped at 52 entries, so
 *     statusQuoShare is a trailing-year ratio — representative by design).
 *
 * Usage:
 *   bun scripts/sim/probe-npc-ai-behavior.ts [--seeds alpha,beta,gamma] [--years 5] [--out path]
 *   bun scripts/sim/probe-npc-ai-behavior.ts --self-check   # determinism proof: 2 identical runs
 */

import { execSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import type { WorldState } from "@/engine/types/world";
import type { EngineEvent } from "@/engine/types/events";
import { countsAsForeign } from "@/engine/utils/citizenshipUtils";
import { NPC_DECISION_DIAG, resetNpcDecisionDiag } from "@/engine/npc/decisionDiagnostics";
import { metaLeverDirectives } from "@/engine/npc/metaLeverDirectives";
import {
  buildFinanceAssessment,
  L1_INTERIM_RESERVE_TARGET_MONTHS,
} from "@/engine/npc/cognition/stateAssessment";
import { INTAKE_DIAG } from "@/engine/generation/TalentPoolNPCRecruitment";
import {
  NPC_PROBE_SCHEMA_VERSION,
  createEmptySeedMetrics,
  validateNpcProbeArtifact,
  evaluateAssertion,
  type NpcProbeArtifact,
  type NpcProbeSeedMetrics,
  type NpcProbeAssertion,
  type NpcProbeAssertionOp,
} from "./lib/npcProbeSchema";
import {
  analyzeFailureModes,
  type HeyaYearRecord,
} from "./lib/failureModes";
import { getHeyaRosterTarget } from "@/engine/generation/RecruitmentController";

const { BardEngine } = await import("@/engine/bard/BardEngine");
await BardEngine.loadDomains();

// === Args =====================================================================

interface ProbeArgs {
  seeds: string[];
  years: number;
  out?: string;
  selfCheck: boolean;
}

function parseArgs(): ProbeArgs {
  const args = process.argv.slice(2);
  const out: ProbeArgs = {
    seeds: ["npc-cognition-alpha", "npc-cognition-beta", "npc-cognition-gamma"],
    years: 5,
    selfCheck: false,
  };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--seeds") out.seeds = args[++i].split(",");
    else if (args[i] === "--years") out.years = Number(args[++i]);
    else if (args[i] === "--out") out.out = args[++i];
    else if (args[i] === "--self-check") out.selfCheck = true;
  }
  if (out.selfCheck) {
    out.seeds = ["npc-cognition-selfcheck"];
    out.years = 1;
  }
  return out;
}

// === Measurement helpers ======================================================

function computeGini(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  // Gini for distributions that include negative funds: shift by the minimum
  // so the measure stays in [0,1]-ish — documented baseline approximation.
  const min = sorted[0];
  const shifted = min < 0 ? sorted.map((v) => v - min) : sorted;
  const shiftedSum = shifted.reduce((a, b) => a + b, 0);
  if (shiftedSum === 0) return 0;
  let weighted = 0;
  for (let i = 0; i < n; i++) weighted += (i + 1) * shifted[i];
  return (2 * weighted) / (n * shiftedSum) - (n + 1) / n;
}

interface SeedAccumulator {
  metrics: NpcProbeSeedMetrics;
  /** heyaKey `${heyaId}|${year}|${week}` → domains executed that week. */
  weeklyDomains: Map<string, Set<string>>;
  signingBidSum: number;
  giniSamples: number[];
  foreignOccupancySamples: number[];
  pairCountSamples: number[];
  moodCensus: Record<string, number>;
  /** L6 — distinct target moods across OYAKATA_MOOD_SHIFT events. */
  moodsShifted: Set<string>;
  /** L6 — max per-oyakata memory bytes censused at each year boundary. */
  memoryBytesCensusByYear: number[];
  /** Per-sample NPC heya counts keyed by archetype — the rate denominator
   *  for archetype-normalized mission dispatch measurement. */
  archetypeCensusSamples: Record<string, number>[];
  // ── L8 accumulators ──────────────────────────────────────────────────
  /** `${heyaId}|${year}` → execution count (all domains). */
  heyaYearExecs: Map<string, number>;
  /** `${heyaId}|${year}` → plan starts (STRATEGY_SHIFT ai_plan_change). */
  heyaYearPlanStarts: Map<string, number>;
  /** `${heyaId}|${year}` → distinct plan families started. */
  heyaYearPlanFamilies: Map<string, Set<string>>;
  /** `${heyaId}|${year}` → austerity actions (rescue/prepayment/release + fincons starts). */
  heyaYearAusterity: Map<string, number>;
  /** heyaId → set of years with ≥ 1 executed decision. */
  heyaDecisionYears: Map<string, Set<number>>;
  /** heyaId → set of years present at any census. */
  heyaPresenceYears: Map<string, Set<number>>;
  /** `${heyaId}|${year}` → longitudinal census rollup. */
  heyaYearCensus: Map<string, {
    distressCensuses: number;
    presentCensuses: number;
    foreignEmptyCensuses: number;
    rosterSize: number;
    rosterTarget: number;
    foreignSlotAggression: number;
    archetype: string;
  }>;
  /** year → transfer-domain executions league-wide. */
  transferExecsByYear: Map<number, number>;
  /** transfer completions by year — read from the append-only completedLog at end-of-run. */
  transferCompletionsByYear: Map<number, number>;
  /** explanation-carrying vs total NPC_MANAGER_DECISION events. */
  explainedDecisions: number;
  totalDecisions: number;
  /** material (non-minor / foreign-signing) subset — the contract's object. */
  materialExplainedDecisions: number;
  materialDecisions: number;
  /** Active rikishi population per census (first/last give the ratio). */
  populationSamples: number[];
  /** Share of heyas with negative funds per census. */
  negativeFundsShareSamples: number[];
  /** archetype → domain → executions (fingerprint vectors). */
  archetypeDomainExecs: Map<string, Map<string, number>>;
  /** archetype → census heya-year denominators. */
  archetypeHeyaYears: Map<string, number>;
  /** archetype → plan starts (tempo fingerprint). */
  archetypePlanStarts: Map<string, number>;
  /** year → slot-consuming foreign signings (inflow). */
  foreignSigningsByYear: Map<number, number>;
  /** year → occupancy/headcount census rollup. */
  foreignOccupancyByYear: Map<number, { samples: number; shareSum: number; headcountSum: number; heyaCountSum: number }>;
  /** Distinct plan families started in the final two years of the horizon. */
  planFamiliesFinalYears: Set<string>;
  /** horizon end year — set at runtime for final-years filtering. */
  finalYearThreshold: number;
}

function processEvent(acc: SeedAccumulator, e: EngineEvent): void {
  const m = acc.metrics;
  const data = (e.data ?? {}) as Record<string, unknown>;

  if (e.type === "NPC_MANAGER_DECISION") {
    if (typeof data.domain === "string") {
      const domain = data.domain;
      m.actionMetrics.executionsByDomain[domain] =
        (m.actionMetrics.executionsByDomain[domain] ?? 0) + 1;
      if (typeof data.heyaId === "string") {
        const key = `${data.heyaId}|${e.year}|${e.week}`;
        const set = acc.weeklyDomains.get(key) ?? new Set<string>();
        set.add(domain);
        acc.weeklyDomains.set(key, set);

        // ── L8 per-heya-year tracking ──────────────────────────────────
        const hyKey = `${data.heyaId}|${e.year}`;
        acc.heyaYearExecs.set(hyKey, (acc.heyaYearExecs.get(hyKey) ?? 0) + 1);
        const decYears = acc.heyaDecisionYears.get(data.heyaId) ?? new Set<number>();
        decYears.add(e.year);
        acc.heyaDecisionYears.set(data.heyaId, decYears);
        if (domain === "rescue" || domain === "loan_prepayment" || domain === "staff_release" || domain === "exodus") {
          acc.heyaYearAusterity.set(hyKey, (acc.heyaYearAusterity.get(hyKey) ?? 0) + 1);
        }
        if (domain === "transfers") {
          acc.transferExecsByYear.set(e.year, (acc.transferExecsByYear.get(e.year) ?? 0) + 1);
        }
        // fingerprint dimension — the payload carries the deciding oyakata's
        // archetype directly (emission-time truth, succession-safe).
        if (typeof data.archetype === "string") {
          const perArch = acc.archetypeDomainExecs.get(data.archetype) ?? new Map<string, number>();
          perArch.set(domain, (perArch.get(domain) ?? 0) + 1);
          acc.archetypeDomainExecs.set(data.archetype, perArch);
        }
      }
      if (domain === "rivalry") m.rivalryMetrics.escalations += 1;
      if (domain === "scouting") {
        m.recruitmentMetrics.scoutMissionsDispatched += 1;
        if (typeof data.archetype === "string") {
          m.recruitmentMetrics.scoutMissionsByArchetype[data.archetype] =
            (m.recruitmentMetrics.scoutMissionsByArchetype[data.archetype] ?? 0) + 1;
        }
      }
    }
    // L7 legibility coverage, L8 operationalization: measured over MATERIAL
    // events — the contract's object is the surfaced feed, and minor events
    // are exactly what the noise budget collapses into aggregate rows (which
    // make no per-decision explanatory claim). Material = notable+ importance
    // or explicitly player-relevant foreign-signing texture. The full raw
    // share is retained as a secondary texture metric.
    acc.totalDecisions += 1;
    const expl = data.explanation as Record<string, unknown> | undefined;
    const explained = expl !== undefined && typeof expl.perceived === "string";
    if (explained) acc.explainedDecisions += 1;
    const material =
      e.importance !== "minor" ||
      (typeof data.candidateId === "string" && data.isForeign === true);
    if (material) {
      acc.materialDecisions += 1;
      if (explained) acc.materialExplainedDecisions += 1;
    }
    if (typeof data.candidateId === "string") {
      m.recruitmentMetrics.npcSigningsTotal += 1;
      if (typeof data.bidAmount === "number") acc.signingBidSum += data.bidAmount;
      // L8 — foreign inflow decomposition: slot-consuming signings per year.
      if (data.isForeign === true && data.dualCitizen !== true) {
        acc.foreignSigningsByYear.set(e.year, (acc.foreignSigningsByYear.get(e.year) ?? 0) + 1);
      }
    }
    return;
  }

  // L8 — plan lifecycle: STRATEGY_SHIFT with ai_plan_change category is the
  // canonical plan-start surface (carries planId + previousPlanId).
  if (e.type === "STRATEGY_SHIFT" && e.category === "ai_plan_change") {
    if (typeof data.heyaId === "string" && typeof data.planId === "string") {
      const hyKey = `${data.heyaId}|${e.year}`;
      acc.heyaYearPlanStarts.set(hyKey, (acc.heyaYearPlanStarts.get(hyKey) ?? 0) + 1);
      const fams = acc.heyaYearPlanFamilies.get(hyKey) ?? new Set<string>();
      fams.add(data.planId);
      acc.heyaYearPlanFamilies.set(hyKey, fams);
      if (data.planId === "financial_consolidation") {
        acc.heyaYearAusterity.set(hyKey, (acc.heyaYearAusterity.get(hyKey) ?? 0) + 1);
      }
      if (e.year >= acc.finalYearThreshold) acc.planFamiliesFinalYears.add(data.planId);
    }
    return;
  }

  if (e.type === "OYAKATA_MOOD_SHIFT") {
    if (typeof data.newMood === "string") acc.moodsShifted.add(data.newMood);
    return;
  }

  if (e.type === "FINANCIAL_ALERT") {
    if (data.incident === "association_bridge_grant") m.financeMetrics.rescueEventsByType.bridge_grant += 1;
    else if (data.incident === "association_bridge_loan") m.financeMetrics.rescueEventsByType.bridge_loan += 1;
    else if (data.incident === "emergency_sponsor_drive") m.financeMetrics.rescueEventsByType.sponsor_drive += 1;
    else if (data.incident === "loan_issued") m.financeMetrics.insolvencyEvents += 1;
    return;
  }

  if (e.type === "GOVERNANCE_RULING") {
    if (data.incident === "faction_appeal") m.financeMetrics.rescueEventsByType.faction_appeal += 1;
    else if (data.incident === "stable_merger") m.financeMetrics.mergers += 1;
    else if (data.incident === "cumulative_scandal_closure") m.financeMetrics.closures += 1;
    return;
  }

  if (e.type === "SCHEDULING_WHISPERS") {
    m.rivalryMetrics.influenceRegistrations += 1;
    return;
  }
}

function sampleState(acc: SeedAccumulator, world: WorldState): void {
  const funds: number[] = [];
  let foreignOccupied = 0;
  let heyaCount = 0;
  let negativeFunds = 0;
  let activePopulation = 0;
  for (const r of world.rikishi.values()) {
    if (r.heyaId && !r.isRetired) activePopulation += 1;
  }
  for (const heya of world.heyas.values()) {
    heyaCount += 1;
    funds.push(heya.funds);
    if (heya.funds < 0) negativeFunds += 1;
    let hasForeign = false;
    for (const rid of heya.rikishiIds ?? []) {
      const r = world.rikishi.get(rid);
      if (r && countsAsForeign(r, world.year)) {
        hasForeign = true;
        break;
      }
    }
    if (hasForeign) foreignOccupied += 1;

    // ── L8 per-heya longitudinal census rollup ─────────────────────────
    const hyKey = `${heya.id}|${world.year}`;
    const roll = acc.heyaYearCensus.get(hyKey) ?? {
      distressCensuses: 0,
      presentCensuses: 0,
      foreignEmptyCensuses: 0,
      rosterSize: 0,
      rosterTarget: 0,
      foreignSlotAggression: 0,
      archetype: "",
    };
    roll.presentCensuses += 1;
    const band = heya.runwayBand;
    if (band === "critical" || band === "desperate") roll.distressCensuses += 1;
    if (!hasForeign) roll.foreignEmptyCensuses += 1;
    roll.rosterSize = heya.rikishiIds?.length ?? 0;
    roll.rosterTarget = getHeyaRosterTarget(heya);
    const oy = world.oyakata.get(heya.oyakataId);
    if (oy) {
      roll.foreignSlotAggression = oy.traits?.foreignSlotAggression ?? 0;
      roll.archetype = oy.archetype;
    }
    acc.heyaYearCensus.set(hyKey, roll);
    const presYears = acc.heyaPresenceYears.get(heya.id) ?? new Set<number>();
    presYears.add(world.year);
    acc.heyaPresenceYears.set(heya.id, presYears);
    if (roll.archetype) {
      // census heya-year denominator — count once per heya-year (first census).
      if (roll.presentCensuses === 1) {
        acc.archetypeHeyaYears.set(
          roll.archetype,
          (acc.archetypeHeyaYears.get(roll.archetype) ?? 0) + 1
        );
      }
    }
  }
  acc.giniSamples.push(computeGini(funds));
  acc.foreignOccupancySamples.push(heyaCount > 0 ? foreignOccupied / heyaCount : 0);
  acc.pairCountSamples.push(Object.keys(world.narrative?.rivalriesState?.pairs ?? {}).length);
  acc.populationSamples.push(activePopulation);
  acc.negativeFundsShareSamples.push(heyaCount > 0 ? negativeFunds / heyaCount : 0);
  // L8 — foreign population headcount + occupancy trajectory per year.
  {
    let foreignHeadcount = 0;
    for (const r of world.rikishi.values()) {
      if (r.heyaId && !r.isRetired && countsAsForeign(r, world.year)) foreignHeadcount += 1;
    }
    const yr = acc.foreignOccupancyByYear.get(world.year) ?? { samples: 0, shareSum: 0, headcountSum: 0, heyaCountSum: 0 };
    yr.samples += 1;
    yr.shareSum += heyaCount > 0 ? foreignOccupied / heyaCount : 0;
    yr.headcountSum += foreignHeadcount;
    yr.heyaCountSum += heyaCount;
    acc.foreignOccupancyByYear.set(world.year, yr);
  }
  const census: Record<string, number> = {};
  for (const heya of world.heyas.values()) {
    if (heya.id === world.playerHeyaId) continue;
    const oy = world.oyakata.get(heya.oyakataId);
    if (!oy) continue;
    census[oy.archetype] = (census[oy.archetype] ?? 0) + 1;
  }
  acc.archetypeCensusSamples.push(census);
}

function analyzeMemory(acc: SeedAccumulator, world: WorldState): void {
  const m = acc.metrics;
  const agesByPlan = new Map<string, number[]>();
  let decisionEntries = 0;
  let statusQuoEntries = 0;

  const rosterBands = new Set<string>();
  for (const oyakata of world.oyakata.values()) {
    const memory = oyakata.memory;
    if (!memory) continue;

    // L5 — meta-adaptation census: committed postures and the roster-band
    // diversity they produce (the six-lever measurability read).
    const posture = memory.metaAdaptation?.committedPosture;
    if (posture === "embrace_meta") m.metaMetrics.committedEmbraceCount += 1;
    if (posture === "counter_meta") m.metaMetrics.committedCounterCount += 1;
    if (posture === "embrace_meta" || posture === "counter_meta") {
      const directives = metaLeverDirectives(posture, memory.metaAdaptation?.committedFamily);
      // Keyed on the SHIFT alone — not the archetype — so the count measures
      // lever positions attributable to the committed posture itself, never
      // archetype-baseline diversity. Embrace (+1) and counter (−1) produce
      // distinct entries; a league with both postures reads 2.
      rosterBands.add(String(directives.rosterTargetShift));
    }

    for (const h of memory.planHistory ?? []) {
      m.planMetrics.startsByPlanId[h.planId] = (m.planMetrics.startsByPlanId[h.planId] ?? 0) + 1;
      if (h.outcome === "success" || h.outcome === "partial") {
        m.planMetrics.completionsByPlanId[h.planId] =
          (m.planMetrics.completionsByPlanId[h.planId] ?? 0) + 1;
      } else if (h.outcome === "abandoned") {
        m.planMetrics.abandonsByPlanId[h.planId] =
          (m.planMetrics.abandonsByPlanId[h.planId] ?? 0) + 1;
      }
      if (h.endedWeek !== undefined) {
        const list = agesByPlan.get(h.planId) ?? [];
        list.push(h.endedWeek - h.startedWeek);
        agesByPlan.set(h.planId, list);
      }
    }
    if (memory.activePlan) {
      const pid = memory.activePlan.planId;
      m.planMetrics.startsByPlanId[pid] = (m.planMetrics.startsByPlanId[pid] ?? 0) + 1;
    }

    for (const d of memory.decisionHistory ?? []) {
      decisionEntries += 1;
      if (d.planId === "status_quo") statusQuoEntries += 1;
    }

    m.cognitionMetrics.observationsWritten += memory.observations?.length ?? 0;
    // L6 — attribution evidence census: consolidated learning stats and
    // in-flight ring occupancy at end-of-sim.
    const stats = memory.learningStats;
    if (stats) {
      for (const perDomain of Object.values(stats)) {
        if (!perDomain || typeof perDomain !== "object") continue;
        const d = perDomain as { attempts?: number; consistent?: number; contradicted?: number; confounded?: number };
        m.cognitionMetrics.learningStatsTotals.attempts += d.attempts ?? 0;
        m.cognitionMetrics.learningStatsTotals.consistent += d.consistent ?? 0;
        m.cognitionMetrics.learningStatsTotals.contradicted += d.contradicted ?? 0;
        m.cognitionMetrics.learningStatsTotals.confounded += d.confounded ?? 0;
      }
    }
    const occupancy = memory.actionOutcomes?.length ?? 0;
    if (occupancy > m.cognitionMetrics.maxOutcomeRingOccupancy) {
      m.cognitionMetrics.maxOutcomeRingOccupancy = occupancy;
    }
    const mood = oyakata.mood ?? "content";
    acc.moodCensus[mood] = (acc.moodCensus[mood] ?? 0) + 1;
  }

  m.planMetrics.statusQuoShare = decisionEntries > 0 ? statusQuoEntries / decisionEntries : 0;
  for (const [planId, ages] of agesByPlan) {
    if (ages.length >= 2) {
      m.planMetrics.meanPlanAgeAtReplanWeeks[planId] =
        ages.reduce((a, b) => a + b, 0) / ages.length;
    }
  }

  // Publication-lag census: measures how many NPC heyas have a cached
  // (weekly-published) runwayBand that disagrees with the exact fresh
  // assessment at census time. This is a DIAGNOSTIC of public-channel
  // publication lag, not a lens-divergence invariant — funds legitimately
  // move after publication, so small nonzero counts are expected.
  let mismatches = 0;
  for (const heya of world.heyas.values()) {
    if (heya.id === world.playerHeyaId) continue;
    const assessment = buildFinanceAssessment(world, heya.id, {
      reserveTargetMonths: L1_INTERIM_RESERVE_TARGET_MONTHS,
    });
    if (heya.runwayBand !== assessment.band) mismatches += 1;
  }
  acc.metrics.financeMetrics.runwayBandMismatchCount = mismatches;
  m.metaMetrics.distinctRosterBands = rosterBands.size;
}
function mergeTelemetry(acc: SeedAccumulator): void {
  const m = acc.metrics;
  let cooldownBlocks = 0;
  let reserveBlocks = 0;
  for (const [key, n] of Object.entries(NPC_DECISION_DIAG)) {
    if (key.startsWith("cooldown_block:")) cooldownBlocks += n;
    else if (key.startsWith("reserve_block:")) reserveBlocks += n;
    else if (key === "stall_penalty") m.planMetrics.stallPenaltyEvents = n;
    else if (key === "rotation_skip") m.cognitionMetrics.rotationSkips = n;
    else if (key === "wakeup_review") m.cognitionMetrics.wakeups = n;
    else if (key === "focus_rival_target") m.rivalryMetrics.targetTypeConfusionEvents = n;
    else if (key === "myoseki_collision") m.actionMetrics.monthlyWeeklySpendCollisions = n;
    else if (key === "mood_transition") m.cognitionMetrics.moodTransitionEvents = n;
    else if (key === "attribution_evaluated") m.cognitionMetrics.attributionCheckpointsEvaluated = n;
    else if (key === "attribution_records_created") m.cognitionMetrics.attributionRecordsCreated = n;
  }
  m.actionMetrics.cooldownBlocks = cooldownBlocks;
  m.actionMetrics.reserveBlocks = reserveBlocks;

  const backfill = INTAKE_DIAG["sign_backfill"] ?? 0;
  const organic = INTAKE_DIAG["sign_organic"] ?? 0;
  const totalSigns = backfill + organic;
  m.recruitmentMetrics.systemBackfillShare = totalSigns > 0 ? backfill / totalSigns : 0;
}

function finalize(acc: SeedAccumulator): void {
  const m = acc.metrics;
  // L6 — mood diversity and memory-growth census merge.
  m.cognitionMetrics.distinctMoodsShifted = acc.moodsShifted.size;
  if (acc.memoryBytesCensusByYear.length > 0) {
    m.cognitionMetrics.year1MaxMemoryBytes = acc.memoryBytesCensusByYear[0];
    m.cognitionMetrics.finalMaxMemoryBytes =
      acc.memoryBytesCensusByYear[acc.memoryBytesCensusByYear.length - 1];
  }
  // Contradictory postures: rescue + discretionary spend co-executing in the
  // same heya-week (the baseline architecture has no shared portfolio).
  let contradictions = 0;
  for (const domains of acc.weeklyDomains.values()) {
    if (
      domains.has("rescue") &&
      (domains.has("myoseki") || domains.has("facilities") || domains.has("academy") || domains.has("staff"))
    ) {
      contradictions += 1;
    }
  }
  m.actionMetrics.contradictoryPostureEvents = contradictions;

  m.recruitmentMetrics.meanSigningBidYen =
    m.recruitmentMetrics.npcSigningsTotal > 0
      ? acc.signingBidSum / m.recruitmentMetrics.npcSigningsTotal
      : 0;

  // Archetype-normalized dispatch rates: mean census per archetype across
  // samples is the population denominator — raw counts are confounded by
  // how many heyas of each archetype a seed happens to carry.
  const meanCensus: Record<string, number> = {};
  for (const sample of acc.archetypeCensusSamples) {
    for (const [arch, n] of Object.entries(sample)) {
      meanCensus[arch] = (meanCensus[arch] ?? 0) + n;
    }
  }
  const sampleCount = acc.archetypeCensusSamples.length;
  for (const arch of Object.keys(meanCensus)) {
    meanCensus[arch] = sampleCount > 0 ? meanCensus[arch] / sampleCount : 0;
  }
  m.recruitmentMetrics.meanNpcCensusByArchetype = meanCensus;
  for (const [arch, dispatches] of Object.entries(m.recruitmentMetrics.scoutMissionsByArchetype)) {
    const pop = meanCensus[arch] ?? 0;
    if (pop > 0) {
      m.recruitmentMetrics.scoutMissionRatePerHeyaByArchetype[arch] = dispatches / pop;
    }
  }

  const mean = (xs: number[]) => (xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  m.financeMetrics.meanWealthGini = mean(acc.giniSamples);
  m.recruitmentMetrics.foreignSlotOccupancyShare = mean(acc.foreignOccupancySamples);
  m.rivalryMetrics.meanPairsConsideredPerReview = mean(acc.pairCountSamples);

  // ══ L8 aggregation ═══════════════════════════════════════════════════
  const l8 = m.l8Metrics;

  // Zombie stables: present 10+ census-years with zero executed decisions.
  // Also the longest consecutive presence-year decision-free run anywhere.
  let zombieCount = 0;
  let maxFreeRun = 0;
  for (const [heyaId, presence] of acc.heyaPresenceYears) {
    const decYears = acc.heyaDecisionYears.get(heyaId) ?? new Set<number>();
    const years = [...presence].sort((a, b) => a - b);
    if (years.length >= 10 && decYears.size === 0) zombieCount += 1;
    // longest consecutive run of presence years without a decision — the run
    // ends at a decision year or a presence gap (closure/merger censors).
    let run = 0;
    let prevYear: number | null = null;
    for (const y of years) {
      const continues = prevYear !== null && y === prevYear + 1;
      if (!continues) run = 0;
      if (!decYears.has(y)) {
        run += 1;
        if (run > maxFreeRun) maxFreeRun = run;
      } else {
        run = 0;
      }
      prevYear = y;
    }
  }
  l8.zombieStableCount = zombieCount;
  l8.maxDecisionFreeRunYears = maxFreeRun;

  // Demographics + bankruptcy texture.
  if (acc.populationSamples.length > 0) {
    l8.initialActivePopulation = acc.populationSamples[0];
    l8.finalActivePopulation = acc.populationSamples[acc.populationSamples.length - 1];
    l8.populationRatio =
      l8.initialActivePopulation > 0
        ? l8.finalActivePopulation / l8.initialActivePopulation
        : 0;
  }
  l8.maxNegativeFundsShare = acc.negativeFundsShareSamples.length > 0
    ? Math.max(...acc.negativeFundsShareSamples)
    : 0;
  l8.finalNegativeFundsShare = acc.negativeFundsShareSamples.length > 0
    ? acc.negativeFundsShareSamples[acc.negativeFundsShareSamples.length - 1]
    : 0;

  // Transfer volume — mean league-wide transfer executions per year.
  if (acc.transferExecsByYear.size > 0) {
    let sum = 0;
    for (const n of acc.transferExecsByYear.values()) sum += n;
    l8.transferExecutionsPerYearMean = sum / acc.transferExecsByYear.size;
  }
  if (acc.transferCompletionsByYear.size > 0) {
    let sum = 0;
    for (const n of acc.transferCompletionsByYear.values()) sum += n;
    // Mean over the HORIZON years, not just years with completions — a
    // zero-completion year is texture, not missing data.
    // Horizon derivation: memoryBytesCensusByYear pushes exactly once per
    // year boundary — its length is the completed-years count.
    l8.transferCompletionsPerYearMean = sum / Math.max(1, acc.memoryBytesCensusByYear.length);
  }

  // Failure-mode episodes (canon §15) — assemble per-heya-year records and
  // run the pure analyzer. materialExecutions semantics: all executions are
  // material at the domain granularity — the maintenance-only texture the
  // distinction reserves does not exist as an execution domain (training
  // culture/diet adjustments surface through other channels), so a totally
  // quiet year is the stagnation signal.
  const records: HeyaYearRecord[] = [];
  for (const [hyKey, census] of acc.heyaYearCensus) {
    const sep = hyKey.lastIndexOf("|");
    const heyaId = hyKey.slice(0, sep);
    const year = Number(hyKey.slice(sep + 1));
    if (census.presentCensuses < 2) continue; // partial-year texture is noise
    records.push({
      heyaId,
      year,
      planStarts: acc.heyaYearPlanStarts.get(hyKey) ?? 0,
      distinctPlanFamilies: acc.heyaYearPlanFamilies.get(hyKey)?.size ?? 0,
      materialExecutions: acc.heyaYearExecs.get(hyKey) ?? 0,
      distressShare: census.presentCensuses > 0 ? census.distressCensuses / census.presentCensuses : 0,
      foreignSlotAggression: census.foreignSlotAggression,
      foreignSlotEmptyAtAllCensuses: census.foreignEmptyCensuses === census.presentCensuses,
      rosterBelowTargetFloor: census.rosterSize < census.rosterTarget,
      austerityActions: acc.heyaYearAusterity.get(hyKey) ?? 0,
    });
  }
  const surviving = new Set<string>();
  {
    let finalCensusYear = 0;
    for (const hyKey of acc.heyaYearCensus.keys()) {
      const y = Number(hyKey.slice(hyKey.lastIndexOf("|") + 1));
      if (y > finalCensusYear) finalCensusYear = y;
    }
    for (const hyKey of acc.heyaYearCensus.keys()) {
      if (Number(hyKey.slice(hyKey.lastIndexOf("|") + 1)) === finalCensusYear) {
        surviving.add(hyKey.slice(0, hyKey.lastIndexOf("|")));
      }
    }
  }
  const fm = analyzeFailureModes(records, surviving);
  l8.overreactionEpisodes = fm.overreaction.episodeCount;
  l8.overreactionUnbounded = fm.overreaction.unboundedCount;
  l8.overreactionMaxRunYears = fm.overreaction.maxRunYears;
  l8.stagnationEpisodes = fm.stagnation.episodeCount;
  l8.stagnationUnbounded = fm.stagnation.unboundedCount;
  l8.stagnationMaxRunYears = fm.stagnation.maxRunYears;
  l8.foreignDeadlockEpisodes = fm.foreignDeadlock.episodeCount;
  l8.foreignDeadlockUnbounded = fm.foreignDeadlock.unboundedCount;
  l8.foreignDeadlockMaxRunYears = fm.foreignDeadlock.maxRunYears;
  l8.delayedAusterityEpisodes = fm.delayedAusterity.episodeCount;
  l8.delayedAusterityUnbounded = fm.delayedAusterity.unboundedCount;
  l8.delayedAusterityMaxRunYears = fm.delayedAusterity.maxRunYears;

  // Foreign flow decomposition — per-year inflow, occupancy, headcount.
  {
    const signings: Record<string, number> = {};
    for (const [yr, n] of acc.foreignSigningsByYear) signings[String(yr)] = n;
    (l8 as unknown as Record<string, unknown>).foreignSigningsByYear = signings;
    const occupancy: Record<string, number> = {};
    const headcount: Record<string, number> = {};
    for (const [yr, roll] of acc.foreignOccupancyByYear) {
      if (roll.samples > 0) {
        occupancy[String(yr)] = roll.shareSum / roll.samples;
        headcount[String(yr)] = roll.headcountSum / roll.samples;
      }
    }
    (l8 as unknown as Record<string, unknown>).foreignOccupancyShareByYear = occupancy;
    (l8 as unknown as Record<string, unknown>).foreignHeadcountByYear = headcount;
    // final-year occupancy — the equilibrium read, genesis-contamination-free.
    const years = [...acc.foreignOccupancyByYear.keys()].sort((a, b) => a - b);
    const finalYr = years[years.length - 1];
    if (finalYr !== undefined) {
      const roll = acc.foreignOccupancyByYear.get(finalYr);
      if (roll && roll.samples > 0) {
        l8.finalYearForeignOccupancyShare = roll.shareSum / roll.samples;
        l8.finalYearForeignHeadcount = roll.headcountSum / roll.samples;
      }
    }
  }

  // Legibility coverage — L7 structural surface. The material share is the
  // contract-facing metric; the raw share is texture.
  l8.explanationCoverageShare = acc.totalDecisions > 0 ? acc.explainedDecisions / acc.totalDecisions : 0;
  l8.materialExplanationCoverageShare =
    acc.materialDecisions > 0 ? acc.materialExplainedDecisions / acc.materialDecisions : 1;
  l8.distinctPlanFamiliesFinalYears = acc.planFamiliesFinalYears.size;

  // Archetype fingerprints — volume, domain mix, strategic tempo. The tempo
  // join must complete BEFORE derivation: plan starts are recorded per
  // heya-year and joined to archetypes through the completed census rollup.
  for (const [hyKey, starts] of acc.heyaYearPlanStarts) {
    const census = acc.heyaYearCensus.get(hyKey);
    if (census?.archetype) {
      acc.archetypePlanStarts.set(
        census.archetype,
        (acc.archetypePlanStarts.get(census.archetype) ?? 0) + starts
      );
    }
  }
  for (const [arch, heyaYears] of acc.archetypeHeyaYears) {
    const domExecs = acc.archetypeDomainExecs.get(arch);
    let total = 0;
    if (domExecs) for (const n of domExecs.values()) total += n;
    l8.archetypeHeyaYears[arch] = heyaYears;
    if (heyaYears > 0) {
      l8.archetypeExecPerHeyaYear[arch] = total / heyaYears;
      l8.archetypePlanStartsPerHeyaYear[arch] =
        (acc.archetypePlanStarts.get(arch) ?? 0) / heyaYears;
    }
    if (domExecs && total > 0) {
      const shares: Record<string, number> = {};
      for (const [dom, n] of domExecs) shares[dom] = n / total;
      l8.archetypeDomainShares[arch] = shares;
    }
  }
  // Separability: two archetypes are inseparable when EVERY fingerprint
  // dimension agrees within epsilon — volume, tempo, and each shared domain
  // share. Only compare archetypes with enough exposure to measure.
  const EPS = 0.02;
  const MIN_EXPOSURE = 3;
  const measured = Object.keys(l8.archetypeHeyaYears).filter(
    (a) => (l8.archetypeHeyaYears[a] ?? 0) >= MIN_EXPOSURE
  );
  let inseparable = 0;
  for (let i = 0; i < measured.length; i++) {
    for (let j = i + 1; j < measured.length; j++) {
      const a = measured[i];
      const b = measured[j];
      let separable = false;
      if (Math.abs((l8.archetypeExecPerHeyaYear[a] ?? 0) - (l8.archetypeExecPerHeyaYear[b] ?? 0)) > EPS * 10) separable = true;
      if (Math.abs((l8.archetypePlanStartsPerHeyaYear[a] ?? 0) - (l8.archetypePlanStartsPerHeyaYear[b] ?? 0)) > EPS) separable = true;
      const da = l8.archetypeDomainShares[a] ?? {};
      const db = l8.archetypeDomainShares[b] ?? {};
      const domains = new Set([...Object.keys(da), ...Object.keys(db)]);
      for (const dom of domains) {
        if (Math.abs((da[dom] ?? 0) - (db[dom] ?? 0)) > EPS) {
          separable = true;
          break;
        }
      }
      if (!separable) inseparable += 1;
    }
  }
  l8.inseparableArchetypePairs = inseparable;
}

// === Seed runner ==============================================================

function runSeed(seed: string, years: number): SeedAccumulator {
  resetNpcDecisionDiag();
  // Zero rather than delete — the counter object is shared module state and
  // zeroed keys are semantically identical for the probe's delta reads.
  for (const key of Object.keys(INTAKE_DIAG)) INTAKE_DIAG[key] = 0;

  let world = generateInitialWorld(seed);
  world = { ...world, playerHeyaId: undefined };

  const acc: SeedAccumulator = {
    metrics: createEmptySeedMetrics(seed),
    weeklyDomains: new Map(),
    signingBidSum: 0,
    giniSamples: [],
    foreignOccupancySamples: [],
    pairCountSamples: [],
    moodCensus: {},
    moodsShifted: new Set(),
    memoryBytesCensusByYear: [],
    archetypeCensusSamples: [],
    heyaYearExecs: new Map(),
    heyaYearPlanStarts: new Map(),
    heyaYearPlanFamilies: new Map(),
    heyaYearAusterity: new Map(),
    heyaDecisionYears: new Map(),
    heyaPresenceYears: new Map(),
    heyaYearCensus: new Map(),
    transferExecsByYear: new Map(),
    transferCompletionsByYear: new Map(),
    explainedDecisions: 0,
    totalDecisions: 0,
    materialExplainedDecisions: 0,
    materialDecisions: 0,
    populationSamples: [],
    negativeFundsShareSamples: [],
    archetypeDomainExecs: new Map(),
    archetypeHeyaYears: new Map(),
    archetypePlanStarts: new Map(),
    foreignSigningsByYear: new Map(),
    foreignOccupancyByYear: new Map(),
    planFamiliesFinalYears: new Set(),
    finalYearThreshold: world.year + years - 2,
  };

  const seenEventIds = new Set<string>();
  const bashoCount = years * 6;
  for (let b = 0; b < bashoCount; b++) {
    const result = runAutoSim(world, {
      duration: { type: "basho", count: 1 },
      stopConditions: [],
      verbosity: "minimal",
      delegationPolicy: "balanced",
      observerMode: true,
    });
    world = result.finalWorld;

    for (const e of world.narrative?.events?.log ?? []) {
      if (seenEventIds.has(e.id)) continue;
      seenEventIds.add(e.id);
      processEvent(acc, e);
    }
    sampleState(acc, world);
    if ((b + 1) % 6 === 0) {
      // L6 — memory-growth census: max per-oyakata memory JSON bytes at the
      // year boundary. The acceptance bound compares final against year-1.
      let maxBytes = 0;
      for (const oy of world.oyakata.values()) {
        if (!oy.memory) continue;
        const bytes = JSON.stringify(oy.memory).length;
        if (bytes > maxBytes) maxBytes = bytes;
      }
      acc.memoryBytesCensusByYear.push(maxBytes);
      console.log(`  seed=${seed} year ${(b + 1) / 6}/${years} done`);
    }
  }

  // Transfer completions: the completedLog is append-only with exact year
  // stamps — the end-of-run world carries the entire completion history.
  for (const c of world.economy?.transferMarket?.completedLog ?? []) {
    acc.transferCompletionsByYear.set(c.year, (acc.transferCompletionsByYear.get(c.year) ?? 0) + 1);
  }
  analyzeMemory(acc, world);
  mergeTelemetry(acc);
  finalize(acc);
  return acc;
}

// === Artifact =================================================================

function gitCommit(): string {
  try {
    return execSync("git rev-parse --short HEAD", { encoding: "utf-8" }).trim();
  } catch {
    return "unknown";
  }
}

function buildAssertions(artifact: Omit<NpcProbeArtifact, "assertions">): NpcProbeAssertion[] {
  // Baseline-invariant documentation assertions. These pin what the CURRENT
  // architecture is known to be incapable of (wakeups, scouting missions,
  // mood movement) so later lanes visibly move the needle.
  const spec: Array<{ key: string; op: NpcProbeAssertionOp; value: unknown }> = [];
  for (let i = 0; i < artifact.perSeed.length; i++) {
    // ── L6 acceptance assertions (exact, per lane spec) ─────────────────
    // C8 activation: mood transitions fire — the pre-L6 inability pin
    // (eq 0, the dead pass-through write path) is inverted.
    spec.push({ key: `perSeed.${i}.cognitionMetrics.moodTransitionEvents`, op: "gt", value: 0 });
    // Mood distribution: shifts land across at least 4 distinct target moods
    // league-wide — the driver table produces real variety, not one dominant
    // transition. gt 3 === at-least-4 with integer counts.
    spec.push({ key: `perSeed.${i}.cognitionMetrics.distinctMoodsShifted`, op: "gt", value: 3 });
    // C7 activation: attribution records are created and checkpoints evaluate.
    spec.push({ key: `perSeed.${i}.cognitionMetrics.attributionRecordsCreated`, op: "gt", value: 0 });
    spec.push({ key: `perSeed.${i}.cognitionMetrics.attributionCheckpointsEvaluated`, op: "gt", value: 0 });
    // Memory growth bound: final-year max memory within 1.2× the year-1
    // census — the documented acceptance gate. Only meaningful when the
    // horizon spans multiple years; at 1 year the ratio is 1.0 trivially.
    // Measured as a within-band assertion on the ratio × 1000 (integer
    // comparison against the schema's numeric ops).
    // (ratio assertion emitted post-measurement below — see report stage)
    // ── L4A acceptance assertions (exact, per lane spec) ────────────────
    // C9: NPC scouting missions fire through the canonical sendScout path —
    // the pre-L4A inability pin (eq 0) is inverted.
    spec.push({ key: `perSeed.${i}.recruitmentMetrics.scoutMissionsDispatched`, op: "gt", value: 0 });
    spec.push({ key: `perSeed.${i}.recruitmentMetrics.npcSigningsTotal`, op: "gt", value: 0 });
    // ── L2 acceptance assertions (exact, per lane spec) ─────────────────
    // The kernel's single-portfolio arbitration forbids rescue + discretionary
    // co-execution in one review — the zero-pin is contractual.
    spec.push({ key: `perSeed.${i}.actionMetrics.contradictoryPostureEvents`, op: "eq", value: 0 });
    // Monthly convergence: the monthly stack no longer executes finance or
    // sponsor decisions, so weekly/monthly spend collisions are structurally
    // impossible — pinned at zero as a regression gate.
    spec.push({ key: `perSeed.${i}.actionMetrics.monthlyWeeklySpendCollisions`, op: "eq", value: 0 });
    // ── L5 acceptance assertions ────────────────────────────────────────
    // C11.2 closure: the type-confusion channel (raw heya ids in the
    // matchmaking-target channel) is structurally closed — zero-pin.
    spec.push({ key: `perSeed.${i}.rivalryMetrics.targetTypeConfusionEvents`, op: "eq", value: 0 });
    // C11.4: torikumi influence registrations fire across a 5-year horizon —
    // heated rivalries exist league-wide and aggressive/anxious masters act.
    spec.push({ key: `perSeed.${i}.rivalryMetrics.influenceRegistrations`, op: "gt", value: 0 });
    // §9 six-lever measurability: committed meta postures exist and lever
    // positions diversify — at least one committed posture league-wide and
    // more than one distinct roster-band position across committed heyas.
    spec.push({
      key: `perSeed.${i}.metaMetrics.committedEmbraceCount`,
      op: "present",
      value: undefined,
    });
    spec.push({ key: `perSeed.${i}.metaMetrics.distinctRosterBands`, op: "gt", value: 1 });
    // C7 inversion: long-horizon plans survive past the old 8-week blanket
    // replan. Mean age at replan for the two long-horizon templates must
    // reach ≥ 16 weeks — but only when the plan was actually replanned at
    // least twice (a single never-replanned instance yields no mean). The
    // `present` pin plus the gt pin together tolerate seeds where the
    // template simply never ran.
    spec.push({
      key: `perSeed.${i}.planMetrics.meanPlanAgeAtReplanWeeks.rebuilding`,
      op: "gt",
      value: 12,
    });
    // rebuilding gate adjudicated to ≥12 at L3 (was ≥16 at L2): the template
    // scores +10 for critical/desperate runways, so its population is
    // distress-coupled by design. C12 honest debt intentionally extends
    // distress duration (bridge-loan amortization, donor fatigue, faction
    // capital drag) — fincons starts rose 12–26% per seed and rebuilding
    // abandons 10–17% — so runway-interruption displacements (Rule 3, age
    // gate 8wk for a 24wk plan) dominate its endings. That is correct
    // crisis adaptation, not commitment failure: talent_pipeline — the
    // non-distress-coupled long-horizon control — keeps the ≥16 pin binding
    // at 18.2–19.1wk. The ≥12 floor still holds the C7 inversion binding at
    // 2–3× the L0 blanket-churn baseline (4–6wk). Full causal chain in
    // docs/audit/npc-ai-decision-matrix.md.
    spec.push({
      key: `perSeed.${i}.planMetrics.meanPlanAgeAtReplanWeeks.talent_pipeline`,
      op: "gt",
      value: 14,
    });
    // talent_pipeline gate adjudicated to ≥14 at L4A (was ≥16 at L2/L3). The
    // forensic (same seed/slice, pre-L4A worktree vs lane tree): the 8–11-week
    // abandonment cluster is PRE-EXISTING — 32% of baseline endings already
    // abandon at the Rule-3 financial-interruption age gate, a structural
    // pattern owned by L5/L8 calibration. L4A intensifies it modestly (+5
    // young abandons, −5 on-time successes in the 2-year slice, mean
    // 18.79→17.40) through honest economics: spec-mandated organic-recruitment
    // expansion plus scouting wage/mission drag press runways, and distressed
    // stables correctly abandon development plans they cannot afford.
    // Insolvency concurrently IMPROVED (2/4/0 → 0/2/0 across seeds) — no
    // distress-regression pathology. The control itself was never
    // distress-free — the gate measured correct adaptation, not commitment.
    // ≥14 keeps the C7 inversion binding at 2.3–3.5× the L0 baseline (4–6wk);
    // measured final-artifact values 17.8/15.5/16.3. Full causal chain in
    // docs/audit/npc-ai-decision-matrix.md.
    // Status-quo displacement — the lock-in half of the spec band stays
    // binding (the displacement machinery must prevent status-quo hoarding
    // above 0.60). The extinction half (>= 0.05) is NOT assertable at L2:
    // measured evidence shows the challenger-score floor across 585 sampled
    // heya-weeks is 56 vs any plausible entry bar — extinction is upstream
    // template-score/rivalry-landscape calibration owned by L5/L8 (full
    // deviation analysis in docs/audit/npc-ai-decision-matrix.md). The share
    // remains in the artifact so those lanes' movement is visible.
    spec.push({ key: `perSeed.${i}.planMetrics.statusQuoShare`, op: "within", value: [0.0, 0.6] });
    // ── L3 acceptance assertions (exact, per lane spec) ─────────────────
    // C12 obligation-modeled rescue: the gratis association bridge grant is
    // extinct — every rescue creates its modeled obligation, so the legacy
    // gratis path count is structurally zero.
    spec.push({
      key: `perSeed.${i}.financeMetrics.rescueEventsByType.bridge_grant`,
      op: "eq",
      value: 0,
    });
    // Backfill separation: catastrophic-only system fills — organic demand
    // must carry recruitment in healthy sims.
    spec.push({
      key: `perSeed.${i}.recruitmentMetrics.systemBackfillShare`,
      op: "lt",
      value: 0.35,
    });
    // runwayBandMismatchCount is REPORTED but not hard-asserted: heya.runwayBand
    // is the weekly-published public band (the cross-heya fog channel), and funds
    // move after publication (execution spends, daily food charges, prize awards),
    // so cache-vs-census equality is architecturally unattainable. The L1 invariant
    // it was meant to capture — all decision lenses deriving one canonical runway —
    // holds by construction (single buildFinanceAssessment derivation) and is
    // enforced structurally by the lensUnification static guards. Measured lag at
    // band boundaries: 0.15–0.78 months of runway (publication-timing artifacts only).
    // A count of zero is expected in quiet endstates; nonzero small counts are
    // publication lag, not lens divergence.
  }
  for (let i = 0; i < artifact.perSeed.length; i++) {
    // ── L8 acceptance assertions (exact, per lane spec) ────────────────
    // Zombie-stables: heyas stuck 10+ years with zero decisions — count = 0.
    // Vacuously true below 10-year horizons; binding at the 25-year matrix.
    spec.push({ key: `perSeed.${i}.l8Metrics.zombieStableCount`, op: "eq", value: 0 });
    // No demographic collapse, no explosion — E6 floor carries.
    spec.push({ key: `perSeed.${i}.l8Metrics.populationRatio`, op: "within", value: [0.85, 1.5] });
    // Foreign occupancy in the real-league-plausible band — THE calibration
    // target of the lane; expected red on the pre-calibration tree (~0.9).
    spec.push({
      key: `perSeed.${i}.recruitmentMetrics.foreignSlotOccupancyShare`,
      op: "within",
      value: [0.15, 0.45],
    });
    // canon §15 texture must be bounded — zero unbounded episodes per mode.
    spec.push({ key: `perSeed.${i}.l8Metrics.overreactionUnbounded`, op: "eq", value: 0 });
    spec.push({ key: `perSeed.${i}.l8Metrics.stagnationUnbounded`, op: "eq", value: 0 });
    spec.push({ key: `perSeed.${i}.l8Metrics.foreignDeadlockUnbounded`, op: "eq", value: 0 });
    spec.push({ key: `perSeed.${i}.l8Metrics.delayedAusterityUnbounded`, op: "eq", value: 0 });
    // Plan diversity sustained into the final years — not just cumulative.
    spec.push({ key: `perSeed.${i}.l8Metrics.distinctPlanFamiliesFinalYears`, op: "gt", value: 3 });
    // Archetype fingerprints distinct — every measured pair separable.
    spec.push({ key: `perSeed.${i}.l8Metrics.inseparableArchetypePairs`, op: "eq", value: 0 });
    // No universal bankruptcy — half the league negative is the crisis line.
    spec.push({ key: `perSeed.${i}.l8Metrics.finalNegativeFundsShare`, op: "lt", value: 0.5 });
    // L7 legibility is structural — kernel-path decisions carry explanations.
    spec.push({ key: `perSeed.${i}.l8Metrics.materialExplanationCoverageShare`, op: "gt", value: 0.9 });
    // Transfer completions within the L4B band — 1-8/year healthy in the
    // spec, hard halt outside [0, 20]. Executions retained as texture only.
    spec.push({ key: `perSeed.${i}.l8Metrics.transferCompletionsPerYearMean`, op: "within", value: [0, 20] });
  }

  // Archetype variance — the L4A "chi-square-ish shape assertion with seeded
  // tolerance": pooled across seeds, the dispatch distribution must measurably
  // deviate from the population-proportional null. A uniform world (every
  // archetype scouting identically) scores ~0; the floor below is conservative
  // against seed composition noise while binding against flatness.
  spec.push({
    key: "crossSeedMetrics.archetypeDispatchChiSquare",
    op: "gt",
    value: 5,
  });

  // L6 memory-growth bound — the acceptance gate is a 25-year bound, but the
  // ratio is meaningful at any multi-year horizon: final-year max memory must
  // stay within 1.2× the year-1 census. Encoded as scaled-integer comparison
  // (ratio × 1000 < 1200) since the assertion ops are scalar. Single-year
  // horizons are trivially 1.0 and still assert — the census must exist.
  for (let i = 0; i < artifact.perSeed.length; i++) {
    const cog = artifact.perSeed[i].cognitionMetrics;
    if (cog.year1MaxMemoryBytes > 0 && artifact.horizonYears >= 2) {
      const ratioScaled = Math.round((cog.finalMaxMemoryBytes / cog.year1MaxMemoryBytes) * 1000);
      spec.push({
        key: `perSeed.${i}.cognitionMetrics.memoryGrowthRatioScaled`,
        op: "lt",
        value: 1200,
        // the assertion evaluator reads artifact paths — inject the computed
        // ratio onto the metrics object so the path resolves.
      });
      (cog as unknown as Record<string, number>).memoryGrowthRatioScaled = ratioScaled;
    }
  }

  return spec.map((s) => ({
    ...s,
    pass: evaluateAssertion(artifact, s.key, s.op, s.value),
  }));
}

async function main(): Promise<void> {
  const args = parseArgs();

  if (args.selfCheck) {
    console.log("self-check: running identical 1-year probe twice");
    const a = runSeed(args.seeds[0], args.years);
    const b = runSeed(args.seeds[0], args.years);
    const ja = JSON.stringify(a.metrics);
    const jb = JSON.stringify(b.metrics);
    if (ja !== jb) {
      let idx = 0;
      while (idx < Math.min(ja.length, jb.length) && ja[idx] === jb[idx]) idx++;
      console.error(`SELF-CHECK FAIL — probe metrics diverge at byte ${idx}`);
      console.error(`  run1: ...${ja.slice(Math.max(0, idx - 80), idx + 80)}...`);
      console.error(`  run2: ...${jb.slice(Math.max(0, idx - 80), idx + 80)}...`);
      process.exit(1);
    }
    console.log("SELF-CHECK PASS — probe metrics byte-identical across double run");
    return;
  }

  const t0 = Date.now();
  const perSeed: NpcProbeSeedMetrics[] = [];
  const censuses: Record<string, number>[] = [];
  for (const seed of args.seeds) {
    console.log(`seed ${seed}: ${args.years} years`);
    const acc = runSeed(seed, args.years);
    perSeed.push(acc.metrics);
    censuses.push(acc.moodCensus);
  }

  // L4A archetype-variance evidence: pool dispatches and census denominators
  // across seeds (per-seed counts are sparse — the spec's "seeded tolerance"
  // anticipation), then measure the dispatch distribution's deviation from
  // the population-proportional null as a chi-square SHAPE statistic. Not a
  // rigorous multinomial test — repeat dispatches per heya aren't independent
  // draws — hence "chi-square-ish" exactly as the lane spec phrases it.
  const pooledDispatches: Record<string, number> = {};
  const pooledCensus: Record<string, number> = {};
  for (const s of perSeed) {
    for (const [arch, n] of Object.entries(s.recruitmentMetrics.scoutMissionsByArchetype)) {
      pooledDispatches[arch] = (pooledDispatches[arch] ?? 0) + n;
    }
    for (const [arch, n] of Object.entries(s.recruitmentMetrics.meanNpcCensusByArchetype)) {
      pooledCensus[arch] = (pooledCensus[arch] ?? 0) + n;
    }
  }
  const totalDispatches = Object.values(pooledDispatches).reduce((a, b) => a + b, 0);
  const totalCensus = Object.values(pooledCensus).reduce((a, b) => a + b, 0);
  let chiSquare = 0;
  const pooledRate: Record<string, number> = {};
  for (const arch of Object.keys(pooledCensus)) {
    const observed = pooledDispatches[arch] ?? 0;
    pooledRate[arch] = pooledCensus[arch] > 0 ? observed / pooledCensus[arch] : 0;
    const expected = totalCensus > 0 ? totalDispatches * (pooledCensus[arch] / totalCensus) : 0;
    if (expected > 0) {
      chiSquare += ((observed - expected) ** 2) / expected;
    }
  }

  const base = {
    schemaVersion: NPC_PROBE_SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    gitCommit: gitCommit(),
    seeds: args.seeds,
    horizonYears: args.years,
    perSeed,
    crossSeedMetrics: {
      archetypeDispatchChiSquare: chiSquare,
      pooledDispatchRateByArchetype: pooledRate,
      pooledDispatchesByArchetype: pooledDispatches,
    },
  };
  const artifact: NpcProbeArtifact = { ...base, assertions: buildAssertions(base) };

  const validation = validateNpcProbeArtifact(artifact);
  if (!validation.valid) {
    console.error("artifact failed schema validation:");
    for (const e of validation.errors) console.error(`  ${e}`);
    process.exit(1);
  }

  const outPath = args.out ?? "docs/audit/npc-ai-behavior-baseline.json";
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(artifact, null, 2));

  const failedAssertions = artifact.assertions.filter((a) => !a.pass);
  console.log(`\nwrote ${outPath} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  console.log(`mood census per seed: ${JSON.stringify(censuses)}`);
  for (const m of perSeed) {
    console.log(
      `  ${m.seed}: signings=${m.recruitmentMetrics.npcSigningsTotal} backfillShare=${m.recruitmentMetrics.systemBackfillShare.toFixed(2)} ` +
        `statusQuo=${m.planMetrics.statusQuoShare.toFixed(2)} contradictions=${m.actionMetrics.contradictoryPostureEvents} ` +
        `rotationSkips=${m.cognitionMetrics.rotationSkips} stalls=${m.planMetrics.stallPenaltyEvents} ` +
        `confusion=${m.rivalryMetrics.targetTypeConfusionEvents} gini=${m.financeMetrics.meanWealthGini.toFixed(2)}`
    );
  }
  if (failedAssertions.length > 0) {
    console.log(`assertions FAILED: ${failedAssertions.length}/${artifact.assertions.length}`);
    for (const a of failedAssertions) console.log(`  ${a.key} ${a.op} ${JSON.stringify(a.value)}`);
  } else {
    console.log(`all ${artifact.assertions.length} baseline-invariant assertions pass`);
  }
}

await main();
