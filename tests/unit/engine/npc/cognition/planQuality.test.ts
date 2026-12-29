/**
 * L6 red-test gate 3 — plan-quality deepening (exact contract).
 *
 * Three pins:
 *  1. Context-specific failure memory: a plan-family failure is tagged with
 *     the context it failed in; the willingness penalty applies in proportion
 *     to context overlap — a financial_consolidation failure during scandal
 *     does NOT poison post-scandal scoring identically.
 *  2. Stall semantics: never-executed plans produce no stall penalty — stall
 *     requires ≥ 1 execution. Weeks without execution are not evidence of
 *     ineffectiveness; the metric never had its causal chance.
 *  3. Anti-convergence: across 10 differently-situated seeded heyas, plan
 *     selection produces ≥ 4 distinct plan families — the league must not
 *     collapse onto one universally-argmax template.
 *
 * RED state: context tags do not exist on planHistory entries, the stall
 * computation does not know about execution, and the diversity machinery is
 * unmeasured.
 */
import { describe, expect, it } from "vitest";
import {
  computeContextualFailurePenalty,
  computeStallPenalty,
  planContextTags,
} from "@/engine/npc/planOutcomes";
import type { OyakataMemory } from "@/engine/npc/types";

function memoryWithHistory(
  history: OyakataMemory["planHistory"],
  decisionHistory: OyakataMemory["decisionHistory"] = []
): OyakataMemory {
  return {
    observations: [],
    coreDirectives: [],
    lastConsolidationTick: 0,
    planHistory: history,
    decisionHistory,
    opponentModels: {},
  } as OyakataMemory;
}

describe("context-specific failure memory — exact overlap weighting", () => {
  const failureInScandal = {
    planId: "financial_consolidation",
    startedWeek: 1,
    endedWeek: 10,
    outcome: "abandoned" as const,
    summary: "collapsed under scandal response costs",
    contextTags: ["runway:critical", "scandal"],
  };

  it("full context overlap → full penalty", () => {
    const memory = memoryWithHistory([failureInScandal]);
    const penalty = computeContextualFailurePenalty(
      "financial_consolidation",
      memory,
      ["runway:critical", "scandal"]
    );
    // one failure at full weight — the legacy flat penalty is 8 per failure
    expect(penalty).toBe(8);
  });

  it("partial overlap → proportionally reduced penalty — post-scandal is NOT identical", () => {
    const memory = memoryWithHistory([failureInScandal]);
    const during = computeContextualFailurePenalty(
      "financial_consolidation",
      memory,
      ["runway:critical", "scandal"]
    );
    const after = computeContextualFailurePenalty(
      "financial_consolidation",
      memory,
      ["runway:critical"] // scandal resolved — one of two tags shared
    );
    expect(after).toBeLessThan(during);
    expect(after).toBeGreaterThan(0); // partial similarity still informs
    expect(after).toBe(4); // exact: 8 × (1 shared / 2 tags)
  });

  it("zero overlap → no penalty at all", () => {
    const memory = memoryWithHistory([failureInScandal]);
    const penalty = computeContextualFailurePenalty(
      "financial_consolidation",
      memory,
      ["runway:secure", "expansion"] // nothing shared
    );
    expect(penalty).toBe(0);
  });

  it("legacy untagged failures count at full weight in every context", () => {
    const legacyFailure = {
      planId: "financial_consolidation",
      startedWeek: 1,
      endedWeek: 10,
      outcome: "abandoned" as const,
      summary: "legacy record without tags",
    };
    const memory = memoryWithHistory([legacyFailure]);
    const penalty = computeContextualFailurePenalty(
      "financial_consolidation",
      memory,
      ["runway:secure"]
    );
    expect(penalty).toBe(8);
  });

  it("successes and partials weight differently: partial counts at half", () => {
    const partial = { ...failureInScandal, outcome: "partial" as const };
    const memory = memoryWithHistory([partial]);
    const penalty = computeContextualFailurePenalty(
      "financial_consolidation",
      memory,
      ["runway:critical", "scandal"]
    );
    expect(penalty).toBe(4); // half weight for partial — exact rule
  });
});

