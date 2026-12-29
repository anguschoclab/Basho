/**
 * kernel.ts — the managerial cognition kernel driver
 * (plan-d4440296c7a233a4 §4 L2).
 *
 * Wires the pure cognition modules into the live weekly loop: cadence inputs,
 * policy projection, intent production, portfolio arbitration, dispatch
 * filtering, posture persistence, and decision-record persistence. Heuristics
 * inside the existing evaluators are unchanged — the kernel decides WHICH of
 * their flagged decisions actually execute.
 */
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";
import type { AgentDecisions, NPCWeeklyDecision } from "@/engine/npc/npcTypes";
import type { AIContext } from "@/engine/npc/types";
import type { TrainingIntensity } from "@/engine/types/training";
import { evaluateCadence, type CadenceContext, type CadenceDecision } from "@/engine/npc/cognition/cadence";
import { evaluateReplan, type ReplanContext, type ReplanDecision } from "@/engine/npc/cognition/replanRules";
import { projectPolicyProfile, type ManagerPolicyProfile } from "@/engine/npc/cognition/policyProfile";
import { arbitratePortfolio, type ArbitrationInput } from "@/engine/npc/cognition/portfolioArbiter";
import { produceActionIntents, producePostureIntents, produceBidPostureIntent } from "@/engine/npc/cognition/intentProducers";
import { PORTFOLIO_LOG_CAP, type CognitionState, type ManagerialIntent, type PortfolioDecision } from "@/engine/npc/cognition/intents";
import type { FinanceAssessment } from "@/engine/npc/cognition/stateAssessment";
import { getRikishi } from "@/engine/core/queries";
import { getHeyaRosterTarget } from "@/engine/generation/RecruitmentController";
import { RIVALRY_HEAT_SIMMERING_MAX } from "@/constants/engine/generation";
import { metaLeverDirectives } from "@/engine/npc/metaLeverDirectives";
import { evaluatePlanOutcome, planPrimaryMetricOrdinal } from "@/engine/npc/planOutcomes";
import { scorePlanTemplates } from "@/engine/npc/StrategicPlanner";
import { learningEvidenceMultiplier } from "@/engine/npc/cognition/attribution";
import { REPLAN_EXTENSION_FRACTION, REPLAN_ROSTER_COLLAPSE_MARGIN } from "@/constants/engine/cognition";

/* ── Cadence input derivation ──────────────────────────────────────────── */

function injuredShareOfRoster(world: WorldState, heya: Heya): number {
  const ids = heya.rikishiIds ?? [];
  if (ids.length === 0) return 0;
  let injured = 0;
  for (const id of ids) {
    const r = getRikishi(world, id);
    if (r && !r.isRetired && (r.injured || r.isKyujo)) injured++;
  }
  return injured / ids.length;
}

function anyKadobanInRoster(world: WorldState, heya: Heya): boolean {
  for (const id of heya.rikishiIds ?? []) {
    if (world.competition.ozekiKadoban?.[id]?.isKadoban === true) return true;
  }
  return false;
}

function hasExpiringRequest(world: WorldState, heya: Heya): boolean {
  const week = world.calendar?.currentWeek ?? world.week ?? 0;
  for (const req of world.decisions.pendingRikishiRequests ?? []) {
    if (req.heyaId !== heya.id) continue;
    const deadline = (req as { deadlineWeek?: number }).deadlineWeek;
    if (deadline !== undefined) {
      if (deadline - week <= 2) return true;
      continue;
    }
    // No explicit deadline channel exists — but "expiring" implies AGE, not
    // mere existence. Requests are generated weekly upstream of this phase,
    // so treating a same-week creation as expiring meant every restless
    // rikishi instantly woke their heya and the rotation never engaged.
    // A request becomes wakeup-worthy after sitting unhandled for a full
    // week — fresh ones can wait for the scheduled review at worst one
    // rotation cycle out.
    if (week - (req.createdWeek ?? week) >= 1) return true;
  }
  return false;
}

