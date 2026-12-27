/**
 * portfolioArbiter.ts — the exact arbitration algorithm of the managerial
 * cognition kernel (plan-d4440296c7a233a4 §3 C5 — binding contract).
 *
 * Pure and deterministic: no RNG, no Date, no Map-iteration dependence.
 * Validation → cooldowns → adjusted score → total-order sort → greedy
 * resource-checked selection → hysteresis → crisis override.
 */
import {
  CRISIS_URGENCY_THRESHOLD,
  DOMAIN_COOLDOWN_WEEKS,
  HYSTERESIS_SCORE_MARGIN,
  HYSTERESIS_WEEKS_ELAPSED,
  POSTURE_ACTION_KINDS,
  UTILITY_SELECTION_FLOOR,
} from "@/constants/engine/cognition";
import type {
  ManagerialIntent,
  PortfolioDecision,
  ResourceKind,
} from "@/engine/npc/cognition/intents";

export interface ArbitrationInput {
  heyaId: string;
  oyakataId: string;
  week: number;
  year: number;
  funds: number;
  /** exact reserve floor enforced this review */
  reserveFloorYen: number;
  attentionBudget: number;
  focusSlots: number;
  politicalCapital: number;
  foreignSlotOccupied: boolean;
  freeScoutCount: number;
  /** riskAppetite × 100, precomputed by the caller from the policy profile */
  riskBudget: number;
  intents: ManagerialIntent[];
  /** cooldownKey → week of last execution */
  cooldowns: Record<string, number>;
  /** posture slot `${domain}:${targetRef ?? "heya"}` → incumbent record */
  incumbentPostures: Record<
    string,
    { intentId: string; weekChanged: number; reevaluatedScore: number }
  >;
  /** true when this review is a wakeup (context echo for the record) */
  rotationSkipped?: boolean;
}

interface ResourceLedger {
  funds: number;
  attention: number;
  focusSlots: number;
  politicalCapital: number;
  foreignSlot: number;
  scoutCapacity: number;
  riskBudget: number;
}

function adjustedScore(intent: ManagerialIntent): number {
  // C5 step 3: urgency amplifies but never more than 1.5×.
  return intent.utility * (0.5 + intent.urgency / 200);
}

function postureSlotKey(intent: ManagerialIntent): string {
  return `${intent.domain}:${intent.targetRef ?? "heya"}`;
}

/**
 * Arbitrate one heya's intent portfolio for one review. Exact algorithm per
 * C5 steps 1–9; deferral-reason precedence follows the spec's enumeration
 * order: veto → cooldown → excluded_alternative → insufficient_funds →
 * insufficient_resource → attention_budget → below_threshold → hysteresis.
 */
