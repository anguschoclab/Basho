import type { WorldState } from "@/engine/types/world";
import {
  buildFinanceAssessment,
  L1_INTERIM_RESERVE_TARGET_MONTHS,
} from "@/engine/npc/cognition/stateAssessment";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Id } from "@/engine/types/common";
import type { Heya } from "@/engine/types/heya";
import type { Oyakata } from "@/engine/types/oyakata";
import type { RecruitmentAgentResult } from "@/engine/npc/agents/RecruitmentAgent";
import { WorldCircuitService } from "@/engine/worldCircuit/WorldCircuitService";
import { evaluateNpcDegeiko } from "@/engine/training/DegeikoService";
import { getRikishi } from "@/engine/core/queries";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { isSekitoriDivision } from "@/constants/engine/rankDisplay";
import { TOP_RIKISHI_COUNT,
  WELFARE_DISCIPLINE_CRITICAL_THRESHOLD,
} from "@/constants/engine/npcStrategy";
import { getHeyaRosterTarget } from "@/engine/generation/RecruitmentController";
import { perceivedTalentSeed, scoutNoiseSpreadForHeya } from "@/engine/recruitment/perceivedTalent";
import { buildRelationshipAssessment } from "@/engine/npc/cognition/relationshipAssessment";
import { evaluateSuccessionAnticipation } from "@/engine/npc/succession/anticipation";
import {
  spawnFinanceAgent,
  spawnGovernanceAgent,
  spawnRecruitmentAgent,
  spawnRivalryAgent,
  spawnNarrativeAgent,
  spawnCulturalAgent,
  spawnPersonnelAgent,
  type FinanceAgentContext,
  type GovernanceAgentContext,
  type RecruitmentAgentContext,
  type RivalryAgentContext,
  type NarrativeAgentContext,
} from "@/engine/npc/agents/index";
import type { AgentDecisions } from "@/engine/npc/npcTypes";
import { evaluateSponsorRecruitmentDry, type SponsorRecruitmentEvaluation } from "@/engine/npc/strategy/npcSponsorStrategyHelpers";
import { STAFF_HIRE_COST } from "@/constants/engine/economy";
import {
  evaluateScoutMissionDispatch,
  evaluateScoutHiringNeed,
} from "@/engine/npc/cognition/scoutMissionCognition";
import { foreignPursuitOf, rosterTargetBandOf } from "@/engine/npc/cognition/policyProfile";
import {
  evaluateColdFeetWithdrawal,
  evaluateProactiveListing,
  evaluateTransferBuyerInterest,
} from "@/engine/npc/cognition/transferCognition";
import { foreignPipelineOpen } from "@/engine/npc/cognition/kernel";
import { getSponsorStrategy } from "@/engine/npc/strategy/npcSponsorStrategy";
import type { AIPlan } from "@/engine/npc/types";
import { applyPlanConstraints } from "@/engine/npc/TacticalCoordinator";
import { executeAgentDecisions } from "@/engine/npc/execution";
import type { WeeklyContext } from "@/engine/npc/weekly/context";
import type { WorkerProposals } from "@/engine/npc/weekly/workers";
import type { StateImpact } from "@/engine/core/StateImpact";

/**
 * Runs the five agent spawns, assembles AgentDecisions, applies agent-review
 * overrides to the worker proposals, and enforces plan constraints.
 * Returns undefined when the heya has no oyakata (agents need a persona).
 */
/** The narrative agent speaks for THIS stable — sample the heya's own
 *  sekitori, not the global roster (a stable must not headline rivals). */
function sampleOwnSekitori(world: WorldState, heya: Heya | undefined): Rikishi[] {
  const topRikishi: Rikishi[] = [];
  for (const rikishiId of heya?.rikishiIds ?? []) {
    const r = getRikishi(world, rikishiId);
    if (!r || r.isRetired) continue;
    if (isSekitoriDivision(r.division)) {
      topRikishi.push(r);
      if (topRikishi.length >= TOP_RIKISHI_COUNT) break;
    }
  }
  return topRikishi;
}

