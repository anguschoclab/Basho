/**
 * portfolioArbiter.test.ts — L2 red-test gate for the managerial cognition
 * kernel arbiter (plan-d4440296c7a233a4 §3 C5, §4 L2 item 1).
 *
 * Pins the exact arbitration algorithm: validation → cooldowns → adjusted
 * score → total-order sort → greedy resource-checked selection → hysteresis
 * → crisis override. Every scenario below is a verbatim contract scenario
 * from the lane spec; arithmetic expectations are exact, not approximate.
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
    rationale: ["test rationale"],
    hardRequirementViolations: [],
    ...overrides,
  };
}

function input(overrides: Partial<ArbitrationInput> = {}): ArbitrationInput {
  return {
    heyaId: "heya-1",
    oyakataId: "oya-1",
    week: 10,
    year: 2000,
    funds: 100_000_000,
    reserveFloorYen: 6_000_000,
    attentionBudget: 2,
    focusSlots: 3,
    politicalCapital: 50,
    foreignSlotOccupied: false,
    freeScoutCount: 1,
    riskBudget: 50,
    intents: [],
    cooldowns: {},
    incumbentPostures: {},
    ...overrides,
  };
}

describe("portfolioArbiter — mutually exclusive groups", () => {
  it("two intents in the same group: exactly the higher-scored one is selected, other deferred(excluded_alternative)", () => {
    const a = intent({
      intentId: "finance:buy_myoseki:heya",
      utility: 60,
      urgency: 0,
      mutuallyExclusiveGroup: "finance-posture",
    });
    const b = intent({
      intentId: "finance:sell_myoseki:heya",
      actionKind: "sell_myoseki",
      utility: 40,
      urgency: 0,
      mutuallyExclusiveGroup: "finance-posture",
    });
    const decision = arbitratePortfolio(input({ intents: [b, a] }));
    expect(decision.selected.map((s) => s.intent.intentId)).toEqual(["finance:buy_myoseki:heya"]);
    expect(decision.deferred).toEqual([
      { intentId: "finance:sell_myoseki:heya", reason: "excluded_alternative" },
    ]);
  });

  it("intents in different groups can both be selected", () => {
    const a = intent({ intentId: "finance:buy_myoseki:heya", utility: 60, urgency: 0, mutuallyExclusiveGroup: "g1" });
    const b = intent({ intentId: "finance:sell_myoseki:heya", actionKind: "sell_myoseki", utility: 40, urgency: 0, mutuallyExclusiveGroup: "g2" });
    const decision = arbitratePortfolio(input({ intents: [a, b] }));
    expect(decision.selected).toHaveLength(2);
  });
});

describe("portfolioArbiter — tie-break determinism", () => {
  it("equal adjusted scores resolve by (utility desc, domain asc, intentId asc)", () => {
    // Construct an exact tie on adjusted score: s = utility × (0.5 + urgency/200).
    // a: 40 × (0.5 + 80/200) = 40 × 0.9 = 36; b: 50 × (0.5 + 44/200) = 50 × 0.72 = 36.
    // Both urgencies stay below the crisis-override band (90) so attention applies.
    // Tie on s → utility desc puts b(50) before a(40).
    const a = intent({ intentId: "culture:hold_ceremony:heya", domain: "culture", actionKind: "hold_ceremony", utility: 40, urgency: 80 });
    const b = intent({ intentId: "finance:buy_myoseki:heya", utility: 50, urgency: 44 });
    const decision = arbitratePortfolio(input({ intents: [a, b], attentionBudget: 1 }));
    expect(decision.selected.map((s) => s.intent.intentId)).toEqual(["finance:buy_myoseki:heya"]);
    expect(decision.deferred).toEqual([{ intentId: "culture:hold_ceremony:heya", reason: "attention_budget" }]);
  });

  it("utility tie resolves by domain ascending", () => {
    // Same domain-independent values; identical utility and urgency → domain asc decides:
    // "culture" < "finance" lexicographically, so culture wins the single attention slot.
    const a = intent({ intentId: "finance:buy_myoseki:heya", utility: 50, urgency: 50 });
    const b = intent({ intentId: "culture:hold_ceremony:heya", domain: "culture", actionKind: "hold_ceremony", utility: 50, urgency: 50 });
    const decision = arbitratePortfolio(input({ intents: [a, b], attentionBudget: 1 }));
    expect(decision.selected.map((s) => s.intent.intentId)).toEqual(["culture:hold_ceremony:heya"]);
  });

  it("input-order permutation invariance: shuffled input yields byte-identical decision", () => {
    const intents = [
      intent({ intentId: "finance:buy_myoseki:heya", utility: 55, urgency: 30 }),
      intent({ intentId: "culture:hold_ceremony:heya", domain: "culture", actionKind: "hold_ceremony", utility: 50, urgency: 50 }),
      intent({ intentId: "training:set_intensity:heya", domain: "training", actionKind: "set_intensity", utility: 45, urgency: 70 }),
      intent({ intentId: "rivalry:escalate:heya-2", domain: "rivalry", actionKind: "escalate", targetRef: "heya-2", utility: 60, urgency: 20 }),
    ];
    const forward = arbitratePortfolio(input({ intents }));
    const reversed = arbitratePortfolio(input({ intents: [...intents].reverse() }));
    const rotated = arbitratePortfolio(input({ intents: [intents[2], intents[3], intents[0], intents[1]] }));
    expect(JSON.stringify(reversed)).toBe(JSON.stringify(forward));
    expect(JSON.stringify(rotated)).toBe(JSON.stringify(forward));
  });
});

describe("portfolioArbiter — reserve floor", () => {
  it("funds ¥8M, floor ¥6M: ¥3M spend deferred(insufficient_funds), ¥1.5M spend selected", () => {
    const big = intent({ intentId: "finance:buy_myoseki:heya", costYen: 3_000_000, utility: 60, urgency: 50 });
    const small = intent({ intentId: "facilities:upgrade:training", domain: "finance", actionKind: "upgrade_facility", targetRef: "training", costYen: 1_500_000, utility: 50, urgency: 50 });
    const decision = arbitratePortfolio(
      input({ intents: [big, small], funds: 8_000_000, reserveFloorYen: 6_000_000, attentionBudget: 2 })
    );
    expect(decision.selected.map((s) => s.intent.intentId)).toEqual(["facilities:upgrade:training"]);
    expect(decision.deferred).toEqual([{ intentId: "finance:buy_myoseki:heya", reason: "insufficient_funds" }]);
    expect(decision.reserveFloorYen).toBe(6_000_000);
  });

  it("sequential debits: two ¥1.2M spends against ¥2M spendable — only the first is selected", () => {
    const a = intent({ intentId: "finance:buy_myoseki:heya", costYen: 1_200_000, utility: 60, urgency: 50 });
    const b = intent({ intentId: "facilities:upgrade:training", domain: "finance", actionKind: "upgrade_facility", targetRef: "training", costYen: 1_200_000, utility: 50, urgency: 50 });
    const decision = arbitratePortfolio(
      input({ intents: [a, b], funds: 8_000_000, reserveFloorYen: 6_000_000, attentionBudget: 2 })
    );
    expect(decision.selected.map((s) => s.intent.intentId)).toEqual(["finance:buy_myoseki:heya"]);
    expect(decision.deferred).toEqual([{ intentId: "facilities:upgrade:training", reason: "insufficient_funds" }]);
  });

  it("free intents are never blocked by the funds ledger", () => {
    const free = intent({ intentId: "culture:hold_ceremony:heya", domain: "culture", actionKind: "hold_ceremony", costYen: 0, utility: 50, urgency: 50 });
    const decision = arbitratePortfolio(input({ intents: [free], funds: 0, reserveFloorYen: 6_000_000 }));
    expect(decision.selected).toHaveLength(1);
  });
});

describe("portfolioArbiter — attention budget and crisis override", () => {
  it("4 high-utility intents with budget 2: exactly 2 selected, others deferred(attention_budget)", () => {
    const mk = (id: string, u: number) => intent({ intentId: id, domain: "finance", utility: u, urgency: 40 });
    const decision = arbitratePortfolio(
      input({
        intents: [mk("finance:a:x", 90), mk("finance:b:x", 80), mk("finance:c:x", 70), mk("finance:d:x", 60)],
        attentionBudget: 2,
      })
    );
    expect(decision.selected.map((s) => s.intent.intentId)).toEqual(["finance:a:x", "finance:b:x"]);
    expect(decision.deferred).toEqual([
      { intentId: "finance:c:x", reason: "attention_budget" },
      { intentId: "finance:d:x", reason: "attention_budget" },
    ]);
  });

  it("crisis intent (urgency ≥ 90) bypasses the attention budget but not the funds check", () => {
    const crisis = intent({ intentId: "finance:seek_rescue:heya", actionKind: "seek_rescue", utility: 70, urgency: 95 });
    const filler1 = intent({ intentId: "finance:a:x", utility: 80, urgency: 40 });
    const filler2 = intent({ intentId: "finance:b:x", utility: 75, urgency: 40 });
    const decision = arbitratePortfolio(input({ intents: [crisis, filler1, filler2], attentionBudget: 2 }));
    // All three fit: crisis bypasses the budget, fillers consume the 2 slots.
    expect(decision.selected).toHaveLength(3);
    expect(decision.selected.map((s) => s.intent.intentId)).toContain("finance:seek_rescue:heya");
  });

  it("crisis intent does NOT bypass insufficient funds", () => {
    const crisis = intent({ intentId: "finance:seek_rescue:heya", actionKind: "seek_rescue", utility: 70, urgency: 95, costYen: 5_000_000 });
    const decision = arbitratePortfolio(input({ intents: [crisis], funds: 8_000_000, reserveFloorYen: 6_000_000 }));
    expect(decision.selected).toHaveLength(0);
    expect(decision.deferred).toEqual([{ intentId: "finance:seek_rescue:heya", reason: "insufficient_funds" }]);
  });
});

describe("portfolioArbiter — cooldowns", () => {
  it("intent with active cooldown is deferred(cooldown) even at utility 100", () => {
    const hot = intent({ intentId: "finance:buy_myoseki:heya", utility: 100, urgency: 80, cooldownKey: "myoseki" });
    const decision = arbitratePortfolio(input({ intents: [hot], cooldowns: { myoseki: 9 } }));
    // week 10, last execution week 9, cooldown 12 → active.
    expect(decision.selected).toHaveLength(0);
    expect(decision.deferred).toEqual([{ intentId: "finance:buy_myoseki:heya", reason: "cooldown" }]);
  });

  it("expired cooldown does not block", () => {
    const hot = intent({ intentId: "finance:buy_myoseki:heya", utility: 100, urgency: 80, cooldownKey: "myoseki" });
    // week 10, last execution week -5 → 15 elapsed ≥ 12 → free.
    const decision = arbitratePortfolio(input({ intents: [hot], cooldowns: { myoseki: -5 } }));
    expect(decision.selected).toHaveLength(1);
  });
});

describe("portfolioArbiter — hysteresis", () => {
  // Posture-slot keying: hysteresis keys are `${domain}:${targetRef ?? "heya"}` —
  // the controlled SLOT, not the value. A heya-wide intensity challenger (no
  // targetRef) keys to "training:heya" regardless of which intensity it selects,
  // so switching balanced→intensive contends with the incumbent's slot record.
  const INCUMBENT_KEY = "training:heya";

  it("same-domain posture challenger with margin 10 (< 15) within 4 weeks → deferred(hysteresis)", () => {
    // Incumbent re-evaluated at s=40; challenger at s=50 — margin 10, changed 2 weeks ago.
    const challenger = intent({
      intentId: "training:set_intensity:intensive",
      domain: "training",
      actionKind: "set_intensity",
      utility: 50,
      urgency: 100, // s = 50 × (0.5+0.5) = 50
    });
    const decision = arbitratePortfolio(
      input({
        intents: [challenger],
        incumbentPostures: {
          [INCUMBENT_KEY]: { intentId: "training:set_intensity:balanced", weekChanged: 8, reevaluatedScore: 40 },
        },
      })
    );
    expect(decision.selected).toHaveLength(0);
    expect(decision.deferred).toEqual([{ intentId: "training:set_intensity:intensive", reason: "hysteresis" }]);
  });

  it("margin 16 (≥ 15) → selected", () => {
    const challenger = intent({
      intentId: "training:set_intensity:intensive",
      domain: "training",
      actionKind: "set_intensity",
      utility: 56,
      urgency: 100, // s = 56 — margin 16 over 40
    });
    const decision = arbitratePortfolio(
      input({
        intents: [challenger],
        incumbentPostures: {
          [INCUMBENT_KEY]: { intentId: "training:set_intensity:balanced", weekChanged: 8, reevaluatedScore: 40 },
        },
      })
    );
    expect(decision.selected).toHaveLength(1);
  });

  it("4+ weeks elapsed since the last change → selected regardless of margin", () => {
    const challenger = intent({
      intentId: "training:set_intensity:intensive",
      domain: "training",
      actionKind: "set_intensity",
      utility: 41,
      urgency: 100, // s = 41 — margin 1, but weekChanged 6 is 4 weeks before week 10
    });
    const decision = arbitratePortfolio(
      input({
        intents: [challenger],
        incumbentPostures: {
          [INCUMBENT_KEY]: { intentId: "training:set_intensity:balanced", weekChanged: 6, reevaluatedScore: 40 },
        },
      })
    );
    expect(decision.selected).toHaveLength(1);
  });
});

describe("portfolioArbiter — validation and threshold", () => {
  it("hard veto: recruitment intent with sanction-freeze violation is vetoed, never deferred or selected", () => {
    const illegal = intent({
      intentId: "recruitment:sign_candidate:cand-1",
      domain: "recruitment",
      actionKind: "sign_candidate",
      targetRef: "cand-1",
      utility: 100,
      urgency: 90,
      hardRequirementViolations: ["recruitment freeze active (sanctioned)"],
    });
    const decision = arbitratePortfolio(input({ intents: [illegal] }));
    expect(decision.selected).toHaveLength(0);
    expect(decision.deferred).toHaveLength(0);
    expect(decision.vetoed).toEqual([
      { intentId: "recruitment:sign_candidate:cand-1", violations: ["recruitment freeze active (sanctioned)"] },
    ]);
  });

  it("utility below 20 is never selected (deferred below_threshold)", () => {
    const noise = intent({ intentId: "media:press_release:heya", domain: "media", actionKind: "press_release", utility: 19, urgency: 100 });
    const decision = arbitratePortfolio(input({ intents: [noise] }));
    expect(decision.selected).toHaveLength(0);
    expect(decision.deferred).toEqual([{ intentId: "media:press_release:heya", reason: "below_threshold" }]);
  });

  it("utility exactly 20 IS selectable (floor is strict less-than)", () => {
    const edge = intent({ intentId: "media:press_release:heya", domain: "media", actionKind: "press_release", utility: 20, urgency: 0 });
    const decision = arbitratePortfolio(input({ intents: [edge] }));
    expect(decision.selected).toHaveLength(1);
  });
});

describe("portfolioArbiter — non-funds resources", () => {
  it("political capital debit: two favor intents at cost 30 each against 50 capital — only the first selected", () => {
    const a = intent({ intentId: "governance:use_favor:a", domain: "governance", actionKind: "use_favor", targetRef: "a", utility: 60, urgency: 50, resourceCosts: { politicalCapital: 30 } });
    const b = intent({ intentId: "governance:use_favor:b", domain: "governance", actionKind: "use_favor", targetRef: "b", utility: 50, urgency: 50, resourceCosts: { politicalCapital: 30 } });
    const decision = arbitratePortfolio(input({ intents: [a, b], attentionBudget: 2 }));
    expect(decision.selected.map((s) => s.intent.intentId)).toEqual(["governance:use_favor:a"]);
    expect(decision.deferred).toEqual([{ intentId: "governance:use_favor:b", reason: "insufficient_resource" }]);
  });

  it("foreign slot: occupied slot blocks a foreign-signing resource consumer", () => {
    const foreign = intent({
      intentId: "recruitment:sign_candidate:cand-f",
      domain: "recruitment",
      actionKind: "sign_candidate",
      targetRef: "cand-f",
      utility: 70,
      urgency: 50,
      resourceCosts: { foreignSlot: 1 },
    });
    const decision = arbitratePortfolio(input({ intents: [foreign], foreignSlotOccupied: true }));
    expect(decision.selected).toHaveLength(0);
    expect(decision.deferred).toEqual([{ intentId: "recruitment:sign_candidate:cand-f", reason: "insufficient_resource" }]);
  });
});

describe("portfolioArbiter — decision record shape", () => {
  it("emits correlationId, executionOrder, and echoes context", () => {
    const a = intent({ intentId: "finance:buy_myoseki:heya", utility: 60, urgency: 50 });
    const b = intent({ intentId: "culture:hold_ceremony:heya", domain: "culture", actionKind: "hold_ceremony", utility: 50, urgency: 50 });
    const decision = arbitratePortfolio(input({ intents: [a, b] }));
    expect(decision.correlationId).toBe("heya-1:2000:10");
    expect(decision.week).toBe(10);
    expect(decision.year).toBe(2000);
    expect(decision.heyaId).toBe("heya-1");
    expect(decision.oyakataId).toBe("oya-1");
    // executionOrder follows the sorted selection order (higher score first).
    expect(decision.selected[0].intent.intentId).toBe("finance:buy_myoseki:heya");
    expect(decision.selected[0].executionOrder).toBe(0);
    expect(decision.selected[1].executionOrder).toBe(1);
  });
});
