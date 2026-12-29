/**
 * phase01_week_npc_ai.ts
 * =======================
 * Pipeline Phase: NPC Management AI.
 *
 * Responsibilities:
 * 1. Build perception snapshots for all NPC stables.
 * 2. Consolidate oyakata memory.
 * 3. Run decision workers (Training, Scouting, Personnel).
 * 4. Apply management decisions purely to the world state.
 */

import type { WorldState } from "@/engine/types/world";
import type { DeepPartial, Id } from "@/engine/types/common";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";
import type { MetaAdaptation } from "@/engine/npc/ArchetypeAdaptation";
import type { NPCWeeklyDecision } from "@/engine/npc/npcTypes";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { diffToPatch } from "@/engine/utils/patchDiff";
import type { StateImpact } from "@/engine/core/StateImpact";
import { getRikishi, getNPCHeyas } from "@/engine/core/queries";
import { dedupeIdList } from "@/engine/core/idIntegrity";
import { buildPerceptionSnapshot } from "@/engine/npc/perception";
import { buildLeaguePerception } from "@/engine/npc/LeaguePerception";
import { buildAIContext } from "@/engine/npc/contextBuilder";
import { createPlan } from "@/engine/npc/StrategicPlanner";
import { makeNPCWeeklyDecision } from "@/engine/npc/weekly";

import {
  getMemory,
  setActivePlan,
  archiveActivePlan,
  recordDecision,
} from "@/engine/npc/MemoryStore";
import { evaluatePlanOutcome, planPrimaryMetricOrdinal, planContextTags } from "@/engine/npc/planOutcomes";
import { evaluateAdaptation, COUNTER_FAMILY } from "@/engine/npc/ArchetypeAdaptation";
import { metaLeverDirectives } from "@/engine/npc/metaLeverDirectives";
import { RIVALRY_HEAT_SIMMERING_MAX } from "@/constants/engine/generation";
import { composeRivalriesStatePatch } from "@/engine/narrative/rivalry/targets";
import type { AIContext, AIPlan } from "@/engine/npc/types";
import { handleNPCMediaEvent, resolveNPCCrisis } from "@/engine/npc/handlers";
import {
  consolidateOyakataMemoryPure,
  applyNPCDecisionPure,
  collectManagementDecisionEvents,
  collectStrategyShiftEvents,
} from "@/engine/tick/phases/npc_ai/index";
import { assignMentor } from "@/engine/legacy/lineage";
import { MentorshipService } from "@/engine/training/MentorshipService";
import { RANK_HIERARCHY } from "@/engine/banzuke/rankHierarchy";
import { SparringService } from "@/engine/training/SparringService";
import type { Rikishi } from "@/engine/types/rikishi";
import type { SparringChemistry, SparringPair, SparringState } from "@/engine/types/training";
import {
  evaluateCadence,
  evaluateWakeupTriggers,
} from "@/engine/npc/cognition/cadence";
import {
  buildCadenceContext,
  buildReplanContext,
  evaluatePlanTransition,
  projectHeyaPolicy,
  arbitrateWeeklyReview,
  updateCognitionState,
} from "@/engine/npc/cognition/kernel";
import { buildFinanceAssessment, L1_INTERIM_RESERVE_TARGET_MONTHS } from "@/engine/npc/cognition/stateAssessment";
import { composeDecisionExplanation, executeAgentDecisions } from "@/engine/npc/execution";
import { resolveNPCRequest, applyRequestOutcome } from "@/engine/npc/agency/requests";
import type { RikishiRequest } from "@/engine/npc/agency/types";
import { electFactionPostures } from "@/engine/npc/factions";
import type { IchimonName, FactionPosture } from "@/engine/types/economy";
import { npcDiag } from "@/engine/npc/decisionDiagnostics";
import { evaluateMoodForReview } from "@/engine/npc/cognition/moodTransitions";
import { confirmTrajectoryWithMemory } from "@/engine/npc/cognition/observationMemory";
import {
  evaluateAttributionCheckpoints,
  emptyLearningStats,
  evictOutcomeRing,
  createOutcomeRecord,
  recordAttempt,
  resolveMetricValue,
  INTENT_EXPECTATIONS,
} from "@/engine/npc/cognition/attribution";

/**
 * Fold an impact's segment-channel writes into an overlay world — copy-on-write,
 * never mutating the shared nested objects (overlay.recruitment IS the input
 * world's recruitment under shallow copy). Extracted module-level so the phase
 * body stays inside the function-length budget.
 */
function absorbSegmentChannels(overlay: WorldState, impact: StateImpact): void {
  if (impact.recruitmentUpdates) {
    overlay.recruitment = { ...overlay.recruitment, ...impact.recruitmentUpdates };
  }
  if (impact.runtimeUpdates) {
    overlay.runtime = { ...overlay.runtime, ...impact.runtimeUpdates };
  }
  if (impact.economyUpdates) {
    overlay.economy = { ...overlay.economy, ...impact.economyUpdates };
  }
  if (impact.historyUpdates) {
    overlay.history = { ...overlay.history, ...impact.historyUpdates };
  }
  if (impact.trainingUpdates) {
    overlay.training = { ...(overlay.training ?? {}), ...impact.trainingUpdates };
  }
  if (impact.competitionUpdates) {
    overlay.competition = { ...(overlay.competition ?? {}), ...impact.competitionUpdates };
  }
  if (impact.decisionsUpdates) {
    overlay.decisions = { ...(overlay.decisions ?? {}), ...impact.decisionsUpdates };
  }
  if (impact.narrativeUpdates) {
    // L8 — capture the pre-absorption rivalriesState BEFORE the shallow
    // spread: escalation writes are sparse per-key patches, and replacing
    // the overlay registry with just the patched keys would leave every
    // subsequent intra-phase portfolio build and target validation reading
    // a near-empty registry (measured: 483 rejected escalations/yr). The
    // key-by-key composition below mirrors batch deep-union exactly.
    const rivBaseBefore = (overlay.narrative ?? {}).rivalriesState;
    overlay.narrative = {
      ...(overlay.narrative ?? {}),
      ...impact.narrativeUpdates,
    };
    const rivPatch = impact.narrativeUpdates.rivalriesState;
    if (rivPatch) {
      overlay.narrative = {
        ...overlay.narrative,
        rivalriesState: composeRivalriesStatePatch(rivBaseBefore, rivPatch),
      };
    }
  }
}