/** L2 convergence — sponsor courtship evaluates weekly through the same
 *  archetype-strategy configs the monthly stack used; the kernel arbitrates
 *  before any courtship fee is spent. */
function evaluateSponsorChannel(
  world: WorldState,
  heya: Heya,
  oyakata: Oyakata,
  reasoning: string[]
) {
  const sponsorResult = evaluateSponsorRecruitmentDry(
    world,
    heya,
    oyakata,
    getSponsorStrategy(oyakata.archetype).buildConfig(oyakata)
  );
  if (sponsorResult.shouldRecruit) {
    reasoning.push(`[Sponsor Evaluation] ${sponsorResult.reasoning}`);
  }
  return sponsorResult;
}

export function runAgentLayer(
  world: WorldState,
  heyaId: Id,
  ctx: WeeklyContext,
  proposals: WorkerProposals,
  plan?: AIPlan
): AgentDecisions | undefined {
  const { persona, perception, heya, oyakata, reasoning } = ctx;
  if (!oyakata) return undefined;

  const { trainingProposal, personnelProposal } = proposals;

  // L1 unified financial truth: one exact assessment per heya per review
  // (C2 rule 1) — finance context burn and plan-constraint runway both read it.
  const financeAssessment = heya
    ? buildFinanceAssessment(world, heya.id, {
        reserveTargetMonths: L1_INTERIM_RESERVE_TARGET_MONTHS,
      })
    : undefined;
  const monthlyBurn = financeAssessment?.monthlyBurn ?? 0;
  // Own-stable ledger truth: the FinanceAgent reads the exact fresh assessment
  // band (C2 rule 1), not the weekly-published cache copy in perception — the
  // cache is the cross-heya fog channel and lags the settled position.
  const financeCtx: FinanceAgentContext = {
    oyakata,
    world,
    runwayBand: financeAssessment?.band ?? perception.runwayBand,
    funds: heya?.funds || 0,
    monthlyBurn,
    heya,
  };
  const financeResult = spawnFinanceAgent(financeCtx);
  reasoning.push(...financeResult.reasoning);

  const governanceCtx: GovernanceAgentContext = {
    heya: heya as Heya,
    oyakata,
    world,
    scandalScore: heya?.scandalScore || 0,
    politicalCapital: heya?.politicalCapital || 0,
    governanceStatus: heya?.governanceStatus ?? "good_standing",
  };
  const governanceResult = spawnGovernanceAgent(governanceCtx);
  reasoning.push(...governanceResult.reasoning);

  // C11.1 — the exact filter is applied ONCE here in the assessment layer;
  // the agent consumes the scoped portfolio and never re-filters.
  const relationshipAssessment = buildRelationshipAssessment(world, heyaId);
  const rivalryCtx: RivalryAgentContext = {
    oyakata,
    scopedPairs: relationshipAssessment.rivalryPortfolio.pairs,
    scopedHeyaPairs: relationshipAssessment.rivalryPortfolio.heyaPairs,
    heyaId,
    currentWeek: world.week,
    currentMood: persona.mood,
    grudgeRivalryKeys: grudgeRivalryKeys(world, oyakata),
  };
  const rivalryResult = spawnRivalryAgent(rivalryCtx);
  reasoning.push(...rivalryResult.reasoning);

  const narrativeCtx: NarrativeAgentContext = {
    oyakata,
    topRikishi: sampleOwnSekitori(world, heya),
    recentAchievements: [],
    currentBashoPhase: world.cyclePhase,
  };
  const narrativeResult = spawnNarrativeAgent(narrativeCtx);
  reasoning.push(...narrativeResult.reasoning);

  const culturalResult = spawnCulturalAgent({ world, heya: heya as Heya, oyakata });
  reasoning.push(...culturalResult.reasoning);

  // L2 convergence — roster-culling channels folded in from the retired
  // monthly stack: stagnation culling + insolvency exodus evaluate weekly now.
  const personnelResult = spawnPersonnelAgent({
    world,
    heya: heya as Heya,
    oyakata,
    exactRunwayBand: financeAssessment?.band ?? perception.runwayBand,
  });
  reasoning.push(...personnelResult.reasoning);

  const sponsorResult = evaluateSponsorChannel(world, heya as Heya, oyakata, reasoning);

  const recruitmentResult = runRecruitmentPass(world, heyaId, ctx, oyakata);

  const { missionEvaluation, scoutHiringEvaluation } = evaluateScoutingChannels(
    world,
    heya,
    oyakata,
    financeAssessment,
    reasoning
  );

  const transferEvaluation = evaluateTransferChannels(
    world,
    heya,
    oyakata,
    financeAssessment,
    reasoning
  );

  const agentDecisions = assembleAgentDecisions(
    {
      financeResult,
      governanceResult,
      recruitmentResult,
      rivalryResult,
      narrativeResult,
      culturalResult,
      personnelResult,
      sponsorResult,
      missionEvaluation,
      scoutHiringEvaluation,
      transferEvaluation,
    },
    heya?.governanceStatus
  );

  applyAgentReviewPasses(
    plan,
    { trainingProposal, personnelProposal },
    { financeResult, governanceResult, recruitmentResult, rivalryResult },
    agentDecisions,
    financeAssessment?.runwayMonths ?? 999,
    reasoning
  );

  // L5 — succession anticipation: an aging master's stable prepares the
  // handover. Elder-stock urgency engages the canonical myoseki purchase
  // channel (heir development is modulated at the weekly-decision layer
  // in postPasses). This modulates the assembled decision — never
  // overriding safety constraints (the finance agent's runway logic still
  // gates the actual purchase execution downstream).
  const anticipation = evaluateSuccessionAnticipation(world, heyaId);
  if (anticipation.secureElderStock) {
    agentDecisions.finance.shouldBuyMyoseki = true;
    reasoning.push("[Succession] Master nearing mandatory retirement — securing elder stock.");
  }

  return agentDecisions;
}

