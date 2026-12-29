/**
 * npcProbeSchema.ts
 * =================
 * Binding artifact contract for scripts/sim/probe-npc-ai-behavior.ts
 * (NPC Manager Cognition Upgrade, plan §4 L0). The probe measures the
 * CURRENT NPC decision architecture as a baseline; lanes L1-L8 assert
 * metric movement against this schema. Structural changes require bumping
 * NPC_PROBE_SCHEMA_VERSION and updating the lane specs that consume it.
 */

export const NPC_PROBE_SCHEMA_VERSION = 3;

// === Metric families ==========================================================

export interface NpcProbePlanMetrics {
  /** Count of plan activations keyed by planId. */
  startsByPlanId: Record<string, number>;
  /** Count of plan completions (outcome success/partial) keyed by planId. */
  completionsByPlanId: Record<string, number>;
  /** Count of plans archived as abandoned keyed by planId. */
  abandonsByPlanId: Record<string, number>;
  /** Mean age in weeks at replacement, keyed by planId (plans with ≥2 observations). */
  meanPlanAgeAtReplanWeeks: Record<string, number>;
  /** Share of decision-history entries carrying the status_quo plan. */
  statusQuoShare: number;
  /** Weeks where the stall penalty fired inside plan scoring (telemetry). */
  stallPenaltyEvents: number;
}

export interface NpcProbeActionMetrics {
  /** Executed domain actions keyed by execution domain. */
  executionsByDomain: Record<string, number>;
  /** Executions suppressed by an active domain cooldown (telemetry). */
  cooldownBlocks: number;
  /** Executions suppressed by reserve-floor enforcement (telemetry). */
  reserveBlocks: number;
  /** Same-heya same-week rescue + discretionary-spend co-executions. */
  contradictoryPostureEvents: number;
  /** Same-heya same-month myoseki spends reaching execution from both the
   *  weekly and monthly channels (telemetry). */
  monthlyWeeklySpendCollisions: number;
}

export interface NpcProbeRecruitmentMetrics {
  /** Total rikishi signed into NPC stables over the horizon. */
  npcSigningsTotal: number;
  /** Share of NPC signings filled by the system-backfill path (telemetry). */
  systemBackfillShare: number;
  /** Scouting missions dispatched by NPC heyas (zero in the baseline). */
  scoutMissionsDispatched: number;
  /** Dispatches keyed by the actor oyakata's archetype at event time —
   *  the L4A archetype-variance evidence channel. */
  scoutMissionsByArchetype: Record<string, number>;
  /** Dispatches per mean-census heya keyed by archetype — population-
   *  normalized variance measure (counts alone are population-confounded). */
  scoutMissionRatePerHeyaByArchetype: Record<string, number>;
  /** Mean NPC heya census per archetype across basho samples — the
   *  population denominators backing the dispatch rates. */
  meanNpcCensusByArchetype: Record<string, number>;
  /** Share of NPC heyas with an occupied foreign slot, sampled per basho. */
  foreignSlotOccupancyShare: number;
  /** Mean winning-bid amount in yen across observed NPC signings. */
  meanSigningBidYen: number;
}

export interface NpcProbeFinanceMetrics {
  /** Heya insolvency events (funds crossing below zero with crisis/loan). */
  insolvencyEvents: number;
  /** Rescue executions keyed by path — exact keys are contractual. */
  rescueEventsByType: {
    bridge_grant: number;
    faction_appeal: number;
    sponsor_drive: number;
    [key: string]: number;
  };
  /** Mean wealth Gini across NPC heyas, sampled per basho. */
  meanWealthGini: number;
  /** Heya closures over the horizon. */
  closures: number;
  /** Heya mergers over the horizon. */
  mergers: number;
  /**
   * L1 unified-financial-truth invariant: count of NPC heyas whose cached
   * runwayBand does NOT match band(exact runwayMonths) at end-of-run census.
   * Must be 0 — the cached band and every lens read the same derivation.
   */
  runwayBandMismatchCount: number;
}

