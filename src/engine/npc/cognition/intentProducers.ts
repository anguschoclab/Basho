/**
 * intentProducers.ts — mechanical translation of existing evaluator outputs
 * into ManagerialIntents (plan-d4440296c7a233a4 §4 L2 — "heuristics unchanged,
 * mechanical adaptation").
 *
 * Every boolean decision the agent layer already wants to make becomes one
 * scored intent; the portfolio arbiter — not independent execution — decides
 * what actually happens. Utility/urgency baselines are calibration constants
 * in constants/engine/cognition.ts (L5 tunes quality); costs are best
 * estimates resolved canonically at execution time.
 */
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { AgentDecisions } from "@/engine/npc/npcTypes";
import type { ManagerialIntent } from "@/engine/npc/cognition/intents";
import { RIVALRY_HEAT_SIMMERING_MAX } from "@/constants/engine/generation";
import { TORIKUMI_INFLUENCE_COST_PER_BOUT } from "@/engine/matchmaking/torikumiInfluence";
import type { TrainingIntensity } from "@/engine/types/training";
import {
  INTENT_UTILITY,
  INTENT_URGENCY,
  SCANDAL_URGENCY_PER_POINT,
  FAVOR_POLITICAL_CAPITAL_COST,
} from "@/constants/engine/cognition";
import { sponsorPursuitUtility } from "@/engine/npc/strategy/npcSponsorStrategyHelpers";
import { MAX_FACILITY_LEVEL } from "@/constants/engine/facilities";
import { getUpgradeCostEstimate } from "@/engine/economy/facilities";
import { quoteCulturalAction } from "@/engine/uranai/culturalActions";
import { getWorldCivilDate } from "@/engine/calendar/worldCivilDate";
import { POLITICAL_FAVORS } from "@/engine/governance/services/PoliticalFavorsService";
import { SCANDAL_PR_COST } from "@/engine/governance/services/ScandalService";
import { SABOTAGE_POLITICAL_CAPITAL_COST } from "@/constants/engine/cognition";

/** Capital-allocation postures are mutually exclusive within one review —
 *  the structural extinction of the rescue-vs-spend contradictory posture. */
export const CAPITAL_ALLOCATION_GROUP = "capital_allocation";

function baseIntent(
  domain: ManagerialIntent["domain"],
  actionKind: string,
  targetRef: string | undefined,
  utility: number,
  urgency: number,
  costYen: number,
  rationale: string[]
): ManagerialIntent {
  return {
    intentId: `${domain}:${actionKind}:${targetRef ?? "heya"}`,
    domain,
    actionKind,
    targetRef,
    utility,
    urgency,
    costYen,
    resourceCosts: {},
    horizonWeeks: 12,
    reversibility: "medium",
    confidence: "high",
    rationale,
    hardRequirementViolations: [],
  };
}

/** Cost of upgrading the weakest training-track facility by one level. */
export function weakestFacilityUpgradeCost(heya: Heya): number {
  const keys = ["training", "recovery", "nutrition"] as const;
  let target: (typeof keys)[number] | undefined;
  let minLevel = Infinity;
  for (const k of keys) {
    const lvl = heya.facilities[k];
    if (lvl < MAX_FACILITY_LEVEL && lvl < minLevel) {
      minLevel = lvl;
      target = k;
    }
  }
  return target ? getUpgradeCostEstimate(heya, target, 1) : 0;
}

/** Price of the agent's prioritized myoseki pick, else the cheapest available. */
function myosekiTargetCost(world: WorldState, myosekiId: string | undefined): number {
  const stocks = Object.values(world.economy.myosekiMarket?.stocks ?? {});
  let cheapest = Infinity;
  for (const s of stocks) {
    if (s.status !== "available" || s.askingPrice === undefined || s.askingPrice <= 0) continue;
    if (s.id === myosekiId) return s.askingPrice;
    if (s.askingPrice < cheapest) cheapest = s.askingPrice;
  }
  return cheapest === Infinity ? 0 : cheapest;
}

/**
 * Translate the agent layer's boolean decisions into intents. Pure — no RNG,
 * no mutation. `runwayBand` is the exact own-ledger assessment band.
 */
/**
 * L4B/C10 — transfer market intents: market pursuit (sealed offer — the cost
 * is debited only if the seller accepts, but the arbiter reserves it because
 * acceptance is the base case the stable must afford), proactive listing of
 * expendable/miserable rikishi, cold-feet withdrawal of a pending grant.
 */