/** Post-assembly review passes: agent overrides on the worker proposals plus
 *  plan-constraint application. Runs after the decisions DTO is assembled so
 *  overrides and constraints read the same assembled truth. */
function applyAgentReviewPasses(
  plan: AIPlan | undefined,
  proposals: Pick<WorkerProposals, "trainingProposal" | "personnelProposal">,
  results: {
    financeResult: ReturnType<typeof spawnFinanceAgent>;
    governanceResult: ReturnType<typeof spawnGovernanceAgent>;
    recruitmentResult: RecruitmentAgentResult;
    rivalryResult: ReturnType<typeof spawnRivalryAgent>;
  },
  agentDecisions: AgentDecisions,
  runwayMonths: number,
  reasoning: string[]
): void {
  const { trainingProposal, personnelProposal } = proposals;
  const { financeResult, governanceResult, recruitmentResult, rivalryResult } = results;

  if (
    financeResult.riskLevel === "conservative" &&
    trainingProposal.trainingIntensity === "punishing"
  ) {
    trainingProposal.trainingIntensity = "intensive";
    reasoning.push(
      "[Agent Review] Finance agent overrides: Reducing intensity to 'intense' due to conservative financial stance"
    );
  }

  if (
    governanceResult.shouldReduceScandal &&
    governanceResult.scandalReductionMethod === "cooperate"
  ) {
    reasoning.push(
      "[Agent Review] Governance agent: Cooperative scandal reduction strategy selected"
    );
  }

  if (plan) {
    applyPlanConstraints(
      plan,
      {
        trainingProposal,
        personnelProposal,
        financeResult,
        governanceResult,
        recruitmentResult,
        rivalryResult,
        agentDecisions,
      },
      runwayMonths,
      reasoning
    );
  }
}