/** Derive the C6 cadence context for one heya — exact inputs where cheaply
 *  computable, documented conservative baselines for exotic structural ones. */
export function buildCadenceContext(world: WorldState, heya: Heya, oyakata: Oyakata): CadenceContext {
  return {
    week: world.calendar?.currentWeek ?? world.week ?? 0,
    year: world.year,
    cyclePhase: world.cyclePhase,
    isMonthBoundary: world.transientContext?.boundaries?.monthBoundary === true,
    nextReviewWeek: oyakata.memory?.cognitionState?.nextReviewWeek,
    runwayBand: heya.runwayBand ?? "secure",
    funds: heya.funds,
    activeCrisisPresent: heya.activeCrisis !== undefined && heya.activeCrisis !== null,
    governanceStatus: heya.governanceStatus ?? "good_standing",
    // Baseline false — the sanctioned/probation steady-state trigger covers
    // the dominant cases; the transient new-sanction nuance is L6 depth.
    newSanctionSinceLastReview: false,
    injuredShare: injuredShareOfRoster(world, heya),
    anyKadoban: anyKadobanInRoster(world, heya),
    // Baseline false — promotion windows live inside basho weeks, which are
    // already full sweeps; rotation gaps never cover them.
    ozekiPromotionWindow: false,
    successionMandatory: oyakata.successionReadiness === "mandatory",
    oyakataAge: oyakata.age ?? 50,
    hasDesignatedSuccessor: oyakata.successorCandidateId !== undefined,
    pendingRequestExpiringWithin2Weeks: hasExpiringRequest(world, heya),
    foreignMaterializationSlotChange: false,
  };
}

/** Evaluate cadence for one heya — exported for the phase loop. */
export function evaluateHeyaCadence(world: WorldState, heya: Heya, oyakata: Oyakata): CadenceDecision {
  return evaluateCadence(buildCadenceContext(world, heya, oyakata));
}

/* ── Policy projection input derivation ────────────────────────────────── */

function governancePressureOf(heya: Heya): "none" | "watch" | "active" | "crisis" {
  const scandal = heya.scandalScore ?? 0;
  const status = heya.governanceStatus ?? "good_standing";
  if (status === "sanctioned" || scandal >= 70) return "crisis";
  if (status === "probation" || (scandal >= 40 && scandal <= 69)) return "active";
  if (status === "warning" || (scandal >= 20 && scandal <= 39)) return "watch";
  return "none";
}

function rivalryHeatPressure(world: WorldState, heya: Heya, oyakata: Oyakata): number {
  let maxHeat = 0;
  for (const p of Object.values(world.narrative.rivalriesState?.heyaRivalryPairs ?? {})) {
    if ((p.heyaAId === heya.id || p.heyaBId === heya.id) && p.heat > maxHeat) {
      maxHeat = p.heat;
    }
  }
  return (maxHeat / 100) * (oyakata.rivalrySensitivity ?? 0.5);
}

/** C11.5 — any heya-level rivalry at heated+ (heat ≥ 40). */
function heatedRivalryActive(world: WorldState, heya: Heya): boolean {
  for (const p of Object.values(world.narrative.rivalriesState?.heyaRivalryPairs ?? {})) {
    if ((p.heyaAId === heya.id || p.heyaBId === heya.id) && p.heat >= RIVALRY_HEAT_SIMMERING_MAX) {
      return true;
    }
  }
  return false;
}

export function foreignPipelineOpen(world: WorldState, heya: Heya): boolean {
  for (const id of heya.rikishiIds ?? []) {
    const r = getRikishi(world, id);
    if (r && !r.isRetired && r.citizenshipStatus === "foreign") return true;
  }
  return false;
}

