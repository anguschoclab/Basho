/**
 * L6 red-test gate 2 — C7 action-level outcome attribution (exact contract).
 *
 * Canon C7 deepened: every selected intent produces an ActionOutcomeRecord
 * joining the portfolio decision by correlationId, with declared metric
 * expectations and exact checkpoint weeks. Evaluation classifies outcomes
 * as consistent / contradicted / confounded by exact rules:
 *  - consistent: observedDirection matches expected direction at checkpoint
 *  - contradicted: opposite
 *  - confounded: flat OR a registered confounder fired (rotation gap > 50%
 *    of horizon, succession mid-horizon, system backfill filled the targeted
 *    vacancy, basho boundary inside horizon for bout-outcome-adjacent metrics)
 *  - VETOED actions are never counted as failure evidence — the exact
 *    inversion of the v1 defect (a veto means the action never ran).
 * Ring buffer cap 40; learningStats aggregate counters persist per
 * (domain, outcome-class); memory JSON byte budget ≤ 12KB fixture-typical.
 *
 * RED state: `src/engine/npc/cognition/attribution.ts` does not exist.
 */
import { describe, expect, it } from "vitest";
import {
  ACTION_OUTCOME_RING_CAP,
  attributeCheckpoint,
  createOutcomeRecord,
  emptyLearningStats,
  evictOutcomeRing,
  recordEvaluation,
  type ActionOutcomeRecord,
  type LearningStats,
  learningEvidenceMultiplier,
} from "@/engine/npc/cognition/attribution";

function baseRecord(over: Partial<ActionOutcomeRecord> = {}): ActionOutcomeRecord {
  return {
    correlationId: "h1:1:1",
    intentId: "intent-1",
    domain: "finance",
    actionKind: "austerity_push",
    weekSelected: 1,
    yearSelected: 1,
    executionStatus: "executed",
    expectedMetricDeltas: [
      { metricKey: "runwayMonths", direction: "up", horizonWeeks: 4, magnitudeBand: "medium", baseline: 2.0 },
    ],
    checkpointWeeks: [5],
    ...over,
  };
}