/** Assemble the AgentDecisions DTO from the five agent results. */
function assembleAgentDecisions(
  r: {
    financeResult: ReturnType<typeof spawnFinanceAgent>;
    governanceResult: ReturnType<typeof spawnGovernanceAgent>;
    recruitmentResult: RecruitmentAgentResult;
    rivalryResult: ReturnType<typeof spawnRivalryAgent>;
    narrativeResult: ReturnType<typeof spawnNarrativeAgent>;
    culturalResult: ReturnType<typeof spawnCulturalAgent>;
    personnelResult: ReturnType<typeof spawnPersonnelAgent>;
    sponsorResult: SponsorRecruitmentEvaluation;
    missionEvaluation: ReturnType<typeof evaluateScoutMissionDispatch>;
    scoutHiringEvaluation: ReturnType<typeof evaluateScoutHiringNeed> | null;
    transferEvaluation: ReturnType<typeof evaluateTransferChannels>;
  },
  governanceStatus: Heya["governanceStatus"] | undefined
): AgentDecisions {
  return {
    finance: {
      shouldBuyMyoseki: r.financeResult.shouldBuyMyoseki,
      myosekiId: r.financeResult.myosekiId,
      shouldInvestInFacilities: r.financeResult.shouldInvestInFacilities,
      shouldBuildReserves: r.financeResult.shouldBuildReserves,
      riskLevel: r.financeResult.riskLevel,
      shouldSeekRescue: r.financeResult.shouldSeekRescue,
      rescueMenu: r.financeResult.rescueMenu,
      prepayLoanId: r.financeResult.prepayLoanId,
    },
    governance: {
      shouldReduceScandal: r.governanceResult.shouldReduceScandal,
      memoryIncidentUtility: r.governanceResult.memoryIncidentUtility,
      shouldUsePoliticalFavor: r.governanceResult.shouldUsePoliticalFavor,
      // WS6 — sanctioned/probation heya keep low visibility: sabotage is off
      // the table entirely while governance scrutiny is active.
      shouldSabotageRival:
        r.governanceResult.shouldSabotageRival &&
        governanceStatus !== "sanctioned" &&
        governanceStatus !== "probation",
      sabotageTargetId: r.governanceResult.rivalTarget,
    },
    personnel: {
      shouldForceRetire: r.personnelResult.shouldForceRetire,
      forceRetireTargetId: r.personnelResult.forceRetireTargetId,
      shouldInsolvencyExodus: r.personnelResult.shouldInsolvencyExodus,
      exodusTargetId: r.personnelResult.exodusTargetId,
      fireStaffId: r.personnelResult.fireStaffId,
    },
    sponsor: {
      shouldRecruitSponsor: r.sponsorResult.shouldRecruit,
      sponsorId: r.sponsorResult.sponsorId,
      sponsorTier: r.sponsorResult.sponsorTier,
      sponsorDisplayName: r.sponsorResult.sponsorDisplayName,
      costYen: r.sponsorResult.costYen,
      relationshipStrength: r.sponsorResult.relationshipStrength,
      reasoning: r.sponsorResult.reasoning,
    },
    recruitment: {
      maxBid: r.recruitmentResult.maxBid,
      shouldBid: r.recruitmentResult.shouldBid,
      bidStrategy: r.recruitmentResult.bidStrategy,
    },
    scouting: r.missionEvaluation
      ? {
          missionTier: r.missionEvaluation.tier,
          missionScoutStaffId: r.missionEvaluation.scoutStaffId,
          missionCostYen: r.missionEvaluation.costYen,
          missionUtility: r.missionEvaluation.utility,
          missionUrgency: r.missionEvaluation.urgency,
        }
      : undefined,
    transfers: r.transferEvaluation ?? undefined,
    rivalry: {
      escalateRivalry: r.rivalryResult.escalateRivalry,
      deescalateRivalry: r.rivalryResult.deescalateRivalry,
      target: r.rivalryResult.target,
      targetHeat: r.rivalryResult.targetHeat,
      influenceRegistration: r.rivalryResult.influenceRegistration,
      vendetta: r.rivalryResult.escalatedViaGrudge,
      memoryIncidentUtility: r.rivalryResult.memoryIncidentUtility,
    },
    narrative: {
      shouldTriggerEvent: r.narrativeResult.shouldTriggerEvent,
      eventType: r.narrativeResult.eventType,
      rikishiId: r.narrativeResult.rikishiId,
      narrativeTone: r.narrativeResult.narrativeTone,
    },
    culture: {
      shouldAct: r.culturalResult.shouldAct,
      targetPersonId: r.culturalResult.targetPersonId,
      action: r.culturalResult.action,
      tradition: r.culturalResult.tradition,
      ritual: r.culturalResult.ritual,
      reason: r.culturalResult.reason,
    },
    infrastructure: {
      shouldHireStaff: r.scoutHiringEvaluation?.shouldHire === true,
      staffRole: r.scoutHiringEvaluation?.shouldHire === true ? "scout" : undefined,
      shouldBuildAcademy: false,
      shouldUpgradeAcademy: false,
    },
  };
}