function transferIntents(decisions: AgentDecisions): ManagerialIntent[] {
  const intents: ManagerialIntent[] = [];

  if (decisions.transfers?.offerListingId && decisions.transfers.offerAmountYen) {
    const intent = baseIntent(
      "recruitment",
      "transfer_offer",
      decisions.transfers.offerRikishiId ?? decisions.transfers.offerListingId,
      // Raw utility units compose need+value+fit−pressure; 2.0 is a glaring
      // hole plus a prime asset. ×20 maps: strong pursuit 40 (competes with
      // scouting), opportunistic 20, marginal <10 self-filters in arbitration.
      (decisions.transfers.offerUtility ?? 0.5) * 20,
      INTENT_URGENCY.transfer_offer,
      decisions.transfers.offerAmountYen,
      ["A marketable rikishi fills a roster need the intake pipeline cannot — the stable enters the market."]
    );
    intent.cooldownKey = "transfer_offer";
    intent.reversibility = "low";
    intent.horizonWeeks = 26;
    intents.push(intent);
  }

  if (decisions.transfers?.proactiveListRikishiId) {
    const intent = baseIntent(
      "recruitment",
      "transfer_list",
      decisions.transfers.proactiveListRikishiId,
      INTENT_UTILITY.transfer_list,
      INTENT_URGENCY.transfer_list,
      0,
      ["An expendable or miserable rikishi is worth more as a sale than as a roster place."]
    );
    intent.reversibility = "medium";
    intents.push(intent);
  }

  if (decisions.transfers?.coldFeetWithdrawRikishiId) {
    const intent = baseIntent(
      "personnel",
      "transfer_withdraw",
      decisions.transfers.coldFeetWithdrawRikishiId,
      INTENT_UTILITY.transfer_withdraw,
      INTENT_URGENCY.transfer_withdraw,
      0,
      ["The squad cannot spare this departure — the manager reconsiders the grant, at a cost."]
    );
    intent.reversibility = "high";
    intents.push(intent);
  }

  return intents;
}

export function produceActionIntents(
  world: WorldState,
  heya: Heya,
  decisions: AgentDecisions,
  runwayBand: string,
  week: number
): ManagerialIntent[] {
  const intents: ManagerialIntent[] = [];

  intents.push(...financeIntents(world, heya, decisions, runwayBand));
  intents.push(...governanceIntents(heya, decisions));
  intents.push(...rivalryIntents(decisions));
  intents.push(...torikumiInfluenceIntents(decisions));
  intents.push(...personnelIntents(decisions, runwayBand));
  intents.push(...transferIntents(decisions));

  // ── Infrastructure: staff hire ─────────────────────────────────────────
  if (decisions.infrastructure?.shouldHireStaff) {
    const intent = baseIntent(
      "personnel",
      "hire_staff",
      decisions.infrastructure.staffRole,
      INTENT_UTILITY.hire_staff,
      INTENT_URGENCY.hire_staff,
      500_000,
      ["Coverage gaps in the back room limit the stable's ceiling."]
    );
    intent.cooldownKey = "staff";
    intents.push(intent);
  }

  // ── Infrastructure: youth academy ──────────────────────────────────────
  if (decisions.infrastructure?.shouldBuildAcademy || decisions.infrastructure?.shouldUpgradeAcademy) {
    const intent = baseIntent(
      "recruitment",
      "academy_invest",
      undefined,
      INTENT_UTILITY.academy_invest,
      INTENT_URGENCY.academy_invest,
      2_000_000,
      ["The pipeline is the stable's future bloodstream."]
    );
    intent.cooldownKey = "academy";
    intent.horizonWeeks = 52;
    intents.push(intent);
  }

  // ── Culture ────────────────────────────────────────────────────────────
  if (decisions.culture?.shouldAct && decisions.culture.targetPersonId && decisions.culture.action) {
    const quote = quoteCulturalAction({
      kind: decisions.culture.action,
      actorHeyaId: heya.id,
      targetPersonId: decisions.culture.targetPersonId,
      tradition: decisions.culture.tradition,
      ritual: decisions.culture.ritual,
      date: getWorldCivilDate(world),
      actor: "npc",
      requestId: `npc-culture-${heya.id}-${week}`,
    });
    const intent = baseIntent(
      "culture",
      "cultural_action",
      decisions.culture.targetPersonId,
      INTENT_UTILITY.cultural_action,
      INTENT_URGENCY.cultural_action,
      quote.ok ? quote.costYen : 0,
      ["Tradition holds the stable's spirit together."]
    );
    intent.cooldownKey = "culture";
    if (!quote.ok) intent.hardRequirementViolations.push("cultural action unavailable");
    intents.push(intent);
  }

  // ── Narrative — low-visibility veto under sanction (moved from execution) ─
  if (decisions.narrative.shouldTriggerEvent && decisions.narrative.eventType) {
    const intent = baseIntent(
      "media",
      "narrative_event",
      decisions.narrative.rikishiId,
      INTENT_UTILITY.narrative_event,
      INTENT_URGENCY.narrative_event,
      0,
      ["The stable's story is told or it is told for them."]
    );
    intent.cooldownKey = "narrative";
    if (heya.governanceStatus === "sanctioned" || heya.governanceStatus === "probation") {
      intent.hardRequirementViolations.push("low visibility under governance sanction");
    }
    intents.push(intent);
  }

  return intents;
}