/**
 * Weekly NPC heya AI phase — mentors, sparring pairs, training and roster decisions for non-player stables.
 */
export function phase01_week_npc_ai(world: WorldState): StateImpact {
  const builder = createImpactBuilder("phase01_week_npc_ai");

  // World-field overlay: producers that compute read-modify-write snapshots
  // (npcBidPolicies, rivalriesState, pendingExhibitions, myosekiMarket,
  // governanceLog, mediaState) must read `overlay` — the phase base plus every
  // world field merged so far — or their snapshots clobber each other under
  // last-write-wins merge (npcBidPolicies lost all but the last heya's entry;
  // media rulings re-resolved weekly; myoseki purchases reverted while funds
  // stayed debited). `mergeAbsorb` folds each merged impact's world fields
  // back into `overlay` so the next producer's snapshot composes on top.
  const overlay = { ...world };
  const mergeAbsorb = (b: ReturnType<typeof createImpactBuilder>, impact: StateImpact): void => {
    b.merge(impact);
    if (impact.worldFields) Object.assign(overlay, impact.worldFields);
    // Segment channels compose into the overlay's nested substructures —
    // copy-on-write, never Object.assign into the shared nested object
    // (overlay.recruitment IS world.recruitment by shallow copy; mutating
    // it would corrupt the input world).
    absorbSegmentChannels(overlay, impact);
  };

  const leaguePerception = buildLeaguePerception(world);

  const allNpcHeyas = getNPCHeyas(world);

  electAndPublishFactionPostures(world, leaguePerception, builder);

  // WS4 — pending rikishi requests awaiting NPC resolution this week.
  const agencyRequests = world.decisions.pendingRikishiRequests ?? [];
  const resolvedRequestIds = new Set<string>();

  const perceptionWrites: Record<Id, ReturnType<typeof buildPerceptionSnapshot>> = {};

  // Sparring pairs accumulate across heyas into ONE working map — written
  // once after the loop (see below). Reading world.training?.sparringPairs per heya
  // and writing the whole field back meant last-write-wins per impact.
  const sparringMap = new Map(world.training?.sparringPairs ?? []);
  let sparringDirty = false;

  for (const heya of allNpcHeyas) {
    const oyakata = heya.oyakataId ? world.oyakata.get(heya.oyakataId) : undefined;
    if (!oyakata) continue;

    // C6 cadence — per-heya review scheduling replaces positional slicing.
    // Full sweeps (active_basho / month boundary) are intrinsic to the
    // cadence evaluation; wakeup triggers force review of rotation-skipped
    // heyas. Skipped heyas cost nothing beyond this evaluation.
    const cadenceCtx = buildCadenceContext(world, heya, oyakata);
    const cadence = evaluateCadence(cadenceCtx);
    // Probe telemetry — non-behavioral. rotation_skip counts heya-weeks the
    // cadence skips; wakeup_review counts trigger-forced reviews of
    // rotation-skipped heyas (the C6 mechanism the baseline lacked).
    if (!cadence.review) {
      npcDiag("rotation_skip");
      continue;
    }
    if (cadence.wakeup) npcDiag("wakeup_review");
    const crisisTriggerActive = evaluateWakeupTriggers(cadenceCtx);

    const perception = buildPerceptionSnapshot(world, heya.id);
    perceptionWrites[heya.id] = perception;

    sparringDirty =
      processReviewingHeya(
        world,
        overlay,
        heya,
        oyakata,
        perception,
        leaguePerception,
        cadence,
        cadenceCtx.injuredShare,
        crisisTriggerActive,
        agencyRequests,
        resolvedRequestIds,
        sparringMap,
        builder,
        mergeAbsorb
      ) || sparringDirty;
  }

  // Sparring assignments were accumulated into one map across heyas — a
  // per-heya updateWorldField wrote from the ORIGINAL base world each time,
  // so only the last heya's pairs survived. Write the accumulated map once.
  if (sparringDirty) {
    builder.updateTraining({ sparringPairs: sparringMap });
  }

  if (resolvedRequestIds.size > 0) {
    builder.updateDecisions({
      pendingRikishiRequests: agencyRequests.filter((q) => !resolvedRequestIds.has(q.id)),
    });
  }

  // Populate the declared-but-never-written perception cache so downstream
  // reads (getCachedPerception, buildFinanciallyFragileHeyas) hit real data.
  builder.updateRecruitment({
    perceptionCache: {
      ...world.recruitment.perceptionCache,
      ...perceptionWrites,
    },
  });

  // L8 perf — rivalry escalations write MINIMAL patches inside this phase so
  // deep-union merge composes small objects instead of recursively walking
  // the ~9k-key registry per escalation. Segment-channel APPLICATION is
  // shallow field replacement, so the merged channel must be materialized
  // back into complete snapshots here — otherwise every unpatched pair
  // would be dropped at apply time. Exactness: pairs entries are complete
  // per-key objects in every write, so base-overlay composition is
  // identical to what batch deep-union would have produced from full
  // snapshots (no deletions ever occur inside this phase).
  const built = builder.build();
  const rivPatch = built.narrativeUpdates?.rivalriesState;
  const rivBase = world.narrative.rivalriesState;
  if (rivPatch && rivBase) {
    built.narrativeUpdates = {
      ...built.narrativeUpdates,
      rivalriesState: composeRivalriesStatePatch(rivBase, rivPatch),
    };
  }
  return built;
}

/**
 * Per-heya weekly processing after the cadence gate: memory consolidation,
 * the kernel-mediated review, decision-impact merge, bookkeeping, and the
 * mentor/sparring maintenance passes. Returns whether sparring state changed.
 */