/** Project the C4 policy profile for one heya's review. */
export function projectHeyaPolicy(
  world: WorldState,
  heya: Heya,
  oyakata: Oyakata,
  finance: FinanceAssessment,
  crisisTriggerActive: boolean
): ManagerPolicyProfile {
  const cognition = oyakata.memory?.cognitionState;
  return projectPolicyProfile({
    traits: oyakata.traits,
    archetype: oyakata.archetype,
    mood: oyakata.mood ?? "content",
    governancePressure: governancePressureOf(heya),
    crisisTriggerActive,
    runwayMonths: finance.runwayMonths,
    runwayTrajectory: finance.trajectory,
    decliningRunwayStreak: cognition?.decliningRunwayStreak ?? 0,
    priorSpendingPosture: cognition?.spendingPosture,
    pipelineOpen: foreignPipelineOpen(world, heya),
    rivalryHeatPressure: rivalryHeatPressure(world, heya, oyakata),
    heatedRivalryActive: heatedRivalryActive(world, heya),
    metaRosterTargetShift: metaLeverDirectives(
      oyakata.memory?.metaAdaptation?.committedPosture,
      oyakata.memory?.metaAdaptation?.committedFamily
    ).rosterTargetShift,
    legacyCulturalMomentum: heya.legacyModifier?.culturalMomentum,
    legacyBashoRemaining: heya.legacyModifier?.bashoRemaining,
  });
}

/* ── Replan input derivation (C7) ──────────────────────────────────────── */

function primaryMetricImproved(world: WorldState, heya: Heya, oyakata: Oyakata): boolean {
  const plan = oyakata.memory?.activePlan;
  if (!plan) return false;
  const history = oyakata.memory?.decisionHistory ?? [];
  let baseline: number | undefined;
  for (const entry of history) {
    if (entry.planId === plan.planId && entry.metricOrdinal !== undefined) {
      baseline = entry.metricOrdinal;
      break;
    }
  }
  if (baseline === undefined) return false;
  return planPrimaryMetricOrdinal(world, heya.id, plan.planId) > baseline;
}

/** Build the exact C7 replan context for the active plan. */
export function buildReplanContext(
  world: WorldState,
  heya: Heya,
  oyakata: Oyakata,
  aiCtx: AIContext,
  finance: FinanceAssessment
): ReplanContext {
  const plan = oyakata.memory?.activePlan;
  const scores = scorePlanTemplates(aiCtx);
  const rosterSize = (heya.rikishiIds ?? []).length;
  const demographicFloor = getHeyaRosterTarget(heya);
  return {
    week: world.calendar?.currentWeek ?? world.week ?? 0,
    activePlan: plan
      ? {
          planId: plan.planId,
          estimatedWeeks: plan.estimatedWeeks,
          startedWeek: plan.startedWeek,
          extendedOnce: plan.extendedOnce === true,
        }
      : undefined,
    primaryMetricImprovedWithinTrailing2Basho: primaryMetricImproved(world, heya, oyakata),
    planGoalsUnmet: plan ? evaluatePlanOutcome(world, heya.id, plan).outcome !== "success" : true,
    runwayCriticalOrDesperate: finance.band === "critical" || finance.band === "desperate",
    sanctionedOrProbation:
      heya.governanceStatus === "sanctioned" || heya.governanceStatus === "probation",
    // Baseline false — core-subject tracking is attribution depth (L6 scope).
    planCoreSubjectDeparted: false,
    forcedSuccessionRisk: oyakata.successionReadiness === "mandatory",
    rosterBelowDemographicFloor: rosterSize < demographicFloor - REPLAN_ROSTER_COLLAPSE_MARGIN,
    statusQuoBestChallengerScore: scores.bestNonStatusQuoScore,
    statusQuoIncumbentScore: scores.statusQuoScore,
  };
}

export type PlanTransition =
  | { action: "keep" }
  | { action: "extend"; newEstimatedWeeks: number }
  | { action: "replan" };