export interface NpcProbeRivalryMetrics {
  /** Rivalry-domain executions (heat shifts). */
  escalations: number;
  /** Mean size of the pair table passed into each heya review — unfiltered
   *  in the baseline architecture, so this approximates league-wide pairs. */
  meanPairsConsideredPerReview: number;
  /** Weeks where a raw heya id entered the matchmaking-target channel
   *  (type-confused with pair keys) — derived from focus_rival plan weeks. */
  targetTypeConfusionEvents: number;
  /** L5 — torikumi influence registrations (SCHEDULING_WHISPERS events). */
  influenceRegistrations: number;
}

/** L5 — meta-adaptation lever measurements. */
export interface NpcProbeMetaMetrics {
  /** NPC oyakata holding a committed embrace_meta posture at end-of-sim. */
  committedEmbraceCount: number;
  /** NPC oyakata holding a committed counter_meta posture at end-of-sim. */
  committedCounterCount: number;
  /** Distinct roster-target SHIFT positions across committed heyas — keyed
   *  on the lever shift alone, so archetype baselines never confound the
   *  read. A league holding both postures measures 2 (+1 embrace, −1
   *  counter); one posture measures 1; no commitments measure 0. */
  distinctRosterBands: number;
}

export interface NpcProbeCognitionMetrics {
  /** Oyakata mood transitions (zero in the baseline — mood never moves). */
  moodTransitionEvents: number;
  /** Memory observations written across all NPC oyakata. */
  observationsWritten: number;
  /** Heya-weeks skipped by the per-heya cadence schedule. */
  rotationSkips: number;
  /** Urgency-triggered reviews of rotation-skipped heyas (the C6 wakeup
   *  mechanism; zero in the pre-L2 baseline, which had no wakeup mechanism). */
  wakeups: number;
  /** L6 — distinct target moods across OYAKATA_MOOD_SHIFT events league-wide. */
  distinctMoodsShifted: number;
  /** L6 — attribution evidence: portfolio-selected intents with declared
   *  expectations recorded into the outcome ring. */
  attributionRecordsCreated: number;
  /** L6 — checkpoint evaluations performed across the horizon. */
  attributionCheckpointsEvaluated: number;
  /** L6 — evidence consolidated into learningStats, by classification. */
  learningStatsTotals: {
    attempts: number;
    consistent: number;
    contradicted: number;
    confounded: number;
  };
  /** L6 — in-flight outcome records at end-of-sim (max across oyakata). */
  maxOutcomeRingOccupancy: number;
  /** L6 — max per-oyakata memory JSON bytes at the year-1 boundary census. */
  year1MaxMemoryBytes: number;
  /** L6 — max per-oyakata memory JSON bytes at end-of-sim. */
  finalMaxMemoryBytes: number;
}


// === L8 — calibration, hardening, closure metric family =======================

export interface NpcProbeL8Metrics {
  /** Heyas present 10+ census-years with zero executed decisions — spec: count = 0. */
  zombieStableCount: number;
  /** Longest consecutive presence-year run with zero decisions, any heya. */
  maxDecisionFreeRunYears: number;
  /** Active rikishi population at the first census. */
  initialActivePopulation: number;
  /** Active rikishi population at the final census. */
  finalActivePopulation: number;
  /** final / initial — demographic collapse guard (E6 floor 0.85). */
  populationRatio: number;
  /** Max share of heyas with negative funds across censuses. */
  maxNegativeFundsShare: number;
  /** Share of heyas with negative funds at the final census. */
  finalNegativeFundsShare: number;
  /** Transfer-domain intent executions per year, league-wide mean (L4B band reference). */
  transferExecutionsPerYearMean: number;
  /** Transfer completions per year league-wide — the canonical L4B band unit. */
  transferCompletionsPerYearMean: number;
  /** canon §15 failure-mode episodes — counts, unbounded (>= 4yr) counts, longest runs. */
  overreactionEpisodes: number;
  overreactionUnbounded: number;
  overreactionMaxRunYears: number;
  stagnationEpisodes: number;
  stagnationUnbounded: number;
  stagnationMaxRunYears: number;
  foreignDeadlockEpisodes: number;
  foreignDeadlockUnbounded: number;
  foreignDeadlockMaxRunYears: number;
  delayedAusterityEpisodes: number;
  delayedAusterityUnbounded: number;
  delayedAusterityMaxRunYears: number;
  /** Share of NPC_MANAGER_DECISION events carrying L7 explanation context. */
  explanationCoverageShare: number;
  /** Coverage over MATERIAL events (non-minor / foreign signings) — the contract's object. */
  materialExplanationCoverageShare: number;
  /** Distinct plan families started in the final two years — sustained diversity. */
  distinctPlanFamiliesFinalYears: number;
  /** Per-archetype execution volume per census heya-year — fingerprint dimension. */
  archetypeExecPerHeyaYear: Record<string, number>;
  /** Per-archetype domain shares (archetype -> domain -> share of executions). */
  archetypeDomainShares: Record<string, Record<string, number>>;
  /** Per-archetype mean plan starts per census heya-year — strategic tempo dimension. */
  archetypePlanStartsPerHeyaYear: Record<string, number>;
  /** Census heya-year denominators per archetype. */
  archetypeHeyaYears: Record<string, number>;
  /** Occupancy at the FINAL year census — the equilibrium read. */
  finalYearForeignOccupancyShare: number;
  /** Foreign rikishi headcount league-wide at the final year census. */
  finalYearForeignHeadcount: number;
  /** Count of archetype pairs whose fingerprint vectors are inseparable — spec: 0. */
  inseparableArchetypePairs: number;
}