function processReviewingHeya(
  world: WorldState,
  overlay: WorldState,
  heya: Heya,
  oyakata: Oyakata,
  perception: ReturnType<typeof buildPerceptionSnapshot>,
  leaguePerception: ReturnType<typeof buildLeaguePerception>,
  cadence: ReturnType<typeof evaluateCadence>,
  injuredShare: number,
  crisisTriggerActive: boolean,
  agencyRequests: RikishiRequest[],
  resolvedRequestIds: Set<string>,
  sparringMap: Map<Id, SparringState>,
  builder: ReturnType<typeof createImpactBuilder>,
  mergeAbsorb: (b: ReturnType<typeof createImpactBuilder>, impact: StateImpact) => void
): boolean {
  // Persona hydration is generation-time immutable since the canonical
  // schema migration (L1) — no weekly quirk/flag writes remain. Memory
  // consolidation is the only per-week persona maintenance.
  const nextOya = { ...oyakata };
  nextOya.memory = consolidateOyakataMemoryPure(world, nextOya, perception);

  // C2/C4 — one exact finance assessment per review, hoisted here so both
  // the mood driver scan and the kernel review read the identical truth.
  const financeAssessment = buildFinanceAssessment(world, heya.id, {
    reserveTargetMonths: L1_INTERIM_RESERVE_TARGET_MONTHS,
  });

  // L6/C8 — the mood transition recomputes at the START of the review from
  // the current mood + drivers (canon ordering), replacing the dead
  // pass-through write path. The fresh mood must reach this review's own
  // cognition: the canonical weighting channel (projectHeyaPolicy) reads
  // nextOya directly, and the persona reads inside the decision pipeline
  // read the overlay — propagate copy-on-write when the mood changed.
  applyMoodReviewTransition(world, overlay, heya, nextOya, financeAssessment, builder);

  // L6/C7 — outcome attribution checkpoints evaluate at review start: due
  // records classify their metric movement (consistent/contradicted/
  // confounded exactly), evidence consolidates into learningStats, and
  // completed records retire out of the in-flight ring.
  {
    const memory = nextOya.memory ?? getMemory(nextOya, world.week);
    const outcomes = memory.actionOutcomes ?? [];
    if (outcomes.length > 0) {
      // The rotation-gap input measures actual review activity in the window:
      // portfolioLog entries exist for every review week regardless of plan
      // state (decisionHistory only records plan-active weeks — measuring off
      // it made the gap structurally total and every outcome confounded).
      // Entries carry cyclic week+year — absolute encoding for cross-year.
      const reviewWeeksInHorizon = (selectedAbs: number, nowAbs: number): number => {
        let count = 0;
        const seen = new Set<number>();
        for (const entry of memory.cognitionState?.portfolioLog ?? []) {
          const abs = entry.year * 64 + entry.week;
          if (abs > selectedAbs && abs <= nowAbs && !seen.has(abs)) {
            seen.add(abs);
            count++;
          }
        }
        return count;
      };
      const evalResult = evaluateAttributionCheckpoints(
        world,
        heya,
        outcomes,
        memory.learningStats ?? emptyLearningStats(),
        financeAssessment.runwayMonths,
        reviewWeeksInHorizon
      );
      if (evalResult.evaluatedCount > 0) {
        npcDiag("attribution_evaluated", evalResult.evaluatedCount);
        nextOya.memory = {
          ...memory,
          actionOutcomes: evalResult.records,
          learningStats: evalResult.stats,
        };
      }
    }
  }

  const aiCtx: AIContext = buildAIContext(world, heya.id, nextOya, leaguePerception, perception);

  const { decision, adaptation, currentPlan } = runKernelReview(
    world,
    overlay,
    heya,
    oyakata,
    nextOya,
    aiCtx,
    cadence,
    injuredShare,
    crisisTriggerActive,
    agencyRequests,
    resolvedRequestIds,
    builder,
    mergeAbsorb,
    financeAssessment
  );

  // The decision carries the side-effect layer (npcBidPolicies, exhibition
  // and kyujo handling, diet, degeiko) — agent execution itself is deferred
  // and dispatched inside the kernel review.
  mergeAbsorb(builder, decision.impact);

  overlayBidPolicyBias(overlay, heya.id, adaptation, decision, builder);

  foldExecutionCooldowns(world, nextOya, decision);

  applyPostDecisionBookkeeping(
    overlay,
    heya,
    nextOya,
    currentPlan,
    decision,
    builder,
    mergeAbsorb
  );

  writeOyakataMinimalPatch(builder, nextOya, oyakata);

  // Member list is shared by mentors + sparring assignment — build once
  // per heya instead of twice (dedupeIdList + a map.get per member).
  const members: Rikishi[] = [];
  for (const id of dedupeIdList(heya.rikishiIds ?? []) ?? []) {
    const r = getRikishi(world, id);
    if (r) members.push(r);
  }

  maybeAssignNPCMentors(world, heya, members, builder);
  return maybeAssignNPCSparringPairs(world, heya, members, builder, sparringMap);
}

/**
 * One heya's kernel-mediated weekly review: finance assessment → policy
 * projection → plan transition → decision building (deferred execution) →
 * portfolio arbitration → posture persistence → filtered dispatch → cognition
 * state write-back. Returns the decision for downstream bookkeeping.
 */