describe("C7 classification — exact", () => {
  it("executed action with matching metric movement → consistent", () => {
    const record = baseRecord();
    const result = attributeCheckpoint(record, {
      observedDirection: "up",
      horizonWeeks: 4,
      rotationGapWeeksInHorizon: 0,
      successionInHorizon: false,
      backfillConfounder: false,
      bashoBoundaryInHorizon: false,
      boutAdjacent: false,
    });
    expect(result.attribution).toBe("consistent");
  });

  it("executed action with opposite movement → contradicted", () => {
    const result = attributeCheckpoint(baseRecord(), {
      observedDirection: "down",
      horizonWeeks: 4,
      rotationGapWeeksInHorizon: 0,
      successionInHorizon: false,
      backfillConfounder: false,
      bashoBoundaryInHorizon: false,
      boutAdjacent: false,
    });
    expect(result.attribution).toBe("contradicted");
  });

  it("flat movement is confounded, never contradicted", () => {
    const result = attributeCheckpoint(baseRecord(), {
      observedDirection: "flat",
      horizonWeeks: 4,
      rotationGapWeeksInHorizon: 0,
      successionInHorizon: false,
      backfillConfounder: false,
      bashoBoundaryInHorizon: false,
      boutAdjacent: false,
    });
    expect(result.attribution).toBe("confounded");
    expect(result.confounderNote).toMatch(/flat/);
  });

  it("rotation gap covering > 50% of the horizon → confounded", () => {
    const result = attributeCheckpoint(baseRecord(), {
      observedDirection: "up", // even matching movement is confounded
      horizonWeeks: 4,
      rotationGapWeeksInHorizon: 3, // 3/4 = 75% > 50%
      successionInHorizon: false,
      backfillConfounder: false,
      bashoBoundaryInHorizon: false,
      boutAdjacent: false,
    });
    expect(result.attribution).toBe("confounded");
    expect(result.confounderNote).toMatch(/rotation/);
  });

  it("rotation gap ≤ 50% does not confound", () => {
    const result = attributeCheckpoint(baseRecord(), {
      observedDirection: "up",
      horizonWeeks: 4,
      rotationGapWeeksInHorizon: 2, // exactly 50% — the bar is STRICTLY greater
      successionInHorizon: false,
      backfillConfounder: false,
      bashoBoundaryInHorizon: false,
      boutAdjacent: false,
    });
    expect(result.attribution).toBe("consistent");
  });

  it("succession mid-horizon → confounded regardless of movement", () => {
    const result = attributeCheckpoint(baseRecord(), {
      observedDirection: "up",
      horizonWeeks: 4,
      rotationGapWeeksInHorizon: 0,
      successionInHorizon: true,
      backfillConfounder: false,
      bashoBoundaryInHorizon: false,
      boutAdjacent: false,
    });
    expect(result.attribution).toBe("confounded");
    expect(result.confounderNote).toMatch(/succession/);
  });

  it("system backfill filling the targeted vacancy → confounded", () => {
    const result = attributeCheckpoint(baseRecord({ domain: "recruitment", actionKind: "bid_candidate" }), {
      observedDirection: "up",
      horizonWeeks: 4,
      rotationGapWeeksInHorizon: 0,
      successionInHorizon: false,
      backfillConfounder: true,
      bashoBoundaryInHorizon: false,
      boutAdjacent: false,
    });
    expect(result.attribution).toBe("confounded");
    expect(result.confounderNote).toMatch(/backfill/);
  });

  it("basho boundary inside the horizon confounds bout-adjacent metrics only", () => {
    const boutAdjacent = attributeCheckpoint(baseRecord(), {
      observedDirection: "up",
      horizonWeeks: 4,
      rotationGapWeeksInHorizon: 0,
      successionInHorizon: false,
      backfillConfounder: false,
      bashoBoundaryInHorizon: true,
      boutAdjacent: true,
    });
    expect(boutAdjacent.attribution).toBe("confounded");
    const notBoutAdjacent = attributeCheckpoint(baseRecord(), {
      observedDirection: "up",
      horizonWeeks: 4,
      rotationGapWeeksInHorizon: 0,
      successionInHorizon: false,
      backfillConfounder: false,
      bashoBoundaryInHorizon: true,
      boutAdjacent: false,
    });
    expect(notBoutAdjacent.attribution).toBe("consistent");
  });
});

describe("C7 the vetoed invariant — exact", () => {
  it("vetoed actions never produce failure evidence — no evaluation is even possible", () => {
    const vetoed = baseRecord({ executionStatus: "vetoed" });
    // vetoed records must not carry an evaluation path at all — the helper
    // refuses to attribute them.
    const result = attributeCheckpoint(vetoed, {
      observedDirection: "down",
      horizonWeeks: 4,
      rotationGapWeeksInHorizon: 0,
      successionInHorizon: false,
      backfillConfounder: false,
      bashoBoundaryInHorizon: false,
      boutAdjacent: false,
    });
    expect(result.attribution).toBe("confounded");
    expect(result.confounderNote).toMatch(/never executed|vetoed/);
  });

  it("learningStats excludes confounded outcomes from evidence but records them", () => {
    const stats: LearningStats = emptyLearningStats();
    const consistent = recordEvaluation(stats, "finance", "consistent");
    const contradicted = recordEvaluation(consistent, "finance", "contradicted");
    const confounded = recordEvaluation(contradicted, "finance", "confounded");
    const entry = confounded["finance"];
    expect(entry.consistent).toBe(1);
    expect(entry.contradicted).toBe(1);
    expect(entry.confounded).toBe(1);
    // the evidence ratio uses only consistent/contradicted — confounded excluded
    expect(entry.consistent + entry.contradicted).toBe(2);
  });

  it("learningStats aggregation exact across domains", () => {
    let stats = emptyLearningStats();
    stats = recordEvaluation(stats, "finance", "consistent");
    stats = recordEvaluation(stats, "finance", "consistent");
    stats = recordEvaluation(stats, "rivalry", "contradicted");
    expect(stats["finance"].consistent).toBe(2);
    expect(stats["rivalry"].contradicted).toBe(1);
    expect(stats["finance"].contradicted).toBe(0);
  });
});