/** Evaluate the C7 plan transition — replaces the 8-week blanket shouldReplan. */
export function evaluatePlanTransition(ctx: ReplanContext): { decision: ReplanDecision; transition: PlanTransition } {
  const decision = evaluateReplan(ctx);
  if (decision.extendPlan && ctx.activePlan) {
    const extension = Math.ceil(ctx.activePlan.estimatedWeeks * REPLAN_EXTENSION_FRACTION);
    return {
      decision,
      transition: { action: "extend", newEstimatedWeeks: ctx.activePlan.estimatedWeeks + extension },
    };
  }
  return { decision, transition: { action: decision.replan ? "replan" : "keep" } };
}

/* ── Portfolio arbitration ─────────────────────────────────────────────── */

export interface KernelReviewResult {
  portfolio: PortfolioDecision;
  /** agent decisions filtered to the selected intents — execution input */
  filteredAgentDecisions: AgentDecisions;
  /** posture persistence: reverted values when posture intents were not selected */
  trainingIntensity: TrainingIntensity;
  /** updated posture records to fold into cognitionState.lastPostures */
  postureUpdates: Record<string, { intentId: string; weekChanged: number; reevaluatedScore: number }>;
}

function adjustedScoreOf(intent: ManagerialIntent): number {
  return intent.utility * (0.5 + intent.urgency / 200);
}

function selectedActionKinds(portfolio: PortfolioDecision): Set<string> {
  const kinds = new Set<string>();
  for (const s of portfolio.selected) kinds.add(s.intent.actionKind);
  return kinds;
}

/** Filter the agent decisions to exactly what the portfolio selected. */
export function filterAgentDecisions(decisions: AgentDecisions, kinds: Set<string>): AgentDecisions {
  return {
    finance: {
      ...decisions.finance,
      shouldBuyMyoseki: decisions.finance.shouldBuyMyoseki && kinds.has("buy_myoseki"),
      shouldInvestInFacilities:
        decisions.finance.shouldInvestInFacilities && kinds.has("upgrade_facility"),
      shouldSeekRescue: decisions.finance.shouldSeekRescue === true && kinds.has("seek_rescue"),
      prepayLoanId: kinds.has("prepay_loan") ? decisions.finance.prepayLoanId : undefined,
    },
    governance: {
      ...decisions.governance,
      shouldReduceScandal: decisions.governance.shouldReduceScandal && kinds.has("reduce_scandal"),
      shouldUsePoliticalFavor:
        decisions.governance.shouldUsePoliticalFavor && kinds.has("use_favor"),
      shouldSabotageRival: decisions.governance.shouldSabotageRival && kinds.has("sabotage_rival"),
    },
    personnel: decisions.personnel
      ? {
          ...decisions.personnel,
          shouldForceRetire: decisions.personnel.shouldForceRetire && kinds.has("force_retire"),
          shouldInsolvencyExodus:
            decisions.personnel.shouldInsolvencyExodus && kinds.has("insolvency_exodus"),
          fireStaffId: kinds.has("fire_staff") ? decisions.personnel.fireStaffId : undefined,
        }
      : undefined,
    sponsor: decisions.sponsor
      ? {
          ...decisions.sponsor,
          shouldRecruitSponsor:
            decisions.sponsor.shouldRecruitSponsor && kinds.has("recruit_sponsor"),
        }
      : undefined,
    recruitment: { ...decisions.recruitment },
    scouting: decisions.scouting
      ? {
          ...decisions.scouting,
          missionTier: kinds.has("dispatch_scout") ? decisions.scouting.missionTier : undefined,
          missionScoutStaffId: kinds.has("dispatch_scout")
            ? decisions.scouting.missionScoutStaffId
            : undefined,
        }
      : undefined,
    transfers: decisions.transfers
      ? {
          ...decisions.transfers,
          offerListingId: kinds.has("transfer_offer") ? decisions.transfers.offerListingId : undefined,
          offerRikishiId: kinds.has("transfer_offer") ? decisions.transfers.offerRikishiId : undefined,
          offerAmountYen: kinds.has("transfer_offer") ? decisions.transfers.offerAmountYen : undefined,
          proactiveListRikishiId: kinds.has("transfer_list")
            ? decisions.transfers.proactiveListRikishiId
            : undefined,
          coldFeetWithdrawRikishiId: kinds.has("transfer_withdraw")
            ? decisions.transfers.coldFeetWithdrawRikishiId
            : undefined,
        }
      : undefined,
    rivalry: {
      ...decisions.rivalry,
      escalateRivalry: decisions.rivalry.escalateRivalry && kinds.has("escalate"),
      deescalateRivalry: decisions.rivalry.deescalateRivalry && kinds.has("deescalate"),
    },
    narrative: {
      ...decisions.narrative,
      shouldTriggerEvent: decisions.narrative.shouldTriggerEvent && kinds.has("narrative_event"),
    },
    culture: decisions.culture
      ? { ...decisions.culture, shouldAct: decisions.culture.shouldAct && kinds.has("cultural_action") }
      : undefined,
    infrastructure: decisions.infrastructure
      ? {
          ...decisions.infrastructure,
          shouldHireStaff: decisions.infrastructure.shouldHireStaff && kinds.has("hire_staff"),
          shouldBuildAcademy:
            decisions.infrastructure.shouldBuildAcademy && kinds.has("academy_invest"),
          shouldUpgradeAcademy:
            decisions.infrastructure.shouldUpgradeAcademy && kinds.has("academy_invest"),
        }
      : undefined,
  };
}