function runKernelReview(
  world: WorldState,
  overlay: WorldState,
  heya: Heya,
  oyakata: Oyakata,
  nextOya: Oyakata,
  aiCtx: AIContext,
  cadence: ReturnType<typeof evaluateCadence>,
  injuredShare: number,
  crisisTriggerActive: boolean,
  agencyRequests: RikishiRequest[],
  resolvedRequestIds: Set<string>,
  builder: ReturnType<typeof createImpactBuilder>,
  mergeAbsorb: (b: ReturnType<typeof createImpactBuilder>, impact: StateImpact) => void,
  hoistedFinanceAssessment?: ReturnType<typeof buildFinanceAssessment>
): { decision: NPCWeeklyDecision; adaptation: MetaAdaptation; currentPlan: AIPlan | undefined } {
  // C2/C4 — one exact finance assessment per review; the policy projection
  // reads its runway/trajectory and the arbiter enforces the policy floor.
  // Hoisted by the caller since L6 — the mood driver scan reads the same
  // truth before the review begins.
  const financeAssessment =
    hoistedFinanceAssessment ??
    buildFinanceAssessment(world, heya.id, {
      reserveTargetMonths: L1_INTERIM_RESERVE_TARGET_MONTHS,
    });
  // L6/C8 — perception-observation consumer: remembered runway distress
  // blocks premature trajectory confirmation. One improving week does not
  // read as "improving" while the memory of the crisis persists.
  financeAssessment.trajectory = confirmTrajectoryWithMemory(
    financeAssessment.trajectory,
    nextOya.memory?.observations,
    world.week
  );
  const policy = projectHeyaPolicy(world, heya, nextOya, financeAssessment, crisisTriggerActive);

  const currentPlan = resolveActivePlan(world, heya, nextOya, aiCtx, builder, financeAssessment);

  const decision = makeNPCWeeklyDecision(overlay, heya.id, currentPlan, {
    deferAgentExecution: true,
  });

  const adaptation = applyMetaAdaptation(world, heya, nextOya, decision);
  emitAdaptationCommit(heya.id, adaptation, builder);

  // WS4 — the oyakata answers pending rikishi requests by archetype BEFORE
  // the decision applies, so granted rest feeds the protect list.
  resolveAgencyRequests(world, heya, nextOya, decision, agencyRequests, resolvedRequestIds, builder);

  // C5 — the cognition kernel arbitrates the evaluators' flagged decisions
  // as ONE portfolio: nothing executes unless selected.
  const incumbentIntensity = world.training?.heyaStates?.get(heya.id)?.activeProfile?.intensity;
  const incumbentBidPolicy = world.recruitment.npcBidPolicies?.[heya.id];
  const review = arbitrateWeeklyReview({
    world: overlay,
    heya,
    oyakata: nextOya,
    decision,
    finance: financeAssessment,
    cadence,
    policy,
    incumbentIntensity,
    incumbentBidPolicy,
    injuredShare,
  });
  // Posture persistence: unselected posture intents mean no change.
  decision.trainingIntensity = review.trainingIntensity;
  // L6 — the selected-intent count feeds decisionHistory execution-gated
  // stall semantics.
  decision.executedIntentCount = review.portfolio.selected.length;

  applyNPCDecisionPure(world, builder, decision);

  // Dispatch: only portfolio-selected agent decisions execute. The C13
  // explanation context — what was perceived, what constraint mattered, and
  // the correlation id joining the decision to its outcome attribution —
  // rides into the emitted decision events (L7).
  const explanationContext = composeDecisionExplanation(
    financeAssessment,
    review.portfolio,
    nextOya.mood
  );
  mergeAbsorb(
    builder,
    executeAgentDecisions(overlay, heya.id, review.filteredAgentDecisions, nextOya, explanationContext)
  );

  // L6/C7 — outcome attribution record creation: selected intents whose
  // action kinds declare metric expectations join the in-flight ring with
  // baselines captured NOW. Vetoed/deferred intents never produce records —
  // the vetoed invariant is structural (nothing to evaluate because nothing
  // ran), and the classification layer guards it again exactly.
  {
    const memory = nextOya.memory ?? getMemory(nextOya, world.week);
    const ring = [...(memory.actionOutcomes ?? [])];
    let stats = memory.learningStats ?? emptyLearningStats();
    let created = 0;
    for (const sel of review.portfolio.selected) {
      const intent = sel.intent;
      const declared = INTENT_EXPECTATIONS[intent.actionKind];
      if (!declared || declared.length === 0) continue;
      const deltas = declared.map((d) => ({
        metricKey: d.metricKey,
        baseline: resolveMetricValue(world, heya.id, d.metricKey, financeAssessment.runwayMonths),
      }));
      if (deltas.every((d) => d.baseline === undefined)) continue; // unmeasurable — no evidence possible
      ring.push(
        createOutcomeRecord({
          correlationId: review.portfolio.correlationId,
          intentId: intent.intentId,
          domain: intent.domain,
          actionKind: intent.actionKind,
          targetRef: intent.targetRef,
          week: world.week,
          year: world.year,
          executionStatus: "executed",
          expectedMetricDeltas: deltas,
        })
      );
      stats = recordAttempt(stats, intent.domain, true);
      created++;
    }
    if (created > 0) {
      npcDiag("attribution_records_created", created); // probe telemetry — non-behavioral
      nextOya.memory = {
        ...memory,
        actionOutcomes: evictOutcomeRing(ring),
        learningStats: stats,
      };
    }
  }

  // C5/C6 persistence — portfolio log, posture records, cadence anchor.
  nextOya.memory = {
    ...(nextOya.memory ?? getMemory(nextOya, world.week)),
    cognitionState: updateCognitionState(
      nextOya.memory?.cognitionState ?? oyakata.memory?.cognitionState,
      review.portfolio,
      cadence,
      policy,
      review.postureUpdates,
      financeAssessment.trajectory
    ),
  };
  return { decision, adaptation, currentPlan };
}

/**
 * Resolve the oyakata's active strategic plan for the week: replan when stale
 * or absent, archiving the outgoing plan's measured outcome first.
 */