/**
 * L4A scouting channels — mission dispatch evaluation plus the scout-hiring
 * evaluation that makes the mission economy reachable at all. Extracted from
 * runAgentLayer for the function-length budget.
 *
 * Missions: C9 vacancy-projection vs coverage utility, arbitrated by the
 * kernel as a dispatch_scout intent and executed through canonical sendScout.
 * Trait-derived roster target (C4 band lo) drives the vacancy projection —
 * managerial appetite, not the structural capacity ceiling.
 *
 * Hiring: worldgen seeds no staff league-wide (the same from-scratch
 * progression the player faces), so a stable with recruitment need and no
 * scout employs one through the canonical hire path. Runs regardless of the
 * mission outcome — the evaluator's own gates (zero active scouts, need,
 * affordability) decide.
 */
function evaluateScoutingChannels(
  world: WorldState,
  heya: Heya | undefined,
  oyakata: Oyakata,
  financeAssessment: { discretionaryCapacityYen?: number } | undefined,
  reasoning: string[]
): {
  missionEvaluation: ReturnType<typeof evaluateScoutMissionDispatch>;
  scoutHiringEvaluation: ReturnType<typeof evaluateScoutHiringNeed> | null;
} {
  const missionEvaluation = heya
    ? evaluateScoutMissionDispatch({
        world,
        heya,
        oyakata,
        foreignPursuit: foreignPursuitOf(oyakata.traits, foreignPipelineOpen(world, heya)),
        discretionaryCapacityYen: financeAssessment?.discretionaryCapacityYen ?? 0,
        rosterTargetOverride: rosterTargetBandOf(oyakata.archetype, oyakata.traits).lo,
      })
    : null;
  if (missionEvaluation) {
    reasoning.push(
      `[Scout Mission] ${missionEvaluation.tier} mission utility ${missionEvaluation.utility.toFixed(1)} — ${missionEvaluation.rationale.join("; ") || "coverage-driven"}`
    );
  }

  const scoutHiringEvaluation = heya
    ? evaluateScoutHiringNeed({
        world,
        heya,
        oyakata,
        discretionaryCapacityYen: financeAssessment?.discretionaryCapacityYen ?? 0,
        hireCostYen: STAFF_HIRE_COST,
        rosterTargetOverride: rosterTargetBandOf(oyakata.archetype, oyakata.traits).lo,
      })
    : null;
  if (scoutHiringEvaluation?.shouldHire) {
    reasoning.push(`[Staff] ${scoutHiringEvaluation.rationale.join("; ")}`);
  }
  return { missionEvaluation, scoutHiringEvaluation };
}