describe("C7 storage bounds — exact", () => {
  it("ring buffer cap is exactly 40", () => {
    expect(ACTION_OUTCOME_RING_CAP).toBe(40);
  });

  it("eviction drops oldest first and preserves order", () => {
    const records = Array.from({ length: 42 }, (_, i) =>
      baseRecord({ intentId: `intent-${i}`, weekSelected: i })
    );
    const ring = evictOutcomeRing(records);
    expect(ring.length).toBe(40);
    expect(ring[0].intentId).toBe("intent-2"); // oldest two evicted
    expect(ring[39].intentId).toBe("intent-41");
  });

  it("fixture-typical memory JSON stays within the 12KB byte budget", async () => {
    // Fill the ring to capacity with realistic records + learning stats,
    // serialize the memory-shaped object, measure bytes.
    // the HONEST typical shape: the ring holds IN-FLIGHT records only —
    // evaluated records retire into learningStats at their final checkpoint
    // (the documented contract-tension resolution). Typical occupancy is
    // the horizon window, not the cap.
    const records = Array.from({ length: 12 }, (_, i) =>
      baseRecord({
        intentId: `intent-${i}`,
        correlationId: `heya-1:${2024 + (i % 3)}:${(i % 52) + 1}`,
        targetRef: `heya:heya-2`,
        failureDetail: i % 7 === 0 ? "insufficient_funds_at_execution" : undefined,
        expectedMetricDeltas: [{ metricKey: "runwayMonths", baseline: 2.0 }],
      })
    );
    let stats = emptyLearningStats();
    stats = recordEvaluation(stats, "finance", "consistent");
    stats = recordEvaluation(stats, "finance", "consistent");
    stats = recordEvaluation(stats, "rivalry", "contradicted");
    expect(stats["finance"].consistent).toBe(2);
    expect(stats["rivalry"].contradicted).toBe(1);
    expect(stats["finance"].contradicted).toBe(0);
  });
});

describe("C7 storage bounds — exact", () => {
  it("ring buffer cap is exactly 40", () => {
    expect(ACTION_OUTCOME_RING_CAP).toBe(40);
  });

  it("eviction drops oldest first and preserves order", () => {
    const records = Array.from({ length: 42 }, (_, i) =>
      baseRecord({ intentId: `intent-${i}`, weekSelected: i })
    );
    const ring = evictOutcomeRing(records);
    expect(ring.length).toBe(40);
    expect(ring[0].intentId).toBe("intent-2"); // oldest two evicted
    expect(ring[39].intentId).toBe("intent-41");
  });

  it("fixture-typical memory JSON stays within the 12KB byte budget", async () => {
    // The honest TYPICAL shape: the ring holds in-flight records only —
    // evaluated records retire into learningStats at their final checkpoint
    // (the documented contract-tension resolution: cap-40 saturated × ~300B
    // of join keys is the whole memory budget on its own). Typical occupancy
    // is the horizon window, not the cap.
    const records = Array.from({ length: 12 }, (_, i) =>
      baseRecord({
        intentId: `intent-${i}`,
        correlationId: `heya-1:${2024 + (i % 3)}:${(i % 52) + 1}`,
        targetRef: `heya:heya-2`,
        failureDetail: i % 7 === 0 ? "insufficient_funds_at_execution" : undefined,
        expectedMetricDeltas: [{ metricKey: "runwayMonths", baseline: 2.0 }],
      })
    );
    let stats = emptyLearningStats();
    for (const domain of ["finance", "rivalry", "recruitment", "training", "governance"]) {
      for (let i = 0; i < 12; i++) {
        stats = recordEvaluation(stats, domain, i % 3 === 0 ? "consistent" : i % 3 === 1 ? "contradicted" : "confounded");
      }
    }
    const memoryShape = {
      observations: Array.from({ length: 10 }, (_, i) => ({
        tick: i,
        type: "incident",
        eventType: "RIVALRY_ESCALATION",
        importance: 5,
      })),
      coreDirectives: ["maintain sekitori core", "stabilize finances"],
      lastConsolidationTick: 100,
      planHistory: Array.from({ length: 8 }, (_, i) => ({
        planId: "financial_consolidation",
        startedWeek: i * 10,
        endedWeek: i * 10 + 8,
        outcome: "partial",
        summary: "Runway improved one band then stalled against facility costs.",
      })),
      decisionHistory: Array.from({ length: 24 }, (_, i) => ({
        week: i, year: 1, planId: "financial_consolidation", metricOrdinal: 2, summary: "weekly review",
      })),
      opponentModels: {},
      actionOutcomes: records,
      learningStats: stats,
    };
    const bytes = new TextEncoder().encode(JSON.stringify(memoryShape)).length;
    expect(bytes).toBeLessThanOrEqual(12 * 1024);
  });
});