function financeIntents(
  world: WorldState,
  heya: Heya,
  decisions: AgentDecisions,
  runwayBand: string
): ManagerialIntent[] {
  const intents: ManagerialIntent[] = [];

  if (decisions.finance.shouldSeekRescue) {
    const desperate = runwayBand === "desperate";
    const intent = baseIntent(
      "finance",
      "seek_rescue",
      undefined,
      INTENT_UTILITY.seek_rescue,
      desperate ? INTENT_URGENCY.seek_rescue_desperate : INTENT_URGENCY.seek_rescue_critical,
      0,
      ["The stable cannot meet its obligations — rescue is existential."]
    );
    intent.cooldownKey = "rescue";
    intent.reversibility = "low";
    intents.push(intent);
  }

  if (decisions.finance.shouldBuyMyoseki) {
    const cost = myosekiTargetCost(world, decisions.finance.myosekiId);
    if (cost > 0) {
      const intent = baseIntent(
        "finance",
        "buy_myoseki",
        decisions.finance.myosekiId,
        INTENT_UTILITY.buy_myoseki,
        INTENT_URGENCY.buy_myoseki,
        cost,
        ["Elder stock secures the stable's long-term succession position."]
      );
      intent.cooldownKey = "myoseki";
      intent.mutuallyExclusiveGroup = CAPITAL_ALLOCATION_GROUP;
      intent.reversibility = "low";
      intent.horizonWeeks = 52;
      intents.push(intent);
    }
  }

  // L3 — austerity staff release, evaluated in the PersonnelAgent. The
  // intent is the arbitrated form of the decision; execution validates the
  // target is still rostered at commit time.
  if (decisions.personnel?.fireStaffId) {
    const intent = baseIntent(
      "personnel",
      "fire_staff",
      decisions.personnel.fireStaffId,
      INTENT_UTILITY.fire_staff,
      INTENT_URGENCY.fire_staff,
      0,
      ["Wage drag the stable cannot afford — releasing non-essential staff is survival arithmetic."]
    );
    intent.cooldownKey = "staff";
    intent.reversibility = "low";
    intents.push(intent);
  }

  if (decisions.finance.prepayLoanId) {
    // The prepayment cost IS the remaining balance — the arbiter's reserve
    // floor must see it or the intent would be free money in the ledger.
    const targetLoan = (heya.activeLoans ?? []).find((l) => l.id === decisions.finance.prepayLoanId);
    const payoffCost = targetLoan?.remainingBalance ?? 0;
    const intent = baseIntent(
      "finance",
      "prepay_loan",
      decisions.finance.prepayLoanId,
      INTENT_UTILITY.prepay_loan,
      INTENT_URGENCY.prepay_loan,
      payoffCost,
      ["Interest-bearing debt is a recurring drag — clearing it early is guaranteed return."]
    );
    intent.cooldownKey = "loan_prepayment";
    intent.reversibility = "high";
    intent.horizonWeeks = 26;
    intents.push(intent);
  }

  if (decisions.scouting?.missionTier && decisions.scouting.missionScoutStaffId) {
    // L4A/C9 — the mission utility is already composed and confidence-scaled
    // by the evaluation layer; the arbiter sees the exact canonical cost.
    const intent = baseIntent(
      "scouting",
      "dispatch_scout",
      decisions.scouting.missionScoutStaffId,
      decisions.scouting.missionUtility ?? INTENT_UTILITY.dispatch_scout,
      decisions.scouting.missionUrgency ?? INTENT_URGENCY.dispatch_scout,
      decisions.scouting.missionCostYen ?? 0,
      decisions.scouting.missionUtility !== undefined
        ? ["Vacancy projection outruns visible supply — the stable sends its scout out."]
        : ["Scouting mission dispatch."]
    );
    intent.resourceCosts = { scoutCapacity: 1 };
    intent.cooldownKey = "scouting";
    intent.reversibility = "high";
    intent.horizonWeeks = 8;
    intents.push(intent);
  }

  if (decisions.sponsor?.shouldRecruitSponsor) {
    // L3 relationship-driven utility: donor fatigue halves the pursuit
    // exactly; the sanctioned gate already blocks evaluation upstream.
    const relationshipUtility = sponsorPursuitUtility({
      tier: decisions.sponsor.sponsorTier ?? "T1",
      relationshipStrength: decisions.sponsor.relationshipStrength ?? 1,
      donorFatigueMonthsRemaining: heya.sponsorDriveFatigueMonthsRemaining ?? 0,
      governanceStatus: heya.governanceStatus ?? "good_standing",
    });
    const utility = INTENT_UTILITY.recruit_sponsor + relationshipUtility;
    const intent = baseIntent(
      "finance",
      "recruit_sponsor",
      decisions.sponsor.sponsorId,
      utility,
      INTENT_URGENCY.recruit_sponsor,
      decisions.sponsor.costYen,
      ["A new patron relationship is recurring income the stable does not yet have."]
    );
    intent.cooldownKey = "sponsor";
    intent.horizonWeeks = 26;
    intents.push(intent);
  }

  if (decisions.finance.shouldInvestInFacilities) {
    const cost = weakestFacilityUpgradeCost(heya);
    if (cost > 0) {
      const intent = baseIntent(
        "finance",
        "upgrade_facility",
        undefined,
        INTENT_UTILITY.upgrade_facility,
        INTENT_URGENCY.upgrade_facility,
        cost,
        ["The training environment is the stable's engine room."]
      );
      intent.cooldownKey = "facilities";
      intent.mutuallyExclusiveGroup = CAPITAL_ALLOCATION_GROUP;
      intent.horizonWeeks = 26;
      intents.push(intent);
    }
  }

  return intents;
}