/* ── Review orchestration ──────────────────────────────────────────────── */

export interface WeeklyReviewInput {
  world: WorldState;
  heya: Heya;
  oyakata: Oyakata;
  decision: NPCWeeklyDecision;
  finance: FinanceAssessment;
  cadence: CadenceDecision;
  policy: ManagerPolicyProfile;
  incumbentIntensity: TrainingIntensity | undefined;
  incumbentBidPolicy:
    | { maxBid: number; shouldBid: boolean; bidStrategy: "aggressive" | "moderate" | "conservative" }
    | undefined;
  injuredShare: number;
}

function buildArbitrationInput(
  input: WeeklyReviewInput,
  intents: ManagerialIntent[]
): ArbitrationInput {
  const { heya, oyakata, finance, policy, cadence } = input;
  const week = input.world.calendar?.currentWeek ?? input.world.week ?? 0;
  let foreignCount = 0;
  for (const id of heya.rikishiIds ?? []) {
    const r = getRikishi(input.world, id);
    if (r && !r.isRetired && r.citizenshipStatus === "foreign") foreignCount++;
  }
  // C9 exact resource: free scout-role staff — deployed scouts are spoken
  // for; non-scout staff never were scouting capacity (the staffIds proxy
  // counted coaches and nutritionists toward it).
  const deployedScoutIds = new Set(
    (input.world.recruitment.activeScoutMissions ?? []).map((m) => m.scoutStaffId)
  );
  let scoutCount = 0;
  for (const staff of input.world.staff?.values?.() ?? []) {
    if (
      staff.heyaId === heya.id &&
      staff.role === "scout" &&
      staff.careerPhase !== "retired" &&
      !deployedScoutIds.has(staff.id)
    ) {
      scoutCount++;
    }
  }
  // C7 learning-evidence consumption — intents in domains whose executed
  // outcomes consistently contradicted expectations are weighted down (×0.75
  // floor), consistent evidence reinforces (×1.25 ceiling). Confounded is
  // excluded from evidence per the contract; weighting only, never legality.
  const learningStats = oyakata.memory?.learningStats;
  const weightedIntents = intents.map((intent) => {
    const mult = learningEvidenceMultiplier(learningStats, intent.domain);
    if (mult === 1.0) return intent;
    return { ...intent, utility: intent.utility * mult };
  });

  return {
    heyaId: heya.id,
    oyakataId: oyakata.id,
    week,
    year: input.world.year,
    funds: heya.funds,
    reserveFloorYen: finance.monthlyBurn * policy.reserveTargetMonths,
    attentionBudget: policy.attentionBudget,
    focusSlots: 0,
    politicalCapital: heya.politicalCapital ?? 0,
    foreignSlotOccupied: foreignCount > 0,
    freeScoutCount: scoutCount,
    riskBudget: policy.riskAppetite * 100,
    intents: weightedIntents,
    cooldowns: oyakata.memory?.lastExecutedAt ?? {},
    incumbentPostures: oyakata.memory?.cognitionState?.lastPostures ?? {},
    rotationSkipped: cadence.rotationSkipped,
  };
}

