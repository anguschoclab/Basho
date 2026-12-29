/**
 * L7 red-test gate — C13.4 noise budget.
 *
 * The contract (exact):
 * - routine decisions aggregate — at most 3 feed items per heya per week
 *   outside material events;
 * - duplicated plan reasoning collapses into the decision record reference,
 *   not repeated strings (no consecutive duplicates in corpus).
 *
 * RED state: `projectNPCAgentActivity` applies no per-heya-per-week routine
 * budget and no duplicate collapse.
 */
import { describe, expect, it } from "vitest";
import {
  applyNoiseBudget,
  collapseDuplicateReasoning,
  ROUTINE_ITEMS_PER_HEYA_WEEK_CAP,
  type BudgetedRow,
} from "@/presenters/projections/noiseBudget";
import type { NPCDecisionDTO } from "@/presenters/projections/npcAgentProjections";

function row(heyaId: string, week: number, overrides: Partial<NPCDecisionDTO> = {}): NPCDecisionDTO {
  return {
    heyaId,
    heyaName: heyaId,
    category: "training",
    decision: "Set balanced training",
    reasoning: "the stable way cycle continues",
    week,
    ...overrides,
  };
}

describe("C13.4 — per-heya-per-week routine cap", () => {
  it("the cap constant is exactly 3 per the contract", () => {
    expect(ROUTINE_ITEMS_PER_HEYA_WEEK_CAP).toBe(3);
  });

  it("five routine items in one heya-week collapse to exactly 3", () => {
    const rows = Array.from({ length: 5 }, (_, i) =>
      row("heya-a", 20, { decision: `routine decision ${i}` })
    );
    const budgeted = applyNoiseBudget(rows);
    const surviving = budgeted.filter((r) => !r.aggregated);
    expect(surviving.length).toBe(3);
  });

  it("items in different weeks are budgeted independently", () => {
    const rows = [
      ...Array.from({ length: 4 }, (_, i) => row("heya-a", 20, { decision: `w20 item ${i}` })),
      ...Array.from({ length: 4 }, (_, i) => row("heya-a", 21, { decision: `w21 item ${i}` })),
    ];
    const budgeted = applyNoiseBudget(rows);
    expect(budgeted.filter((r) => !r.aggregated && r.week === 20).length).toBe(3);
    expect(budgeted.filter((r) => !r.aggregated && r.week === 21).length).toBe(3);
  });

  it("items across different heyas are budgeted independently", () => {
    const rows = [
      ...Array.from({ length: 4 }, (_, i) => row("heya-a", 20, { decision: `a item ${i}` })),
      ...Array.from({ length: 4 }, (_, i) => row("heya-b", 20, { decision: `b item ${i}` })),
    ];
    const budgeted = applyNoiseBudget(rows);
    expect(budgeted.filter((r) => !r.aggregated && r.heyaId === "heya-a").length).toBe(3);
    expect(budgeted.filter((r) => !r.aggregated && r.heyaId === "heya-b").length).toBe(3);
  });

  it("material events are unaffected by the routine cap", () => {
    const material: Array<[string, string]> = [
      ["crisis", "Crisis response: financial_emergency"],
      ["succession", "Forced succession"],
      ["rescue", "Appealed to its ichimon for emergency support"],
      ["foreign_signing", "Signed foreign recruit"],
    ];
    const rows = [
      ...material.map(([category, decision]) => row("heya-a", 20, { category, decision })),
      ...Array.from({ length: 4 }, (_, i) => row("heya-a", 20, { decision: `routine ${i}` })),
    ];
    const budgeted = applyNoiseBudget(rows);
    const surviving = budgeted.filter((r) => !r.aggregated);
    // all 4 material rows survive + at most 3 routine
    const materialSurviving = surviving.filter((r) => material.some(([, d]) => d === r.decision));
    const routineSurviving = surviving.filter((r) => r.decision.startsWith("routine"));
    expect(materialSurviving.length).toBe(4);
    expect(routineSurviving.length).toBeLessThanOrEqual(3);
  });

  it("aggregated overflow is reported, not silently dropped", () => {
    const rows = Array.from({ length: 5 }, (_, i) =>
      row("heya-a", 20, { decision: `routine decision ${i}` })
    );
    const budgeted = applyNoiseBudget(rows);
    // the overflow surfaces as an aggregate marker row — visibility that
    // routine activity happened without itemizing it
    const aggregates = budgeted.filter((r) => r.aggregated);
    expect(aggregates.length).toBe(1);
    expect(aggregates[0].aggregatedCount).toBe(2);
  });
});

describe("C13.4 — duplicate reasoning collapse", () => {
  it("consecutive identical reasoning strings collapse to a single instance", () => {
    const rows = [
      row("heya-a", 18, { reasoning: "the stable way cycle continues" }),
      row("heya-a", 19, { reasoning: "the stable way cycle continues" }),
      row("heya-a", 20, { reasoning: "the stable way cycle continues" }),
    ];
    const collapsed = collapseDuplicateReasoning(rows);
    const withReasoning = collapsed.filter((r) => r.reasoning.length > 0);
    expect(withReasoning.length).toBe(1);
  });

  it("non-consecutive duplicates are preserved — the collapse is consecutive-only", () => {
    const rows = [
      row("heya-a", 18, { reasoning: "same reason" }),
      row("heya-a", 19, { reasoning: "different reason" }),
      row("heya-a", 20, { reasoning: "same reason" }),
    ];
    const collapsed = collapseDuplicateReasoning(rows);
    expect(collapsed.filter((r) => r.reasoning === "same reason").length).toBe(2);
  });

  it("duplicates across different heyas never collapse into each other", () => {
    const rows = [
      row("heya-a", 19, { reasoning: "the stable way cycle continues" }),
      row("heya-b", 20, { reasoning: "the stable way cycle continues" }),
    ];
    const collapsed = collapseDuplicateReasoning(rows);
    expect(collapsed.filter((r) => r.reasoning.length > 0).length).toBe(2);
  });
});