// V14-B10 — must return a FRESH object each call. TacticalCoordinator's
// boostRecruitment mutates `recruitment.shouldBid` in place; a shared
// singleton leaks `shouldBid: true` into every later caller in the process,
// including subsequent worlds in a same-process double-run.
function noVacancyResult(): RecruitmentAgentResult {
  return {
    maxBid: 0,
    shouldBid: false,
    bidStrategy: "conservative",
    reasoning: ["[Recruitment Agent] No vacancies - skipping recruitment"],
    confidence: 0,
  };
}

/**
 * Recruitment pass: picks the strongest available candidate, prices rival
 * pressure from the hottest heya-rivalry pair, then spawns the agent.
 */
function runRecruitmentPass(
  world: WorldState,
  heyaId: Id,
  ctx: WeeklyContext,
  oyakata: Oyakata
): RecruitmentAgentResult {
  const { perception, heya, reasoning } = ctx;
  const rosterSize = (heya?.rikishiIds ?? []).length || 0;
  const vacancies = heya ? Math.max(0, getHeyaRosterTarget(heya) - rosterSize) : 0;
  if (vacancies <= 0 || !world.recruitment.talentPool) return noVacancyResult();

  // Evaluate the strongest available candidate through the fog channel —
  // the stable's scouted estimate (perceivedTalentSeed), never the true seed.
  // Track the record key — RecruitmentAgent resolves candidates[candidateId].
  // Single pass preserves sort-then-first semantics: strict `>` keeps the
  // first entry among tied estimates, matching stable-sort order.
  const noiseSpread = scoutNoiseSpreadForHeya(world, heyaId);
  let bestCandidateId: string | undefined;
  let bestSeed = -Infinity;
  for (const [id, c] of Object.entries(world.recruitment.talentPool.candidates)) {
    if (c.availabilityState === "available") {
      const seed = perceivedTalentSeed(world, heyaId, c, noiseSpread);
      if (seed > bestSeed) {
        bestSeed = seed;
        bestCandidateId = id;
      }
    }
  }
  if (!bestCandidateId) return noVacancyResult();

  // Rival pressure: the hottest heya-rivalry pair this stable sits in.
  let rivalHeyaId: string | undefined;
  let maxHeat = -Infinity;
  for (const p of Object.values(world.narrative.rivalriesState?.heyaRivalryPairs ?? {})) {
    if (p.heyaAId === heyaId || p.heyaBId === heyaId) {
      if (p.heat > maxHeat) {
        maxHeat = p.heat;
        rivalHeyaId = p.heyaAId === heyaId ? p.heyaBId : p.heyaAId;
      }
    }
  }
  const recruitmentCtx: RecruitmentAgentContext = {
    oyakata,
    world,
    vacancyCount: vacancies,
    runwayBand: perception.runwayBand,
    funds: heya?.funds || 0,
    rosterSize,
    candidateId: bestCandidateId,
    rivalHeyaId,
  };
  const result = spawnRecruitmentAgent(recruitmentCtx);
  reasoning.push(...result.reasoning);
  return result;
}

/**
 * Applies side-effects of the accepted proposals/agent decisions to world
 * state: exhibition acceptance, kyujo withdrawals, and agent execution.
 */