function postureSlotKeyOf(intent: ManagerialIntent): string {
  return `${intent.domain}:${intent.targetRef ?? "heya"}`;
}

/**
 * Arbitrate one weekly review: produce intents from the evaluators' flagged
 * decisions plus posture divergences, run the portfolio, and return the
 * dispatch-filtered decisions with posture persistence outcomes.
 */
/**
 * Posture ACTIVATION (L3) — the spending-posture state machine landed in L2
 * but consumed nothing; this predicate is the consumption point. Austerity
 * blocks discretionary capital/expansion spends institutionally — they never
 * enter the portfolio, so they can neither execute nor consume attention.
 * Crisis-essential intents (rescue, welfare-critical) are never posture-
 * gated: a melting-down stable does not solve anything by refusing credit.
 * Consolidation/expansion block nothing — consolidation is the default
 * posture and gating it would freeze ordinary operations.
 */
const AUSTERITY_BLOCKED_KINDS = new Set([
  "upgrade_facility",
  "buy_myoseki",
  "recruit_sponsor",
  "hire_staff",
]);

export function postureBlocksIntentKind(
  posture: "austerity" | "consolidation" | "expansion",
  actionKind: string
): boolean {
  if (actionKind === "seek_rescue") return false;
  if (posture === "austerity") return AUSTERITY_BLOCKED_KINDS.has(actionKind);
  return false;
}

export function arbitrateWeeklyReview(input: WeeklyReviewInput): KernelReviewResult {
  const { world, heya, decision, finance } = input;
  const week = world.calendar?.currentWeek ?? world.week ?? 0;

  const agentDecisions = decision.agentDecisions;
  const spendingPosture = input.policy.spendingPosture;
  const actionIntents = (
    agentDecisions ? produceActionIntents(world, heya, agentDecisions, finance.band, week) : []
  ).filter((intent) => !postureBlocksIntentKind(spendingPosture, intent.actionKind));
  const postureIntents = producePostureIntents(
    decision.trainingIntensity,
    input.incumbentIntensity,
    input.injuredShare
  );
  if (agentDecisions) {
    postureIntents.push(...produceBidPostureIntent(agentDecisions.recruitment, input.incumbentBidPolicy));
  }

  const portfolio = arbitratePortfolio(
    buildArbitrationInput(input, [...actionIntents, ...postureIntents])
  );

  const kinds = selectedActionKinds(portfolio);
  const filtered = agentDecisions ? filterAgentDecisions(agentDecisions, kinds) : undefined;

  // Posture persistence: an unselected posture intent means NO CHANGE — the
  // incumbent value persists regardless of why the challenger fell away.
  let trainingIntensity = decision.trainingIntensity;
  if (
    input.incumbentIntensity !== undefined &&
    decision.trainingIntensity !== input.incumbentIntensity &&
    !kinds.has("set_intensity")
  ) {
    trainingIntensity = input.incumbentIntensity;
  }
  // Bid policy is posture-class state: an unselected set_bid_posture intent
  // means the incumbent policy persists — never rewritten unfiltered.
  let bidPolicy = agentDecisions?.recruitment;
  if (
    agentDecisions &&
    input.incumbentBidPolicy !== undefined &&
    !kinds.has("set_bid_posture")
  ) {
    bidPolicy = input.incumbentBidPolicy;
  }

  // Posture bookkeeping: selected posture intents become the incumbents.
  const postureUpdates: KernelReviewResult["postureUpdates"] = {};
  for (const s of portfolio.selected) {
    if (
      s.intent.actionKind === "set_intensity" ||
      s.intent.actionKind === "set_bid_posture"
    ) {
      postureUpdates[postureSlotKeyOf(s.intent)] = {
        intentId: s.intent.intentId,
        weekChanged: week,
        reevaluatedScore: adjustedScoreOf(s.intent),
      };
    }
  }
  // Re-evaluation refresh: an incumbent posture still being recommended keeps
  // its score current even when no change is emitted this review.
  const lastPostures = input.oyakata.memory?.cognitionState?.lastPostures ?? {};
  for (const intent of postureIntents) {
    const slot = postureSlotKeyOf(intent);
    const incumbent = lastPostures[slot];
    if (incumbent && incumbent.intentId === intent.intentId && postureUpdates[slot] === undefined) {
      postureUpdates[slot] = { ...incumbent, reevaluatedScore: adjustedScoreOf(intent) };
    }
  }


  const finalDecisions = filtered ?? emptyAgentDecisions();
  if (bidPolicy) finalDecisions.recruitment = { ...bidPolicy };

  return {
    portfolio,
    filteredAgentDecisions: finalDecisions,
    trainingIntensity,
    postureUpdates,
  };
}