export interface NpcProbeSeedMetrics {
  seed: string;
  planMetrics: NpcProbePlanMetrics;
  actionMetrics: NpcProbeActionMetrics;
  recruitmentMetrics: NpcProbeRecruitmentMetrics;
  financeMetrics: NpcProbeFinanceMetrics;
  rivalryMetrics: NpcProbeRivalryMetrics;
  cognitionMetrics: NpcProbeCognitionMetrics;
  metaMetrics: NpcProbeMetaMetrics;
  l8Metrics: NpcProbeL8Metrics;
}

// === Artifact =================================================================

export type NpcProbeAssertionOp = "eq" | "lt" | "gt" | "within" | "present";

export interface NpcProbeAssertion {
  /** Dotted path into the artifact, e.g. perSeed.0.cognitionMetrics.wakeups. */
  key: string;
  op: NpcProbeAssertionOp;
  value: unknown;
  pass: boolean;
}

export interface NpcProbeArtifact {
  schemaVersion: number;
  generatedAt: string;
  gitCommit: string;
  seeds: string[];
  horizonYears: number;
  perSeed: NpcProbeSeedMetrics[];
  assertions: NpcProbeAssertion[];
  /** L4A cross-seed archetype-variance evidence — pooled because per-seed
   *  dispatch counts are sparse (the spec's seeded-tolerance anticipation). */
  crossSeedMetrics: {
    /** Chi-square SHAPE statistic of pooled dispatches vs the census-
     *  proportional null — "chi-square-ish" exactly as the lane spec phrases
     *  it, not a rigorous multinomial test (repeat dispatches per heya are
     *  not independent draws). */
    archetypeDispatchChiSquare: number;
    /** Pooled dispatches per pooled census-heya, keyed by archetype. */
    pooledDispatchRateByArchetype: Record<string, number>;
    /** Raw pooled dispatch counts keyed by archetype. */
    pooledDispatchesByArchetype: Record<string, number>;
  };
}

// === Factories ================================================================