export function arbitratePortfolio(input: ArbitrationInput): PortfolioDecision {
  const { week, year } = input;

  // Step 1 — validation: illegal intents are never selectable.
  const vetoed: PortfolioDecision["vetoed"] = [];
  const legal: ManagerialIntent[] = [];
  for (const intent of input.intents) {
    if (intent.hardRequirementViolations.length > 0) {
      vetoed.push({ intentId: intent.intentId, violations: [...intent.hardRequirementViolations] });
    } else {
      legal.push(intent);
    }
  }

  // Steps 3–4 — adjusted score + total-order sort (no insertion-order dependence).
  const scored = legal.map((intent) => ({ intent, s: adjustedScore(intent) }));
  scored.sort((a, b) => {
    if (b.s !== a.s) return b.s - a.s;
    if (b.intent.utility !== a.intent.utility) return b.intent.utility - a.intent.utility;
    if (a.intent.domain !== b.intent.domain) return a.intent.domain < b.intent.domain ? -1 : 1;
    if (a.intent.intentId !== b.intent.intentId) return a.intent.intentId < b.intent.intentId ? -1 : 1;
    return 0;
  });

  // Step 6 — resource ledger.
  const ledger: ResourceLedger = {
    funds: input.funds - input.reserveFloorYen,
    attention: input.attentionBudget,
    focusSlots: input.focusSlots,
    politicalCapital: input.politicalCapital,
    foreignSlot: input.foreignSlotOccupied ? 0 : 1,
    scoutCapacity: input.freeScoutCount,
    riskBudget: input.riskBudget,
  };

  const selected: PortfolioDecision["selected"] = [];
  const deferred: PortfolioDecision["deferred"] = [];
  const claimedGroups = new Set<string>();

  // Steps 2, 5, 7, 8, 9 — greedy walk in sorted order.
  for (const { intent, s } of scored) {
    // Step 2 — cooldown filter.
    if (intent.cooldownKey !== undefined) {
      const duration = DOMAIN_COOLDOWN_WEEKS[intent.cooldownKey] ?? 0;
      const lastWeek = input.cooldowns[intent.cooldownKey];
      if (lastWeek !== undefined && week - lastWeek < duration) {
        deferred.push({ intentId: intent.intentId, reason: "cooldown" });
        continue;
      }
    }

    // Step 5a — mutually exclusive group.
    if (intent.mutuallyExclusiveGroup !== undefined && claimedGroups.has(intent.mutuallyExclusiveGroup)) {
      deferred.push({ intentId: intent.intentId, reason: "excluded_alternative" });
      continue;
    }

    // Step 5b — funds cost against the reserve floor. Free intents never
    // consult the ledger: a zero-cost action cannot push funds below the
    // floor even when funds already sit beneath it.
    if (intent.costYen > 0 && intent.costYen > ledger.funds) {
      deferred.push({ intentId: intent.intentId, reason: "insufficient_funds" });
      continue;
    }

    // Step 5c — non-funds resources.
    let resourceBlocked = false;
    for (const [kind, amount] of Object.entries(intent.resourceCosts)) {
      if (amount !== undefined && amount > ledger[kind as ResourceKind]) {
        resourceBlocked = true;
        break;
      }
    }
    if (resourceBlocked) {
      deferred.push({ intentId: intent.intentId, reason: "insufficient_resource" });
      continue;
    }

    // Step 5d / 9 — attention budget, bypassed only by crisis urgency.
    const isCrisis = intent.urgency >= CRISIS_URGENCY_THRESHOLD;
    if (!isCrisis && ledger.attention <= 0) {
      deferred.push({ intentId: intent.intentId, reason: "attention_budget" });
      continue;
    }

    // Step 7 — selection floor.
    if (intent.utility < UTILITY_SELECTION_FLOOR) {
      deferred.push({ intentId: intent.intentId, reason: "below_threshold" });
      continue;
    }

    // Step 8 — hysteresis for posture-class intents.
    if (POSTURE_ACTION_KINDS.has(intent.actionKind)) {
      const incumbent = input.incumbentPostures[postureSlotKey(intent)];
      if (incumbent !== undefined && incumbent.intentId !== intent.intentId) {
        const margin = s - incumbent.reevaluatedScore;
        const elapsed = week - incumbent.weekChanged;
        if (margin < HYSTERESIS_SCORE_MARGIN && elapsed < HYSTERESIS_WEEKS_ELAPSED) {
          deferred.push({ intentId: intent.intentId, reason: "hysteresis" });
          continue;
        }
      }
    }

    // Selection — debit the ledger.
    ledger.funds -= intent.costYen;
    for (const [kind, amount] of Object.entries(intent.resourceCosts)) {
      if (amount !== undefined) ledger[kind as ResourceKind] -= amount;
    }
    if (!isCrisis) ledger.attention -= 1;
    if (intent.mutuallyExclusiveGroup !== undefined) claimedGroups.add(intent.mutuallyExclusiveGroup);
    selected.push({ intent, executionOrder: selected.length });
  }

  return {
    week,
    year,
    heyaId: input.heyaId,
    oyakataId: input.oyakataId,
    selected,
    deferred,
    vetoed,
    reserveFloorYen: input.reserveFloorYen,
    rotationSkipped: input.rotationSkipped ?? false,
    correlationId: `${input.heyaId}:${year}:${week}`,
  };
}