function governanceIntents(heya: Heya, decisions: AgentDecisions): ManagerialIntent[] {
  const intents: ManagerialIntent[] = [];

  if (decisions.governance.shouldReduceScandal) {
    const scandal = heya.scandalScore ?? 0;
    const pardonCost = POLITICAL_FAVORS.find((f) => f.id === "governance_pardon")?.cost ?? Infinity;
    const usesPardon = (heya.politicalCapital ?? 0) >= pardonCost;
    const intent = baseIntent(
      "governance",
      "reduce_scandal",
      undefined,
      // L6/C8 — remembered governance incidents sustain response salience.
      INTENT_UTILITY.reduce_scandal + (decisions.governance.memoryIncidentUtility ?? 0),
      Math.min(100, INTENT_URGENCY.reduce_scandal_base + scandal * SCANDAL_URGENCY_PER_POINT),
      usesPardon ? 0 : SCANDAL_PR_COST,
      ["Scandal pressure threatens the stable's standing."]
    );
    if (usesPardon) intent.resourceCosts.politicalCapital = pardonCost;
    intent.cooldownKey = "scandal";
    intents.push(intent);
  }

  if (decisions.governance.shouldSabotageRival) {
    const intent = baseIntent(
      "governance",
      "sabotage_rival",
      decisions.governance.sabotageTargetId,
      INTENT_UTILITY.sabotage_rival,
      INTENT_URGENCY.sabotage_rival,
      0,
      ["A rival's scandal is an opportunity — pressure applied at the right moment costs them dearly."]
    );
    intent.resourceCosts.politicalCapital = SABOTAGE_POLITICAL_CAPITAL_COST;
    intent.cooldownKey = "sabotage";
    intent.reversibility = "low";
    if ((heya.politicalCapital ?? 0) < SABOTAGE_POLITICAL_CAPITAL_COST) {
      intent.hardRequirementViolations.push("insufficient political capital for sabotage");
    }
    intents.push(intent);
  }

  if (decisions.governance.shouldUsePoliticalFavor) {
    // The exact favor the execution layer would pick — cost and legality
    // mirror it precisely rather than a midpoint estimate.
    const execution = favorExecutionCost(heya);
    const intent = baseIntent(
      "governance",
      "use_favor",
      undefined,
      INTENT_UTILITY.use_favor,
      INTENT_URGENCY.use_favor,
      0,
      ["Political capital is spent best before it is needed most."]
    );
    intent.resourceCosts.politicalCapital = execution;
    intent.cooldownKey = "favor";
    if ((heya.politicalCapital ?? 0) < execution) {
      intent.hardRequirementViolations.push("insufficient political capital for favor costs");
    }
    intents.push(intent);
  }

  return intents;
}