export function createEmptySeedMetrics(seed: string): NpcProbeSeedMetrics {
  return {
    seed,
    planMetrics: {
      startsByPlanId: {},
      completionsByPlanId: {},
      abandonsByPlanId: {},
      meanPlanAgeAtReplanWeeks: {},
      statusQuoShare: 0,
      stallPenaltyEvents: 0,
    },
    actionMetrics: {
      executionsByDomain: {},
      cooldownBlocks: 0,
      reserveBlocks: 0,
      contradictoryPostureEvents: 0,
      monthlyWeeklySpendCollisions: 0,
    },
    recruitmentMetrics: {
      npcSigningsTotal: 0,
      systemBackfillShare: 0,
      scoutMissionsDispatched: 0,
      scoutMissionsByArchetype: {},
      scoutMissionRatePerHeyaByArchetype: {},
      meanNpcCensusByArchetype: {},
      foreignSlotOccupancyShare: 0,
      meanSigningBidYen: 0,
    },
    financeMetrics: {
      insolvencyEvents: 0,
      rescueEventsByType: { bridge_grant: 0, faction_appeal: 0, sponsor_drive: 0, bridge_loan: 0 },
      meanWealthGini: 0,
      closures: 0,
      mergers: 0,
      runwayBandMismatchCount: 0,
    },
    rivalryMetrics: {
      escalations: 0,
      meanPairsConsideredPerReview: 0,
      targetTypeConfusionEvents: 0,
      influenceRegistrations: 0,
    },
    metaMetrics: {
      committedEmbraceCount: 0,
      committedCounterCount: 0,
      distinctRosterBands: 0,
    },
    cognitionMetrics: {
      moodTransitionEvents: 0,
      observationsWritten: 0,
      rotationSkips: 0,
      wakeups: 0,
      distinctMoodsShifted: 0,
      attributionRecordsCreated: 0,
      attributionCheckpointsEvaluated: 0,
      learningStatsTotals: { attempts: 0, consistent: 0, contradicted: 0, confounded: 0 },
      maxOutcomeRingOccupancy: 0,
      year1MaxMemoryBytes: 0,
      finalMaxMemoryBytes: 0,
    },
    l8Metrics: {
      zombieStableCount: 0,
      maxDecisionFreeRunYears: 0,
      initialActivePopulation: 0,
      finalActivePopulation: 0,
      populationRatio: 0,
      maxNegativeFundsShare: 0,
      finalNegativeFundsShare: 0,
      transferExecutionsPerYearMean: 0,
      transferCompletionsPerYearMean: 0,
      overreactionEpisodes: 0,
      overreactionUnbounded: 0,
      overreactionMaxRunYears: 0,
      stagnationEpisodes: 0,
      stagnationUnbounded: 0,
      stagnationMaxRunYears: 0,
      foreignDeadlockEpisodes: 0,
      foreignDeadlockUnbounded: 0,
      foreignDeadlockMaxRunYears: 0,
      delayedAusterityEpisodes: 0,
      delayedAusterityUnbounded: 0,
      delayedAusterityMaxRunYears: 0,
      explanationCoverageShare: 0,
      materialExplanationCoverageShare: 0,
      distinctPlanFamiliesFinalYears: 0,
      finalYearForeignOccupancyShare: 0,
      finalYearForeignHeadcount: 0,
      archetypeExecPerHeyaYear: {},
      archetypeDomainShares: {},
      archetypePlanStartsPerHeyaYear: {},
      archetypeHeyaYears: {},
      inseparableArchetypePairs: 0,
    },
  };
}

// === Assertion evaluation =====================================================

function resolvePath(root: unknown, key: string): { found: boolean; value: unknown } {
  let node: unknown = root;
  for (const part of key.split(".")) {
    if (node === null || typeof node !== "object") return { found: false, value: undefined };
    if (Array.isArray(node)) {
      const idx = Number(part);
      if (!Number.isInteger(idx) || idx < 0 || idx >= node.length) {
        return { found: false, value: undefined };
      }
      node = node[idx];
    } else {
      if (!(part in (node as Record<string, unknown>))) return { found: false, value: undefined };
      node = (node as Record<string, unknown>)[part];
    }
  }
  return { found: true, value: node };
}

/** Evaluate one assertion against a metrics object. Unresolvable paths fail
 *  every operator except being reported as absent for `present`. */
export function evaluateAssertion(
  root: unknown,
  key: string,
  op: NpcProbeAssertionOp,
  value: unknown
): boolean {
  const resolved = resolvePath(root, key);
  if (op === "present") return resolved.found && resolved.value !== undefined;
  if (!resolved.found) return false;
  const actual = resolved.value;
  if (typeof actual !== "number") return false;
  switch (op) {
    case "eq":
      return actual === value;
    case "gt":
      return typeof value === "number" && actual > value;
    case "lt":
      return typeof value === "number" && actual < value;
    case "within":
      return (
        Array.isArray(value) &&
        value.length === 2 &&
        typeof value[0] === "number" &&
        typeof value[1] === "number" &&
        actual >= value[0] &&
        actual <= value[1]
      );
    default:
      return false;
  }
}

// === Validation ===============================================================