export function buildWeeklyImpact(
  world: WorldState,
  heyaId: Id,
  ctx: WeeklyContext,
  proposals: WorkerProposals,
  agentDecisions: AgentDecisions | undefined,
  opts?: { deferAgentExecution?: boolean }
): StateImpact {
  const { oyakata } = ctx;
  const { globalProposal, personnelProposal } = proposals;
  const builder = createImpactBuilder("makeNPCWeeklyDecision");

  if (globalProposal.acceptedExhibitionId && globalProposal.rikishiId) {
    const invitation = (world.competition.pendingExhibitions || []).find(
      (i) => i.id === globalProposal.acceptedExhibitionId
    );
    if (invitation) {
      builder.merge(
        WorldCircuitService.processExhibitionResult(
          world,
          heyaId,
          globalProposal.rikishiId,
          invitation
        )
      );
      const nextPending = (world.competition.pendingExhibitions || []).filter(
        (i) => i.id !== globalProposal.acceptedExhibitionId
      );
      builder.updateCompetition({ pendingExhibitions: nextPending });
    }
  }

  for (const withdrawalId of personnelProposal.withdrawalIds) {
    const rikishi = getRikishi(world, withdrawalId);
    if (rikishi && rikishi.injured) {
      builder.updateRikishi(withdrawalId, {
        isKyujo: true,
        kyujoReason: "injury",
        medicalCertificate: {
          injury: rikishi.injuryStatus?.type || "unknown",
          severity: rikishi.injuryStatus?.severity || "moderate",
          treatmentWeeks: rikishi.injuryWeeksRemaining,
          submittedDate: world.calendar?.currentWeek ?? 0,
        },
      });
    }
  }

  if (agentDecisions && oyakata && !opts?.deferAgentExecution) {
    builder.merge(executeAgentDecisions(world, heyaId, agentDecisions, oyakata));
  }

  // Parity — NPC heyas manage the same welfare-diet lever the player has:
  // premium when welfare risk is high and cash allows, austerity when the
  // financial runway is critical, maintenance otherwise.
  applyNpcDietManagement(world, heyaId, ctx, builder);

  // W L — NPC stables also initiate degeiko: a weaker stable sends its
  // developing rikishi to train at a stronger one.
  builder.merge(evaluateNpcDegeiko(world, heyaId));

  return builder.build();
}

/**
 * WS5 — map an oyakata's grudge list (heya or oyakata ids) onto live rivalry
 * pair keys: a rivalry counts when either side's rikishi fights for a grudged
 * heya or a heya whose oyakata is grudged.
 */
function grudgeRivalryKeys(world: WorldState, oyakata: Oyakata): string[] {
  const grudges = oyakata.grudges ?? [];
  if (grudges.length === 0) return [];
  const grudgedHeyas = new Set<Id>();
  for (const g of grudges) {
    if (world.heyas.has(g)) grudgedHeyas.add(g);
    else {
      const oya = world.oyakata.get(g);
      if (oya?.heyaId) grudgedHeyas.add(oya.heyaId);
    }
  }
  if (grudgedHeyas.size === 0) return [];
  const pairs = world.narrative.rivalriesState?.pairs ?? {};
  const keys: string[] = [];
  for (const [key, pair] of Object.entries(pairs)) {
    const a = world.rikishi.get(pair.aId);
    const b = world.rikishi.get(pair.bId);
    if ((a && grudgedHeyas.has(a.heyaId)) || (b && grudgedHeyas.has(b.heyaId))) {
      keys.push(key);
    }
  }
  return keys.sort();
}

/**
 * Weekly diet management for NPC heyas — closes the player/NPC parity GAP on
 * the diet lever. Uses only perception-channel data (welfare risk is public
 * compliance information, runway is the heya's own finances).
 *
 * Ladder logic with hysteresis: escalate to premium when risk enters the
 * 35+ pre-consequence band (council consequences begin at 45) AND funds are
 * comfortable; drop to austerity only when the runway is critical; return to
 * maintenance when the pressure that justified the premium/austerity regime
 * has passed (risk < 20 / runway recovered). heavy_bulk is left to player
 * choice — its weight-gain tradeoff is a roster-construction decision, not
 * welfare management.
 */