/** Mirror of the execution layer's favor selection: pardon under scandal
 *  pressure, payout when tight on funds, otherwise matchmaking influence. */
function favorExecutionCost(heya: Heya): number {
  const favorId =
    (heya.scandalScore ?? 0) > 15
      ? "governance_pardon"
      : heya.funds < SCANDAL_PR_COST
        ? "advance_payout"
        : "matchmaking_avoid";
  return POLITICAL_FAVORS.find((f) => f.id === favorId)?.cost ?? FAVOR_POLITICAL_CAPITAL_COST;
}

function rivalryIntents(decisions: AgentDecisions): ManagerialIntent[] {
  if (!decisions.rivalry.escalateRivalry && !decisions.rivalry.deescalateRivalry) return [];
  const vendetta = decisions.rivalry.vendetta === true;
  // C11.2 — the typed target identity rides the intent for attribution/audit;
  // execution re-reads the decision's typed target directly.
  const target = decisions.rivalry.target;
  const targetRef =
    target?.kind === "heya" ? `heya:${target.heyaId}` : target?.kind === "pair" ? `pair:${target.pairKey}` : undefined;
  // C11.5 — heated+ rivalries (heat ≥ 40) escalate decision salience: +10 urgency.
  const heatedBoost = (decisions.rivalry.targetHeat ?? 0) >= RIVALRY_HEAT_SIMMERING_MAX ? 10 : 0;
  const intent = baseIntent(
    "rivalry",
    decisions.rivalry.escalateRivalry ? "escalate" : "deescalate",
    targetRef,
    // L6/C8 — remembered incidents add salience exactly (capped upstream).
    INTENT_UTILITY.rivalry_shift + (decisions.rivalry.memoryIncidentUtility ?? 0),
    Math.min(
      100,
      INTENT_URGENCY.rivalry_shift +
        (vendetta ? INTENT_URGENCY.rivalry_shift_vendetta_bonus : 0) +
        heatedBoost
    ),
    0,
    [decisions.rivalry.escalateRivalry ? "The rivalry demands pressure." : "The feud has run its course."]
  );
  intent.cooldownKey = "rivalry";
  return [intent];
}

/**
 * C11.4 — torikumi influence registration: a rivalry-domain portfolio intent
 * with basho cooldown. Cost is exact — 8 political capital per requested
 * bout — and the arbiter sees it as a resourceCost like any other.
 */
function torikumiInfluenceIntents(decisions: AgentDecisions): ManagerialIntent[] {
  const reg = decisions.rivalry.influenceRegistration;
  if (!reg) return [];
  const targetRef =
    reg.target.kind === "heya" ? `heya:${reg.target.heyaId}` : `pair:${reg.target.pairKey}`;
  const cost = reg.boutsTotal * TORIKUMI_INFLUENCE_COST_PER_BOUT;
  const intent = baseIntent(
    "rivalry",
    "influence_torikumi",
    targetRef,
    INTENT_UTILITY.rivalry_shift,
    INTENT_URGENCY.rivalry_shift,
    0,
    [
      reg.direction === "attract"
        ? "The committee can be persuaded — let the bout happen."
        : "The committee can be persuaded — keep them apart.",
    ]
  );
  intent.resourceCosts = { politicalCapital: cost };
  intent.cooldownKey = "torikumi_influence";
  return [intent];
}