const ASSERTION_OPS: readonly string[] = ["eq", "lt", "gt", "within", "present"];

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function checkNumberRecord(
  v: unknown,
  path: string,
  errors: string[],
  opts: { requiredKeys?: string[] } = {}
): void {
  if (!isRecord(v)) {
    errors.push(`${path}: expected object`);
    return;
  }
  for (const key of opts.requiredKeys ?? []) {
    if (!(key in v)) errors.push(`${path}.${key}: missing required key`);
  }
  for (const [k, val] of Object.entries(v)) {
    if (typeof val !== "number" || !Number.isFinite(val)) {
      errors.push(`${path}.${k}: expected finite number, got ${typeof val}`);
    }
  }
}

function checkFamily(
  seed: unknown,
  family: string,
  check: (f: Record<string, unknown>, path: string) => void,
  errors: string[]
): void {
  if (!isRecord(seed)) return;
  const f = seed[family];
  const path = `perSeed[].${family}`;
  if (!isRecord(f)) {
    errors.push(`${path}: missing or not an object`);
    return;
  }
  check(f, path);
}

function num(f: Record<string, unknown>, key: string, path: string, errors: string[]): void {
  if (typeof f[key] !== "number" || !Number.isFinite(f[key] as number)) {
    errors.push(`${path}.${key}: expected finite number, got ${typeof f[key]}`);
  }
}

/** Structural validation of a probe artifact. Returns every violation found —
 *  validation never throws on malformed input. */