function resolveActivePlan(
  world: WorldState,
  heya: Heya,
  nextOya: Oyakata,
  aiCtx: AIContext,
  builder: ReturnType<typeof createImpactBuilder>,
  finance: ReturnType<typeof buildFinanceAssessment>
): AIPlan | undefined {
  const activePlan = nextOya.memory?.activePlan;

  // C7 — horizon commitment replaces the 8-week blanket: plans run their
  // estimated horizon, extend once under improvement, break early only on
  // the enumerated interruption triggers.
  const replanCtx = buildReplanContext(world, heya, nextOya, aiCtx, finance);
  const { transition } = evaluatePlanTransition(replanCtx);
  // Probe telemetry — non-behavioral. L8 plan-churn forensics: attribute every
  // replan to its exact cause so overreaction-episode triage measures the
  // trigger composition instead of guessing.
  if (transition.action === "replan") {
    if (!replanCtx.activePlan) npcDiag("replan_cause:no_plan");
    else if (
      replanCtx.runwayCriticalOrDesperate &&
      replanCtx.activePlan.planId !== "financial_consolidation"
    ) npcDiag("replan_cause:runway");
    else if (replanCtx.rosterBelowDemographicFloor) npcDiag("replan_cause:roster_floor");
    else if (replanCtx.sanctionedOrProbation) npcDiag("replan_cause:governance");
    else if (replanCtx.forcedSuccessionRisk) npcDiag("replan_cause:succession");
    else npcDiag("replan_cause:horizon_or_displacement");
  } else if (transition.action === "extend") {
    npcDiag("replan_cause:extended");
  }

  if (transition.action === "extend" && activePlan) {
    const extended: AIPlan = {
      ...activePlan,
      estimatedWeeks: transition.newEstimatedWeeks,
      extendedOnce: true,
    };
    nextOya.memory = setActivePlan(
      nextOya.memory ?? getMemory(nextOya, world.week),
      extended,
      world.week
    );
    return extended;
  }

  const needsReplan = transition.action === "replan";
  let currentPlan = activePlan;
  if (needsReplan || !currentPlan) {
    if (activePlan) {
      // Archive the outgoing plan with its measured outcome so future
      // plan scoring can learn from it (scoreWithMemory).
      const outcome = evaluatePlanOutcome(world, heya.id, activePlan);
      nextOya.memory = archiveActivePlan(
        nextOya.memory ?? getMemory(nextOya, world.week),
        outcome.outcome,
        outcome.summary,
        world.week,
        // L6 — the failure-context fingerprint: future scoring weights this
        // outcome by overlap with the then-current context.
        planContextTags({
          runwayBand: finance.band,
          scandalActive: (heya.scandalScore ?? 0) > 0,
          governanceStatus: heya.governanceStatus ?? "good_standing",
        })
      );
      aiCtx.memory = nextOya.memory;
    }
    const newPlan = createPlan(aiCtx);
    if (newPlan) {
      nextOya.memory = setActivePlan(
        nextOya.memory ?? getMemory(nextOya, world.week),
        newPlan,
        world.week
      );
      currentPlan = newPlan;
      builder.logEvent(
        "STRATEGY_SHIFT",
        "ai_plan_change",
        {
          heyaId: heya.id,
          planId: newPlan.planId,
          previousPlanId: activePlan?.planId,
          reasoning: newPlan.reasoning.join(" | "),
        },
        { heyaId: heya.id, importance: "minor" }
      );
    }
  }
  return currentPlan;
}

/**
 * Auto-assign mentors for non-player heya.
 * Uses the same canonical eligibility and lineage path as the player UI.
 */
function maybeAssignNPCMentors(
  world: WorldState,
  heya: Heya,
  members: Rikishi[],
  builder: ReturnType<typeof createImpactBuilder>
): void {
  const active: Rikishi[] = [];
  const apprentices: Rikishi[] = [];
  for (const r of members) {
    if (r.isRetired || r.injured) continue;
    active.push(r);
    if (!r.mentorId && !RANK_HIERARCHY[r.rank]?.isSekitori) {
      apprentices.push(r);
    }
  }

  if (apprentices.length === 0) return;

  const mentors = active;

  for (const apprentice of apprentices) {
    let bestMentor = null;
    let maxTechnique = -Infinity;

    for (const m of mentors) {
      if (m.id !== apprentice.id && MentorshipService.canMentor(m, apprentice)) {
        if (m.stats.technique > maxTechnique) {
          maxTechnique = m.stats.technique;
          bestMentor = m;
        }
      }
    }

    if (!bestMentor) continue;

    const mentor = bestMentor;
    const result = assignMentor(world, apprentice.id, mentor.id);
    if (result.ok && result.impact) {
      builder.merge(result.impact);
      builder.logEvent(
        "LIFECYCLE_EVENT",
        "narrative",
        {
          rikishiId: apprentice.id,
          heyaId: heya.id,
          status: "mentor_assigned",
          mentorId: mentor.id,
        },
        { rikishiId: apprentice.id, heyaId: heya.id }
      );
    }
  }
}

const CHEMISTRY_SCORE: Record<SparringChemistry, number> = {
  friction: 3,
  neutral: 2,
  rut: 1,
};

/**
 * Auto-assign sparring pairs for non-player heya.
 * Scores each potential pair by chemistry + stat gap, then greedily pairs
 * highest-scoring candidates first.
 */