function personnelIntents(decisions: AgentDecisions, runwayBand: string): ManagerialIntent[] {
  const intents: ManagerialIntent[] = [];
  const personnel = decisions.personnel;
  if (!personnel) return intents;

  if (personnel.shouldForceRetire) {
    const intent = baseIntent(
      "personnel",
      "force_retire",
      personnel.forceRetireTargetId,
      INTENT_UTILITY.force_retire,
      INTENT_URGENCY.force_retire,
      0,
      ["Roster space is finite — the stagnant veteran makes way for the next generation."]
    );
    intent.cooldownKey = "retirement";
    intent.reversibility = "low";
    intents.push(intent);
  }

  if (personnel.shouldInsolvencyExodus) {
    // Crisis-adjacent survival shedding: below the JSA-critical tier the
    // exodus is near-mandatory. Urgency scales with distress — desperate
    // stables treat it as existential, critical stables as pressing.
    const intent = baseIntent(
      "personnel",
      "insolvency_exodus",
      personnel.exodusTargetId,
      INTENT_UTILITY.insolvency_exodus,
      runwayBand === "desperate"
        ? INTENT_URGENCY.insolvency_exodus_desperate
        : INTENT_URGENCY.insolvency_exodus_critical,
      0,
      ["The stable cannot feed mouths it does not need — the oldest unsalaried deshi is let go."]
    );
    intent.cooldownKey = "exodus";
    intent.reversibility = "low";
    intents.push(intent);
  }

  return intents;
}

/**
 * Posture intents (C5 step 8 class): training intensity and scouting posture.
 * Emitted only when the worker recommendation diverges from the incumbent
 * state — reaffirmation costs nothing and emits nothing.
 */
export function producePostureIntents(
  proposedIntensity: TrainingIntensity,
  incumbentIntensity: TrainingIntensity | undefined,
  injuredShare: number
): ManagerialIntent[] {
  const intents: ManagerialIntent[] = [];

  if (incumbentIntensity !== undefined && proposedIntensity !== incumbentIntensity) {
    // Injury-cluster-driven reductions are high-value protective moves —
    // calibrated well above baseline so hysteresis yields to real pressure.
    const injuryDriven =
      injuredShare >= 0.3 &&
      (proposedIntensity === "conservative" || proposedIntensity === "balanced") &&
      (incumbentIntensity === "intensive" || incumbentIntensity === "punishing");
    const intent = baseIntent(
      "training",
      "set_intensity",
      undefined,
      injuryDriven ? 65 : INTENT_UTILITY.set_intensity,
      injuryDriven ? INTENT_URGENCY.set_intensity_injury_cluster : INTENT_URGENCY.set_intensity,
      0,
      [`Training intensity should shift ${incumbentIntensity} → ${proposedIntensity}.`]
    );
    // The posture VALUE encodes in the id's third segment so distinct levels
    // are distinct intents, while targetRef stays undefined — all levels
    // contend for the same hysteresis slot ("training:heya").
    intent.intentId = `training:set_intensity:${proposedIntensity}`;
    intents.push(intent);
  }


  return intents;
}

/**
 * Bid-policy posture intent (C5 recruitment-policy intent-ization): the
 * standing NPC bid policy is posture-class state — it bridges non-review
 * weeks (weekly gap controller + monthly vacancy fills consume it), so it
 * belongs inside the same arbitration/hysteresis discipline as training and
 * scouting postures rather than being rewritten unfiltered every review.
 * Emitted only when the agent-proposed triple diverges from the incumbent
 * policy exactly — a stable policy emits nothing.
 */
export function produceBidPostureIntent(
  proposed: { maxBid: number; shouldBid: boolean; bidStrategy: "aggressive" | "moderate" | "conservative" },
  incumbent: { maxBid: number; shouldBid: boolean; bidStrategy: "aggressive" | "moderate" | "conservative" } | undefined
): ManagerialIntent[] {
  if (incumbent === undefined) return [];
  if (
    proposed.shouldBid === incumbent.shouldBid &&
    proposed.bidStrategy === incumbent.bidStrategy &&
    proposed.maxBid === incumbent.maxBid
  ) {
    return [];
  }
  const intent = baseIntent(
    "recruitment",
    "set_bid_posture",
    undefined,
    INTENT_UTILITY.set_bid_posture,
    INTENT_URGENCY.set_bid_posture,
    0,
    [
      proposed.shouldBid !== incumbent.shouldBid
        ? `Bidding posture should ${proposed.shouldBid ? "open" : "close"}.`
        : proposed.bidStrategy !== incumbent.bidStrategy
          ? `Bid strategy should shift ${incumbent.bidStrategy} → ${proposed.bidStrategy}.`
          : `Bid ceiling should move ¥${incumbent.maxBid.toLocaleString("en-US")} → ¥${proposed.maxBid.toLocaleString("en-US")}.`,
    ]
  );
  // The posture VALUE encodes in the id so distinct policies are distinct
  // intents contending for the same hysteresis slot ("recruitment:heya").
  intent.intentId = `recruitment:set_bid_posture:${proposed.bidStrategy}:${proposed.shouldBid ? "bid" : "hold"}`;
  return [intent];
}