describe("planContextTags — the context fingerprint", () => {
  it("produces the canonical tag vocabulary from world state", () => {
    // The tag function is the exact contract surface: tags are stable,
    // comparable strings — runway band, scandal presence, governance status.
    const tags = planContextTags({
      runwayBand: "critical",
      scandalActive: true,
      governanceStatus: "good_standing",
    });
    expect(tags).toContain("runway:critical");
    expect(tags).toContain("scandal");
    expect(tags).not.toContain("sanctioned");
  });

  it("sanctioned/probation states tag distinctly", () => {
    const tags = planContextTags({
      runwayBand: "secure",
      scandalActive: false,
      governanceStatus: "sanctioned",
    });
    expect(tags).toContain("runway:secure");
    expect(tags).toContain("sanctioned");
    expect(tags).not.toContain("scandal");
  });
});

describe("stall semantics — execution-gated", () => {
  const flatWeeks = (count: number, executedCount: number) =>
    Array.from({ length: count }, (_, i) => ({
      week: i + 1,
      year: 1,
      planId: "stable_building",
      metricOrdinal: 2, // never moves — the stall condition
      summary: "weekly review",
      executedCount,
    }));

  it("never-executed plans produce NO stall penalty even over long flat runs", () => {
    const memory = memoryWithHistory([], flatWeeks(8, 0));
    expect(computeStallPenalty("stable_building", memory)).toBe(0);
  });

  it("executed flat runs still penalize — the evidence is real", () => {
    const memory = memoryWithHistory([], flatWeeks(8, 2));
    expect(computeStallPenalty("stable_building", memory)).toBeGreaterThan(0);
  });

  it("mixed runs count only executed weeks toward the stall run", () => {
    // 3 executed flat weeks + 5 vacant weeks interleaved — below the
    // 4-executed-week evidence floor, no penalty.
    const weeks = [
      { week: 1, year: 1, planId: "stable_building", metricOrdinal: 2, summary: "x", executedCount: 0 },
      { week: 2, year: 1, planId: "stable_building", metricOrdinal: 2, summary: "x", executedCount: 1 },
      { week: 3, year: 1, planId: "stable_building", metricOrdinal: 2, summary: "x", executedCount: 0 },
      { week: 4, year: 1, planId: "stable_building", metricOrdinal: 2, summary: "x", executedCount: 1 },
      { week: 5, year: 1, planId: "stable_building", metricOrdinal: 2, summary: "x", executedCount: 0 },
      { week: 6, year: 1, planId: "stable_building", metricOrdinal: 2, summary: "x", executedCount: 1 },
    ];
    const memory = memoryWithHistory([], weeks);
    expect(computeStallPenalty("stable_building", memory)).toBe(0);
    // add one more executed flat week — 4 executed — the floor is met
    const weeks2 = [
      { week: 0, year: 1, planId: "stable_building", metricOrdinal: 2, summary: "x", executedCount: 1 },
      ...weeks,
    ];
    const memory2 = memoryWithHistory([], weeks2);
    expect(computeStallPenalty("stable_building", memory2)).toBeGreaterThan(0);
  });

  it("missing executedCount (legacy entries) treats the week as executed — conservative continuity", () => {
    const legacyWeeks = Array.from({ length: 6 }, (_, i) => ({
      week: i + 1,
      year: 1,
      planId: "stable_building",
      metricOrdinal: 2,
      summary: "weekly review",
    }));
    const memory = memoryWithHistory([], legacyWeeks as OyakataMemory["decisionHistory"]);
    expect(computeStallPenalty("stable_building", memory)).toBeGreaterThan(0);
  });
});

describe("anti-convergence — plan family diversity", () => {
  it("10 differently-situated heya fixtures produce ≥ 4 distinct argmax families", async () => {
    // Decision-layer pin through the real planning path: the template table
    // must not collapse onto one universally dominant plan. Fixtures span
    // the league's situational space — desperate finances, sanctioned
    // governance, strong rosters, rivalry pressure, foreign pipeline,
    // demographic collapse, stable contention, expansion capital, youth
    // pipeline, elder dominance. The temporal anti-convergence measurement
    // (same cohort over 2 sim-years) is carried by the L6 probe assertion —
    // this pin locks the situational precondition cheaply in unit tier.
    const { createPlan } = await import("@/engine/npc/StrategicPlanner");
    const { buildDiversePlanningFixtures } = await import("./planQualityFixtures");
    const fixtures = buildDiversePlanningFixtures();
    expect(fixtures.length).toBe(10);
    const families = new Set<string>();
    for (const fx of fixtures) {
      const plan = createPlan(fx.ctx);
      if (plan) families.add(plan.planId);
    }
    expect(families.size).toBeGreaterThanOrEqual(4);
  });
});