function maybeAssignNPCSparringPairs(
  world: WorldState,
  heya: Heya,
  members: Rikishi[],
  builder: ReturnType<typeof createImpactBuilder>,
  sparringMap: Map<Id, SparringState>
): boolean {
  // Gather already-paired ids — read the accumulated map, not the base world,
  // so pairs assigned earlier this same week are respected.
  const existingState = sparringMap.get(heya.id);
  const pairedIds = new Set<string>();
  if (existingState) {
    for (const key in existingState.pairs) {
      if (Object.prototype.hasOwnProperty.call(existingState.pairs, key)) {
        const pair = existingState.pairs[key];
        pairedIds.add(pair.aId);
        pairedIds.add(pair.bId);
      }
    }
  }

  // Single-pass filter: exclude retired, injured, and already-paired rikishi
  const eligible: Rikishi[] = [];
  for (const r of members) {
    if (r.isRetired || r.injured) continue;
    if (pairedIds.has(r.id)) continue;
    eligible.push(r);
  }
  if (eligible.length < 2) return false;

  // Score all potential pairs (chemistry is pure — carry it through so the
  // assignment pass doesn't recompute it per accepted pair)
  const candidates: { a: Rikishi; b: Rikishi; chemistry: SparringChemistry; score: number }[] = [];
  for (let i = 0; i < eligible.length; i++) {
    for (let j = i + 1; j < eligible.length; j++) {
      const a = eligible[i];
      const b = eligible[j];
      if (!SparringService.canSpar(a, b)) continue;
      const chemistry = SparringService.calculateChemistry(a, b);
      const chemScore = CHEMISTRY_SCORE[chemistry];
      const statGap = Math.abs(a.stats.power - b.stats.power);
      const statGapBonus = Math.min(3, Math.floor(statGap / 20));
      candidates.push({ a, b, chemistry, score: chemScore + statGapBonus });
    }
  }

  candidates.sort((x, y) => y.score - x.score);

  const assignedIds = new Set<string>();
  const currentWeek = world.calendar?.currentWeek ?? 0;
  const newPairs: SparringPair[] = [];

  for (const { a, b, chemistry } of candidates) {
    if (assignedIds.has(a.id) || assignedIds.has(b.id)) continue;
    newPairs.push({
      key: SparringService.makePairKey(a.id, b.id),
      aId: a.id,
      bId: b.id,
      chemistry,
      weeksActive: 0,
      establishedWeek: currentWeek,
    });
    assignedIds.add(a.id);
    assignedIds.add(b.id);

    builder.logEvent(
      "LIFECYCLE_EVENT",
      "narrative",
      {
        heyaId: heya.id,
        aId: a.id,
        bId: b.id,
        status: "sparring_pair_assigned",
      },
      { heyaId: heya.id, rikishiId: a.id }
    );
  }

  if (newPairs.length > 0) {
    const baseState: SparringState = existingState
      ? { ...existingState, pairs: { ...existingState.pairs } }
      : { heyaId: heya.id, pairs: {} };
    for (const pair of newPairs) {
      baseState.pairs[pair.key] = pair;
    }
    sparringMap.set(heya.id, baseState);
    return true;
  }
  return false;
}

/**
 * WS2 — Meta-drift adaptation (canon §§8–11). Lag-gated posture
 * commits drive real levers: recovery emphasis, scouting urgency, and
 * recruitment family bias. State persists on oyakata.memory.
 */
function applyMetaAdaptation(
  world: WorldState,
  heya: Heya,
  nextOya: Oyakata,
  decision: NPCWeeklyDecision
): MetaAdaptation {
  const { state: metaAdaptState, adaptation } = evaluateAdaptation(world, heya.id);
  if (adaptation.reasoning.length) decision.reasoning.push(...adaptation.reasoning);
  if (adaptation.recoveryOverride) {
    decision.recovery = adaptation.recoveryOverride;
  }
  nextOya.memory = {
    ...(nextOya.memory ?? getMemory(nextOya, world.week)),
    metaAdaptation: metaAdaptState,
  };
  return adaptation;
}

/**
 * WS7 — surface adaptation commits so the NPC feed can show rival
 * managers reacting to meta drift (canon §§8–11 surfacing contract).
 */
function emitAdaptationCommit(
  heyaId: Id,
  adaptation: MetaAdaptation,
  builder: ReturnType<typeof createImpactBuilder>
): void {
  if (adaptation.posture === "none" && !adaptation.recoveryOverride) return;
  builder.logEvent(
    "NPC_MANAGER_DECISION",
    "ai_decision",
    {
      heyaId,
      category: "meta",
      domain: "meta_adaptation",
      decision:
        adaptation.posture === "counter_meta"
          ? `Counter-meta posture vs ${String(adaptation.bidFamilyBias?.family ?? "meta")}`
          : adaptation.posture === "embrace_meta"
            ? `Embracing the ${String(adaptation.bidFamilyBias?.family ?? "dominant")} meta`
            : "Elevated recovery focus in a punishing era",
      executed: true,
    },
    { heyaId, importance: "minor" }
  );
}

/**
 * WS5 — ichimon posture election: league-wide, heya-independent, so it runs
 * every week regardless of NPC rotation. Emits a canonical event only on
 * an actual posture change (no weekly spam).
 */
function electAndPublishFactionPostures(
  world: WorldState,
  leaguePerception: ReturnType<typeof buildLeaguePerception>,
  builder: ReturnType<typeof createImpactBuilder>
): void {
  const elected = electFactionPostures(world, leaguePerception);
  const prevPostures = world.economy.factionPostures ?? {};
  for (const [ichimon, fp] of Object.entries(elected) as [IchimonName, FactionPosture][]) {
    if (prevPostures[ichimon]?.posture === fp.posture) continue;
    builder.logEvent(
      "GOVERNANCE_RULING",
      "discipline",
      {
        incident: "faction_posture",
        faction: ichimon,
        posture: fp.posture,
        targetHeyaId: fp.targetHeyaId,
        reason: `The ${ichimon} ichimon shifts to a ${fp.posture} posture.`,
      },
      { importance: "minor" }
    );
  }
  if (Object.keys(elected).length > 0) {
    builder.updateEconomy({ factionPostures: elected });
  }
}

/**
 * C11.5 — the heated-rivalry counter-style distortion. When a heya-level
 * rivalry runs heated+ (heat ≥ 40), recruitment bids skew toward candidates
 * whose style counters the RIVAL STABLE's dominant family at ×1.3 — the
 * grudge-armament channel. Returns undefined when no heated rivalry exists
 * or the rival's style texture is unreadable.
 */