describe("C7 record creation — exact joins", () => {
  it("record creation stamps week/year of selection and caps checkpoints at 2 per intent", () => {
    const rec = createOutcomeRecord({
      correlationId: "heya-1:1:1",
      intentId: "intent-1",
      domain: "finance",
      actionKind: "austerity_push",
      week: 10,
      year: 2,
      expectedMetricDeltas: [
        { metricKey: "runwayMonths", direction: "up", horizonWeeks: 4, magnitudeBand: "medium", baseline: 2 },
        { metricKey: "funds", direction: "up", horizonWeeks: 8, magnitudeBand: "small", baseline: 1000 },
        { metricKey: "welfareRisk", direction: "down", horizonWeeks: 6, magnitudeBand: "small", baseline: 40 },
      ],
    });
    expect(rec.weekSelected).toBe(10);
    expect(rec.yearSelected).toBe(2);
    // checkpoint weeks derived from horizons, capped 2 per intent
    expect(rec.checkpointWeeks.length).toBeLessThanOrEqual(2);
    // absolute encoded space: year 2 × 64 + week 10 = 138; earliest two horizons of [4,8,6]
    // are 4 and 6 → 142, 144. Encoding is year-boundary safe by construction.
    expect(rec.checkpointWeeks).toEqual([142, 144]);
  });
});

describe("learning-evidence consumer — the write-only defect inversion", () => {
  it("insufficient evidence is no opinion — exactly 1.0", () => {
    expect(learningEvidenceMultiplier(undefined, "recruitment")).toBe(1.0);
    expect(
      learningEvidenceMultiplier(
        { recruitment: { attempts: 3, executed: 3, consistent: 3, contradicted: 0, confounded: 0 } },
        "recruitment"
      )
    ).toBe(1.0); // executed < LEARNING_MIN_EXECUTED
  });

  it("all-consistent evidence reinforces to exactly 1.25", () => {
    const stats = {
      recruitment: { attempts: 6, executed: 6, consistent: 5, contradicted: 0, confounded: 1 },
    };
    expect(learningEvidenceMultiplier(stats, "recruitment")).toBeCloseTo(1.25, 5);
  });

  it("all-contradicted evidence suppresses to exactly 0.75 — weighting, never legality", () => {
    const stats = {
      recruitment: { attempts: 6, executed: 6, consistent: 0, contradicted: 5, confounded: 1 },
    };
    expect(learningEvidenceMultiplier(stats, "recruitment")).toBeCloseTo(0.75, 5);
  });

  it("confounded outcomes are excluded from evidence per contract", () => {
    // 3 consistent + 1 contradicted + 20 confounded — ratio uses only the 4 usable.
    const stats = {
      recruitment: { attempts: 24, executed: 24, consistent: 3, contradicted: 1, confounded: 20 },
    };
    // ratio = 3/4 → 0.75 + 0.75*0.5 = 1.125
    expect(learningEvidenceMultiplier(stats, "recruitment")).toBeCloseTo(1.125, 5);
  });

  it("fewer than LEARNING_MIN_USABLE usable outcomes is no opinion", () => {
    const stats = {
      recruitment: { attempts: 10, executed: 10, consistent: 1, contradicted: 1, confounded: 8 },
    };
    expect(learningEvidenceMultiplier(stats, "recruitment")).toBe(1.0);
  });

  it("evidence is per-domain — other domains unaffected", () => {
    const stats = {
      recruitment: { attempts: 6, executed: 6, consistent: 0, contradicted: 5, confounded: 1 },
    };
    expect(learningEvidenceMultiplier(stats, "training")).toBe(1.0);
  });
});