export function validateNpcProbeArtifact(input: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!isRecord(input)) return { valid: false, errors: ["artifact: not an object"] };

  if (input.schemaVersion !== NPC_PROBE_SCHEMA_VERSION) {
    errors.push(
      `schemaVersion: expected ${NPC_PROBE_SCHEMA_VERSION}, got ${JSON.stringify(input.schemaVersion)}`
    );
  }
  if (typeof input.generatedAt !== "string") errors.push("generatedAt: expected string");
  if (typeof input.gitCommit !== "string") errors.push("gitCommit: expected string");
  if (!Array.isArray(input.seeds) || input.seeds.length === 0) {
    errors.push("seeds: expected non-empty array");
  }
  if (typeof input.horizonYears !== "number") errors.push("horizonYears: expected number");

  if (!Array.isArray(input.perSeed) || input.perSeed.length === 0) {
    errors.push("perSeed: expected non-empty array");
  } else {
    for (const [i, seedEntry] of (input.perSeed as unknown[]).entries()) {
      if (!isRecord(seedEntry)) {
        errors.push(`perSeed[${i}]: not an object`);
        continue;
      }
      if (typeof seedEntry.seed !== "string") errors.push(`perSeed[${i}].seed: expected string`);

      checkFamily(seedEntry, "planMetrics", (f, path) => {
        checkNumberRecord(f.startsByPlanId, `${path}.startsByPlanId`, errors);
        checkNumberRecord(f.completionsByPlanId, `${path}.completionsByPlanId`, errors);
        checkNumberRecord(f.abandonsByPlanId, `${path}.abandonsByPlanId`, errors);
        checkNumberRecord(f.meanPlanAgeAtReplanWeeks, `${path}.meanPlanAgeAtReplanWeeks`, errors);
        num(f, "statusQuoShare", path, errors);
        num(f, "stallPenaltyEvents", path, errors);
      }, errors);

      checkFamily(seedEntry, "actionMetrics", (f, path) => {
        checkNumberRecord(f.executionsByDomain, `${path}.executionsByDomain`, errors);
        num(f, "cooldownBlocks", path, errors);
        num(f, "reserveBlocks", path, errors);
        num(f, "contradictoryPostureEvents", path, errors);
        num(f, "monthlyWeeklySpendCollisions", path, errors);
      }, errors);

      checkFamily(seedEntry, "recruitmentMetrics", (f, path) => {
        num(f, "npcSigningsTotal", path, errors);
        num(f, "systemBackfillShare", path, errors);
        num(f, "scoutMissionsDispatched", path, errors);
        checkNumberRecord(f.scoutMissionsByArchetype, `${path}.scoutMissionsByArchetype`, errors);
        checkNumberRecord(f.scoutMissionRatePerHeyaByArchetype, `${path}.scoutMissionRatePerHeyaByArchetype`, errors);
        num(f, "foreignSlotOccupancyShare", path, errors);
        num(f, "meanSigningBidYen", path, errors);
      }, errors);

      checkFamily(seedEntry, "financeMetrics", (f, path) => {
        checkNumberRecord(f.rescueEventsByType, `${path}.rescueEventsByType`, errors, {
          requiredKeys: ["bridge_grant", "faction_appeal", "sponsor_drive"],
        });
        num(f, "insolvencyEvents", path, errors);
        num(f, "meanWealthGini", path, errors);
        num(f, "closures", path, errors);
        num(f, "mergers", path, errors);
        num(f, "runwayBandMismatchCount", path, errors);
      }, errors);

      checkFamily(seedEntry, "rivalryMetrics", (f, path) => {
        num(f, "escalations", path, errors);
        num(f, "meanPairsConsideredPerReview", path, errors);
        num(f, "targetTypeConfusionEvents", path, errors);
        num(f, "influenceRegistrations", path, errors);
      }, errors);

      checkFamily(seedEntry, "metaMetrics", (f, path) => {
        num(f, "committedEmbraceCount", path, errors);
        num(f, "committedCounterCount", path, errors);
        num(f, "distinctRosterBands", path, errors);
      }, errors);

      checkFamily(seedEntry, "cognitionMetrics", (f, path) => {
        num(f, "moodTransitionEvents", path, errors);
        num(f, "observationsWritten", path, errors);
        num(f, "rotationSkips", path, errors);
        num(f, "wakeups", path, errors);
        num(f, "distinctMoodsShifted", path, errors);
        num(f, "attributionRecordsCreated", path, errors);
        num(f, "attributionCheckpointsEvaluated", path, errors);
        num(f, "maxOutcomeRingOccupancy", path, errors);
        num(f, "year1MaxMemoryBytes", path, errors);
        num(f, "finalMaxMemoryBytes", path, errors);
      }, errors);

      checkFamily(seedEntry, "l8Metrics", (f, path) => {
        for (const key of [
          "zombieStableCount", "maxDecisionFreeRunYears",
          "initialActivePopulation", "finalActivePopulation", "populationRatio",
          "maxNegativeFundsShare", "finalNegativeFundsShare",
          "transferExecutionsPerYearMean", "transferCompletionsPerYearMean",
          "overreactionEpisodes", "overreactionUnbounded", "overreactionMaxRunYears",
          "stagnationEpisodes", "stagnationUnbounded", "stagnationMaxRunYears",
          "foreignDeadlockEpisodes", "foreignDeadlockUnbounded", "foreignDeadlockMaxRunYears",
          "delayedAusterityEpisodes", "delayedAusterityUnbounded", "delayedAusterityMaxRunYears",
          "explanationCoverageShare", "materialExplanationCoverageShare", "distinctPlanFamiliesFinalYears",
          "inseparableArchetypePairs",
          "finalYearForeignOccupancyShare", "finalYearForeignHeadcount",
        ]) {
          num(f, key, path, errors);
        }
        checkNumberRecord(f.archetypeExecPerHeyaYear, `${path}.archetypeExecPerHeyaYear`, errors);
        checkNumberRecord(f.archetypePlanStartsPerHeyaYear, `${path}.archetypePlanStartsPerHeyaYear`, errors);
        checkNumberRecord(f.archetypeHeyaYears, `${path}.archetypeHeyaYears`, errors);
        if (!isRecord(f.archetypeDomainShares)) {
          errors.push(`${path}.archetypeDomainShares: expected object`);
        } else {
          for (const [arch, shares] of Object.entries(f.archetypeDomainShares)) {
            checkNumberRecord(shares, `${path}.archetypeDomainShares.${arch}`, errors);
          }
        }
      }, errors);
    }
  }

  if (!Array.isArray(input.assertions)) {
    errors.push("assertions: expected array");
  } else {
    for (const [i, a] of (input.assertions as unknown[]).entries()) {
      if (!isRecord(a)) {
        errors.push(`assertions[${i}]: not an object`);
        continue;
      }
      if (typeof a.key !== "string") errors.push(`assertions[${i}].key: expected string`);
      if (!ASSERTION_OPS.includes(a.op as string)) {
        errors.push(`assertions[${i}].op: expected one of ${ASSERTION_OPS.join("/")}`);
      }
      if (typeof a.pass !== "boolean") errors.push(`assertions[${i}].pass: expected boolean`);
    }
  }

  return { valid: errors.length === 0, errors };
}