function rivalryCounterBiasFor(
  world: WorldState,
  heyaId: Id
): { family: "push" | "belt" | "speed" | "trick"; weight: number } | undefined {
  const pairs = world.narrative.rivalriesState?.heyaRivalryPairs;
  if (!pairs) return undefined;
  let rivalId: Id | undefined;
  let maxHeat = RIVALRY_HEAT_SIMMERING_MAX - 1;
  for (const p of Object.values(pairs)) {
    if ((p.heyaAId === heyaId || p.heyaBId === heyaId) && p.heat > maxHeat) {
      maxHeat = p.heat;
      rivalId = p.heyaAId === heyaId ? p.heyaBId : p.heyaAId;
    }
  }
  if (!rivalId) return undefined;
  // Rival stable's dominant family across its active sekitori — established
  // rikishi fight in public; style texture is observational, not fog-covered.
  const rival = world.heyas.get(rivalId);
  if (!rival) return undefined;
  const totals: Record<string, number> = { push: 0, belt: 0, speed: 0, trick: 0 };
  let counted = 0;
  for (const rid of rival.rikishiIds ?? []) {
    const r = world.rikishi.get(rid);
    if (!r || r.isRetired) continue;
    if (r.division !== "makuuchi" && r.division !== "juryo") continue;
    const fp = r.combatProfile?.familyPreferences;
    if (!fp) continue;
    const dominant = (Object.entries(fp) as [string, number][]).sort((a, b) => b[1] - a[1])[0];
    if (dominant) {
      totals[dominant[0]] = (totals[dominant[0]] ?? 0) + 1;
      counted++;
    }
  }
  if (counted === 0) return undefined;
  const rivalFamily = (
    Object.entries(totals) as ["push" | "belt" | "speed" | "trick", number][]
  ).sort((a, b) => b[1] - a[1])[0][0];
  return { family: COUNTER_FAMILY[rivalFamily], weight: 0.3 };
}

/**
 * Overlay the meta-adaptation family bias onto the heya's standing bid
 * policy. worldFields is last-write-wins, so this runs after the merge;
 * the bias is cleared when the posture lapses.
 */
function overlayBidPolicyBias(
  overlay: WorldState,
  heyaId: Id,
  adaptation: MetaAdaptation,
  decision: NPCWeeklyDecision,
  builder: ReturnType<typeof createImpactBuilder>
): void {
  const policies = {
    ...(decision.impact.recruitmentUpdates?.npcBidPolicies ??
      overlay.recruitment.npcBidPolicies ??
      {}),
  };
  const cur = policies[heyaId];
  if (!cur) return;
  // Compose the bias channels in one pass: the meta-adaptation family bias
  // (WS2), the C11.5 heated-rivalry counter-style distortion, and the L5
  // foreign-slot usage strategy. Each fades the week its driver lapses.
  const counterBias = rivalryCounterBiasFor(overlay, heyaId);
  // L5 meta-lever 4 — derive the foreign-style target from the committed
  // posture through the single derivation point.
  const heya = overlay.heyas.get(heyaId);
  const oya = heya?.oyakataId ? overlay.oyakata.get(heya.oyakataId) : undefined;
  const foreignTarget = metaLeverDirectives(
    oya?.memory?.metaAdaptation?.committedPosture,
    oya?.memory?.metaAdaptation?.committedFamily
  ).foreignStyleTarget;
  const next = { ...cur };
  if (adaptation.bidFamilyBias) next.familyBias = adaptation.bidFamilyBias;
  else delete next.familyBias;
  if (counterBias) next.rivalryCounterBias = counterBias;
  else delete next.rivalryCounterBias;
  if (foreignTarget) next.foreignStyleTarget = foreignTarget;
  else delete next.foreignStyleTarget;
  if (
    JSON.stringify(next.familyBias ?? null) !== JSON.stringify(cur.familyBias ?? null) ||
    JSON.stringify(next.rivalryCounterBias ?? null) !== JSON.stringify(cur.rivalryCounterBias ?? null) ||
    next.foreignStyleTarget !== cur.foreignStyleTarget
  ) {
    policies[heyaId] = next;
    builder.updateRecruitment({ npcBidPolicies: policies });
    overlay.recruitment.npcBidPolicies = policies;
  }
}

/**
 * WS4 — the oyakata answers pending rikishi requests by archetype BEFORE the
 * decision applies, so granted rest feeds the protect list.
 */
function resolveAgencyRequests(
  world: WorldState,
  heya: Heya,
  nextOya: Oyakata,
  decision: NPCWeeklyDecision,
  agencyRequests: RikishiRequest[],
  resolvedRequestIds: Set<string>,
  builder: ReturnType<typeof createImpactBuilder>
): void {
  const protectSet = new Set(decision.individualProtects ?? []);
  for (const request of agencyRequests) {
    if (request.heyaId !== heya.id || resolvedRequestIds.has(request.id)) continue;
    const granted = resolveNPCRequest(world, heya, nextOya, request) === "grant";
    if (granted && request.type === "request_rest") {
      decision.individualProtects ??= [];
      if (!protectSet.has(request.rikishiId)) {
        decision.individualProtects.push(request.rikishiId);
        protectSet.add(request.rikishiId);
      }
    }
    applyRequestOutcome(world, builder, request, granted);
    resolvedRequestIds.add(request.id);
  }
}

/**
 * Post-decision bookkeeping for one NPC heya: plan memory, mood,
 * scouting-priority map, decision/shift events, and autonomous
 * crisis/media resolution via the NPC agents.
 */
function applyPostDecisionBookkeeping(
  world: WorldState,
  heya: Heya,
  nextOya: Oyakata,
  currentPlan: AIPlan | undefined,
  decision: NPCWeeklyDecision,
  builder: ReturnType<typeof createImpactBuilder>,
  mergeAbsorb: (b: ReturnType<typeof createImpactBuilder>, impact: StateImpact) => void
): void {
  if (currentPlan) {
    nextOya.memory = recordDecision(
      nextOya.memory ?? getMemory(nextOya, world.week),
      world.year,
      world.week,
      `Plan ${currentPlan.planId}: intensity ${decision.trainingIntensity}`,
      currentPlan.planId,
      planPrimaryMetricOrdinal(world, heya.id, currentPlan.planId),
      // L6 — stall evidence requires execution: the count of portfolio-
      // selected intents this review (execution-gate approximation —
      // documented; per-intent execution feedback does not exist yet).
      decision.executedIntentCount ?? 0
    );
  }

  // L6/C8 — mood is written at the START of the review by the real
  // transition function (applyMoodReviewTransition); the dead pass-through
  // that used to copy decision.mood here is gone.
  collectManagementDecisionEvents(heya.id, decision, builder);
  collectStrategyShiftEvents(heya.id, decision, builder);

  // Resolve any active crisis autonomously via the CrisisAgent.
  if (heya.activeCrisis) {
    mergeAbsorb(builder, resolveNPCCrisis(world, heya.id, heya.activeCrisis));
  }

  // Handle media events for NPCs via the MediaAgent (actor-scoped
  // effects; rulings already resolved by anyone are skipped). `world` is the
  // field overlay here: each handleNPCMediaEvent snapshot must see the
  // actorChoice markings and pressure writes of the events merged before it.
  if (world.economy.governanceLog) {
    for (const event of world.economy.governanceLog) {
      if (event.heyaId !== heya.id) continue;
      if (event.playerChoice || event.actorChoice) continue;
      const severity =
        event.severity === "high" || event.severity === "terminal"
          ? "major"
          : event.severity === "medium"
            ? "moderate"
            : "minor";
      mergeAbsorb(
        builder,
        handleNPCMediaEvent(world, heya.id, event.id, event.incident ?? event.type, severity).impact
      );
    }
  }
}

