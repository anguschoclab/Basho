/**
 * kernelDeterminism.test.ts — L2 red-test gate for kernel determinism
 * (plan-d4440296c7a233a4 §4 L2 item 5).
 *
 * Identical fixture inputs produce byte-identical portfolio decisions across
 * two independent runs — including selection ordering. Determinism is the
 * canon's non-negotiable; the kernel's sort/discipline must never depend on
 * Map iteration order, insertion order, or object identity.
 */
import { describe, it, expect } from "vitest";
import {
  arbitratePortfolio,
  type ArbitrationInput,
} from "@/engine/npc/cognition/portfolioArbiter";
import type { ManagerialIntent } from "@/engine/npc/cognition/intents";

function intent(overrides: Partial<ManagerialIntent> = {}): ManagerialIntent {
  return {
    intentId: "finance:buy_myoseki:heya",
    domain: "finance",
    actionKind: "buy_myoseki",
    utility: 50,
    urgency: 50,
    costYen: 0,
    resourceCosts: {},
    horizonWeeks: 12,
    reversibility: "medium",
    confidence: "high",
    rationale: ["test"],
    hardRequirementViolations: [],
    ...overrides,
  };
}

/** A deliberately varied intent set — ties, groups, costs, cooldowns — the
 *  shapes most prone to accidental nondeterminism. */
function variedIntents(): ManagerialIntent[] {
  return [
    intent({ intentId: "finance:buy_myoseki:heya", utility: 50, urgency: 80, costYen: 500_000, cooldownKey: "myoseki" }),
    intent({ intentId: "culture:hold_ceremony:heya", domain: "culture", actionKind: "hold_ceremony", utility: 40, urgency: 80 }),
    intent({ intentId: "training:set_intensity:heya", domain: "training", actionKind: "set_intensity", utility: 40, urgency: 80 }),
    intent({ intentId: "rivalry:escalate:heya-2", domain: "rivalry", actionKind: "escalate", targetRef: "heya-2", utility: 40, urgency: 80 }),
    intent({ intentId: "finance:upgrade_facility:training", actionKind: "upgrade_facility", targetRef: "training", utility: 65, urgency: 30, costYen: 1_000_000, mutuallyExclusiveGroup: "spend" }),
    intent({ intentId: "finance:upgrade_facility:recovery", actionKind: "upgrade_facility", targetRef: "recovery", utility: 60, urgency: 30, costYen: 1_000_000, mutuallyExclusiveGroup: "spend" }),
    intent({ intentId: "governance:use_favor:ichimon", domain: "governance", actionKind: "use_favor", utility: 45, urgency: 40, resourceCosts: { politicalCapital: 30 } }),
    intent({ intentId: "media:press_release:heya", domain: "media", actionKind: "press_release", utility: 21, urgency: 10 }),
  ];
}

function input(intents: ManagerialIntent[]): ArbitrationInput {
  return {
    heyaId: "heya-1",
    oyakataId: "oya-1",
    week: 42,
    year: 2001,
    funds: 10_000_000,
    reserveFloorYen: 4_000_000,
    attentionBudget: 3,
    focusSlots: 2,
    politicalCapital: 50,
    foreignSlotOccupied: false,
    freeScoutCount: 1,
    riskBudget: 50,
    intents,
    cooldowns: {},
    incumbentPostures: {},
  };
}

describe("kernel determinism", () => {
  it("identical inputs produce byte-identical decisions across two runs", () => {
    const a = arbitratePortfolio(input(variedIntents()));
    const b = arbitratePortfolio(input(variedIntents()));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("selection order is stable and pinned for the varied fixture", () => {
    const decision = arbitratePortfolio(input(variedIntents()));
    // Pin the exact expected order so any sort regression fails loudly.
    // Scores (s = utility × (0.5 + urgency/200)), all below the crisis band:
    //   buy_myoseki                50 × 0.9  = 45.0
    //   upgrade_facility:training  65 × 0.65 = 42.25
    //   upgrade_facility:recovery  60 × 0.65 = 39.0  (group-excluded)
    //   ceremony/intensity/escalate 40 × 0.9 = 36.0  (ties → domain asc → intentId asc)
    //   use_favor                  45 × 0.7  = 31.5
    //   press_release              21 × 0.55 = 11.55 — above floor but lowest
    // Attention budget 3, all non-crisis: exactly the top three consume it.
    expect(decision.selected.map((s) => s.intent.intentId)).toEqual([
      "finance:buy_myoseki:heya",
      "finance:upgrade_facility:training",
      "culture:hold_ceremony:heya",
    ]);
  });

  it("deferred entries carry deterministic ordering too", () => {
    const decision = arbitratePortfolio(input(variedIntents()));
    const a = JSON.stringify(decision.deferred);
    const b = JSON.stringify(arbitratePortfolio(input(variedIntents())).deferred);
    expect(a).toBe(b);
  });
});