function applyNpcDietManagement(
  world: WorldState,
  heyaId: Id,
  ctx: WeeklyContext,
  builder: ReturnType<typeof createImpactBuilder>
): void {
  const heya = world.heyas.get(heyaId);
  const welfare = heya?.welfareState;
  if (!heya || !welfare) return;

  const current = welfare.activeDiet ?? "maintenance";
  const risk = welfare.welfareRisk ?? 0;
  const runway = ctx.perception.runwayBand;
  const cashStrained = runway === "critical" || runway === "desperate";
  const cashComfortable = runway === "secure" || runway === "comfortable";

  let target = current;
  if (cashStrained && current !== "austerity") {
    target = "austerity";
  } else if (
    !cashStrained &&
    risk >= 35 &&
    current !== "premium" &&
    cashComfortable &&
    ctx.persona.welfareDiscipline > WELFARE_DISCIPLINE_CRITICAL_THRESHOLD
  ) {
    // Proactive defense: council consequences begin at risk 45 — escalate
    // before the consequence band, not after it. W6: discipline-gated —
    // negligent oyakata under-defend on purpose, so welfare texture can
    // express personality. (The austerity reaction above stays ungated:
    // empty coffers are existential, not a personality preference.)
    target = "premium";
  } else if (current === "premium" && risk < 20) {
    target = "maintenance";
  } else if (current === "austerity" && !cashStrained) {
    target = "maintenance";
  }

  if (target === current) return;

  ctx.reasoning.push(
    `[Welfare] Diet adjusted ${current} → ${target} (risk ${risk}, runway ${runway}).`
  );
  builder.updateHeya(heyaId, {
    welfareState: { ...welfare, activeDiet: target },
  });
}

/**
 * L4B transfer channels (C10) — buyer interest in the active market,
 * proactive listing of expendable/miserable rikishi, and cold-feet
 * withdrawal of pending agency conversions. All three evaluations share
 * the trait-derived roster-target band (L4A) and the finance assessment's
 * exact discretionary capacity; distress gating per canonical runway bands.
 */
function evaluateTransferChannels(
  world: WorldState,
  heya: Heya | undefined,
  oyakata: Oyakata,
  financeAssessment: { discretionaryCapacityYen?: number; band?: string } | undefined,
  reasoning: string[]
): {
  offerListingId?: string;
  offerRikishiId?: string;
  offerAmountYen?: number;
  offerUtility?: number;
  proactiveListRikishiId?: string;
  coldFeetWithdrawRikishiId?: string;
} {
  if (!heya) return {};
  const band = rosterTargetBandOf(oyakata.archetype, oyakata.traits);
  const distressed = financeAssessment?.band === "critical" || financeAssessment?.band === "desperate";
  const input = {
    world,
    heya,
    oyakata,
    discretionaryCapacityYen: financeAssessment?.discretionaryCapacityYen ?? 0,
    rosterTargetLo: band.lo,
    rosterTargetHi: band.hi,
    runwayDistressed: distressed,
  };

  const out: ReturnType<typeof evaluateTransferChannels> = {};

  const buyer = evaluateTransferBuyerInterest(input);
  if (buyer) {
    out.offerListingId = buyer.listingId;
    out.offerRikishiId = buyer.rikishiId;
    out.offerAmountYen = buyer.amountYen;
    out.offerUtility = buyer.utility;
    reasoning.push(
      `[Transfers] Market pursuit — utility ${buyer.utility.toFixed(1)}, sealed offer ¥${buyer.amountYen.toLocaleString("en-US")}`
    );
  }

  const proactive = evaluateProactiveListing(input);
  if (proactive) {
    out.proactiveListRikishiId = proactive;
    reasoning.push(`[Transfers] Proactive listing evaluation — shopping ${proactive}`);
  }

  const coldFeet = evaluateColdFeetWithdrawal(input);
  if (coldFeet) {
    out.coldFeetWithdrawRikishiId = coldFeet;
    reasoning.push(`[Transfers] Cold feet — blocking the departure of ${coldFeet} at cost`);
  }

  return out;
}