/**
 * executeAgentDecisions stamps lastExecutedAt onto the pre-consolidation
 * memory snapshot. Fold the cooldown stamps into nextOya.memory so the
 * final updateOyakata doesn't overwrite them.
 */
/** Minimal-patch oyakata write (D6 write-volume extinction): the full-clone
 *  write cost ~32 leaves per NPC heya per week at 93.7% no-op — 30/66 weekly
 *  patches were fully redundant. `nextOya` is a shallow clone chain mutated
 *  purely by key reassignment (verified: persona keys are reference-stable,
 *  memory/mood/cooldowns are rebuilt fresh). diffToPatch recurses into the
 *  memory structure — top-level diffing alone still wrote
 *  coreDirectives/planHistory/opponentModels at 100% no-op whenever any
 *  sibling memory leaf changed. */
function writeOyakataMinimalPatch(
  builder: ReturnType<typeof createImpactBuilder>,
  nextOya: Oyakata,
  baseOyakata: Oyakata
): void {
  const oyaPatch = diffToPatch(nextOya, baseOyakata);
  if (oyaPatch !== undefined) {
    builder.updateOyakata(nextOya.id, oyaPatch as DeepPartial<Oyakata>);
  }
}

/**
 * L6/C8 — evaluate the mood transition for one reviewing heya and write the
 * result onto the per-review oyakata copy. Emits OYAKATA_MOOD_SHIFT on
 * change (the event the dead pass-through never produced) and propagates
 * the copy into the overlay — copy-on-write per the overlay discipline — so
 * the same review's decision pipeline reads the fresh mood.
 */
function applyMoodReviewTransition(
  world: WorldState,
  overlay: WorldState,
  heya: Heya,
  nextOya: Oyakata,
  financeAssessment: ReturnType<typeof buildFinanceAssessment>,
  builder: ReturnType<typeof createImpactBuilder>
): void {
  // grudges may name heyas or oyakatas — resolve to stables (same algebra
  // as the rivalry agent's grudge keys).
  const grudgedHeyaIds = new Set<Id>();
  for (const g of nextOya.grudges ?? []) {
    if (world.heyas.has(g)) grudgedHeyaIds.add(g);
    else {
      const oya = world.oyakata.get(g);
      if (oya?.heyaId) grudgedHeyaIds.add(oya.heyaId);
    }
  }
  // scandal-major driver: a major scandal event for this heya this week.
  // Perf: events are chronological — scan backwards with early exit at the
  // week boundary instead of a full-log queryEvents scan per heya-review.
  // Semantics identical: same type/importance/heya/week predicate.
  const scandalMajorThisWindow = (() => {
    const log = world.narrative.events?.log;
    if (!log?.length) return false;
    const wk = world.week;
    const yr = world.year;
    for (let i = log.length - 1; i >= 0; i--) {
      const e = log[i];
      if (e.year < yr || (e.year === yr && (e.week ?? 0) < wk)) break;
      if (
        e.heyaId === heya.id &&
        e.year === yr &&
        e.week === wk &&
        (e.importance === "major" || e.importance === "headline") &&
        e.type.includes("SCANDAL")
      ) return true;
    }
    return false;
  })();

  const result = evaluateMoodForReview(world, heya, nextOya, nextOya.memory?.moodState, {
    financeBand: financeAssessment.band,
    financeTrajectory: financeAssessment.trajectory,
    grudgedHeyaIds,
    scandalMajorThisWindow,
  });

  const oldMood = nextOya.mood ?? "content";
  nextOya.mood = result.mood;
  nextOya.memory = {
    ...(nextOya.memory ?? getMemory(nextOya, world.week)),
    moodState: result.state,
  };

  if (result.mood !== oldMood) {
    npcDiag("mood_transition"); // probe telemetry — non-behavioral
    builder.logEvent(
      "OYAKATA_MOOD_SHIFT",
      "narrative",
      {
        oldMood,
        newMood: result.mood,
        drivers: result.driversFired.map((d) => d.kind).join(","),
      },
      { heyaId: heya.id }
    );
    // propagate so the same review's persona reads the fresh mood — the
    // overlay's oyakata Map is shared with the base world, so copy-on-write
    // first (once per phase; later writes reuse the copy).
    if (!(overlay.oyakata instanceof Map) || overlay.oyakata === world.oyakata) {
      overlay.oyakata = new Map(overlay.oyakata);
    }
    overlay.oyakata.set(nextOya.id, nextOya);
  }
}

function foldExecutionCooldowns(
  world: WorldState,
  nextOya: Oyakata,
  decision: NPCWeeklyDecision
): void {
  const execOyaUpdate = decision.impact.entities?.oyakataUpdates?.get(nextOya.id) as
    { memory?: { lastExecutedAt?: Record<string, number> } } | undefined;
  if (execOyaUpdate?.memory?.lastExecutedAt) {
    nextOya.memory = {
      ...(nextOya.memory ?? getMemory(nextOya, world.week)),
      lastExecutedAt: execOyaUpdate.memory.lastExecutedAt,
    };
  }
}
