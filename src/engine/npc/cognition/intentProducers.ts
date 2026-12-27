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
import type { TrainingIntensity } from "@/engine/types/training";
import {
  INTENT_UTILITY,
  INTENT_URGENCY,
  SCANDAL_URGENCY_PER_POINT,
  FAVOR_POLITICAL_CAPITAL_COST,
} from "@/constants/engine/cognition";
import { MAX_FACILITY_LEVEL } from "@/constants/engine/facilities";
import { getUpgradeCostEstimate } from "@/engine/economy/facilities";
import { quoteCulturalAction } from "@/engine/uranai/culturalActions";
import { getWorldCivilDate } from "@/engine/calendar/worldCivilDate";
import { POLITICAL_FAVORS } from "@/engine/governance/services/PoliticalFavorsService";
import { SCANDAL_PR_COST } from "@/engine/governance/services/ScandalService";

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
export function produceActionIntents(
  world: WorldState,
  heya: Heya,
  decisions: AgentDecisions,
  runwayBand: string,
  week: number
): ManagerialIntent[] {
  const intents: ManagerialIntent[] = [];

  // ── Finance: crisis rescue (crisis-class urgency at desperate) ─────────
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

  // ── Finance: myoseki purchase ──────────────────────────────────────────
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

  // ── Finance: facility investment ───────────────────────────────────────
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

  // ── Governance: scandal reduction — urgency scales with the score ──────
  if (decisions.governance.shouldReduceScandal) {
    const scandal = heya.scandalScore ?? 0;
    const pardonCost = POLITICAL_FAVORS.find((f) => f.id === "governance_pardon")?.cost ?? Infinity;
    const usesPardon = (heya.politicalCapital ?? 0) >= pardonCost;
    const intent = baseIntent(
      "governance",
      "reduce_scandal",
      undefined,
      INTENT_UTILITY.reduce_scandal,
      Math.min(100, INTENT_URGENCY.reduce_scandal_base + scandal * SCANDAL_URGENCY_PER_POINT),
      usesPardon ? 0 : SCANDAL_PR_COST,
      ["Scandal pressure threatens the stable's standing."]
    );
    if (usesPardon) intent.resourceCosts.politicalCapital = pardonCost;
    intent.cooldownKey = "scandal";
    intents.push(intent);
  }

  // ── Governance: political favor — legality veto when capital short ─────
  if (decisions.governance.shouldUsePoliticalFavor) {
    const intent = baseIntent(
      "governance",
      "use_favor",
      undefined,
      INTENT_UTILITY.use_favor,
      INTENT_URGENCY.use_favor,
      0,
      ["Political capital is spent best before it is needed most."]
    );
    intent.resourceCosts.politicalCapital = FAVOR_POLITICAL_CAPITAL_COST;
    intent.cooldownKey = "favor";
    if ((heya.politicalCapital ?? 0) < FAVOR_POLITICAL_CAPITAL_COST) {
      intent.hardRequirementViolations.push("insufficient political capital for favor costs");
    }
    intents.push(intent);
  }

  // ── Rivalry: posture shift ─────────────────────────────────────────────
  if (decisions.rivalry.escalateRivalry || decisions.rivalry.deescalateRivalry) {
    const vendetta = decisions.rivalry.vendetta === true;
    const intent = baseIntent(
      "rivalry",
      decisions.rivalry.escalateRivalry ? "escalate" : "deescalate",
      undefined,
      INTENT_UTILITY.rivalry_shift,
      Math.min(
        100,
        INTENT_URGENCY.rivalry_shift + (vendetta ? INTENT_URGENCY.rivalry_shift_vendetta_bonus : 0)
      ),
      0,
      [decisions.rivalry.escalateRivalry ? "The rivalry demands pressure." : "The feud has run its course."]
    );
    intent.cooldownKey = "rivalry";
    intents.push(intent);
  }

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

/**
 * Posture intents (C5 step 8 class): training intensity and scouting posture.
 * Emitted only when the worker recommendation diverges from the incumbent
 * state — reaffirmation costs nothing and emits nothing.
 */
export function producePostureIntents(
  proposedIntensity: TrainingIntensity,
  incumbentIntensity: TrainingIntensity | undefined,
  proposedScouting: "none" | "passive" | "active" | "aggressive",
  incumbentScouting: "none" | "passive" | "active" | "aggressive" | undefined,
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

  if (incumbentScouting !== undefined && proposedScouting !== incumbentScouting) {
    const intent = baseIntent(
      "scouting",
      "set_scouting_posture",
      undefined,
      INTENT_UTILITY.set_scouting_posture,
      INTENT_URGENCY.set_scouting_posture,
      0,
      [`Scouting posture should shift ${incumbentScouting} → ${proposedScouting}.`]
    );
    intent.intentId = `scouting:set_scouting_posture:${proposedScouting}`;
    intents.push(intent);
  }

  return intents;
}