function emptyAgentDecisions(): AgentDecisions {
  return {
    finance: {
      shouldBuyMyoseki: false,
      shouldInvestInFacilities: false,
      shouldBuildReserves: false,
      riskLevel: "moderate",
    },
    governance: { shouldReduceScandal: false, shouldUsePoliticalFavor: false, shouldSabotageRival: false },
    personnel: {
      shouldForceRetire: false,
      shouldInsolvencyExodus: false,
    },
    sponsor: {
      shouldRecruitSponsor: false,
      costYen: 0,
      relationshipStrength: 1,
    },
    recruitment: { maxBid: 0, shouldBid: false, bidStrategy: "conservative" },
    rivalry: { escalateRivalry: false, deescalateRivalry: false },
    narrative: { shouldTriggerEvent: false, narrativeTone: "neutral" },
  };
}

/* ── Cognition-state persistence ───────────────────────────────────────── */

/** Deterministic per-heya stagger (0..2) — breaks the first-review convoy so
 *  the rotation spread is cost-equivalent to positional slicing. Hash of the
 *  heya id, no RNG. */
function initialStaggerWeeks(heyaId: string): number {
  let h = 0;
  for (let i = 0; i < heyaId.length; i++) h = (h * 31 + heyaId.charCodeAt(i)) | 0;
  return Math.abs(h) % 3;
}

/** Fold the review's outputs into the oyakata's persisted cognition state. */
export function updateCognitionState(
  prior: CognitionState | undefined,
  portfolio: PortfolioDecision,
  cadence: CadenceDecision,
  policy: ManagerPolicyProfile,
  postureUpdates: Record<string, { intentId: string; weekChanged: number; reevaluatedScore: number }>,
  runwayTrajectory: "improving" | "stable" | "declining"
): CognitionState {
  const log = [...(prior?.portfolioLog ?? []), portfolio];
  while (log.length > PORTFOLIO_LOG_CAP) log.shift();

  const lastPostures = { ...(prior?.lastPostures ?? {}), ...postureUpdates };

  const decliningRunwayStreak =
    runwayTrajectory === "declining" ? (prior?.decliningRunwayStreak ?? 0) + 1 : 0;

  // First-ever review: stagger the initial anchor by heya id so the NPC
  // population doesn't convoy onto identical review weeks. Later reviews
  // anchor exactly at week + divisor per C6.
  const firstReview = prior?.nextReviewWeek === undefined;
  const anchor = cadence.nextReviewWeekAfter;
  const nextReviewWeek =
    firstReview && anchor !== undefined ? anchor + initialStaggerWeeks(portfolio.heyaId) : anchor;

  return {
    nextReviewWeek,
    portfolioLog: log,
    lastPostures,
    spendingPosture: policy.spendingPosture,
    decliningRunwayStreak,
  };
}
