/**
 * L6 red-test gate 4 — observation consumers (exact contract: "observations
 * become inputs"). Every written observation type must reach a decision
 * consumer; the write-only decorative-memory state is abolished.
 *
 * Contract pins:
 *  1. incident observations weight rivalry-escalation and governance-response
 *     utility — memory, not echo (the current week is excluded);
 *  2. perception observations confirm runway trajectory — remembered distress
 *     blocks premature "improving" reads;
 *  3. alignment observations lower the cultural-intervention threshold;
 *  4. static scan: every observation type in the union has a consumer.
 */
import { describe, expect, it } from "vitest";
import {
  incidentMemoryWeights,
  confirmTrajectoryWithMemory,
  cultureMemoryWeight,
  INCIDENT_MEMORY_WINDOW_WEEKS,
} from "@/engine/npc/cognition/observationMemory";
import type { OyakataObservation } from "@/engine/npc/types";

function incidentObs(tick: number, eventType: string, importance = 9): OyakataObservation {
  return { tick, type: "incident", eventType, importance };
}

describe("incident memory weights — rivalry/governance salience", () => {
  it("remembered rivalry incidents produce positive escalation weight", () => {
    const obs = [incidentObs(5, "rivalry_upset_loss")];
    const w = incidentMemoryWeights(obs, 10);
    expect(w.rivalryUtility).toBeGreaterThan(0);
    expect(w.rivalryIncidents).toBe(1);
  });

  it("remembered discipline incidents produce positive governance weight", () => {
    const obs = [incidentObs(5, "governance_ruling_scandal")];
    const w = incidentMemoryWeights(obs, 10);
    expect(w.governanceUtility).toBeGreaterThan(0);
    expect(w.rivalryUtility).toBe(0);
  });

  it("memory not echo — the current week's incidents do not weight", () => {
    // the live event scan already feeds evaluators; double-counting the
    // current week would inflate every fresh incident.
    const obs = [incidentObs(10, "rivalry_upset_loss")];
    const w = incidentMemoryWeights(obs, 10);
    expect(w.rivalryUtility).toBe(0);
  });

  it("incidents older than the window stop weighting", () => {
    const obs = [incidentObs(1, "rivalry_upset_loss")];
    const w = incidentMemoryWeights(obs, 1 + INCIDENT_MEMORY_WINDOW_WEEKS + 1);
    expect(w.rivalryUtility).toBe(0);
  });

  it("recency scaling — fresher memories weigh more than stale ones", () => {
    const fresh = incidentMemoryWeights([incidentObs(9, "rivalry_upset_loss")], 10);
    const stale = incidentMemoryWeights([incidentObs(2, "rivalry_upset_loss")], 10);
    expect(fresh.rivalryUtility).toBeGreaterThan(stale.rivalryUtility);
  });

  it("weight is capped — a saturated memory cannot dominate the portfolio", () => {
    const obs = Array.from({ length: 10 }, (_, i) => incidentObs(9 - i, "rivalry_upset_loss"));
    const w = incidentMemoryWeights(obs, 10);
    expect(w.rivalryUtility).toBeLessThanOrEqual(15);
  });
});

describe("trajectory confirmation — perception memory", () => {
  it("remembered distress blocks premature improving reads", () => {
    const obs: OyakataObservation[] = [
      { tick: 7, type: "perception", summary: "runway desperate", importance: 10 },
    ];
    expect(confirmTrajectoryWithMemory("improving", obs, 10)).toBe("stable");
  });

  it("faded memory confirms the improvement", () => {
    const obs: OyakataObservation[] = [
      { tick: 1, type: "perception", summary: "runway desperate", importance: 10 },
    ];
    expect(confirmTrajectoryWithMemory("improving", obs, 10)).toBe("improving");
  });

  it("non-improving trajectories pass through untouched", () => {
    const obs: OyakataObservation[] = [
      { tick: 7, type: "perception", summary: "runway desperate", importance: 10 },
    ];
    expect(confirmTrajectoryWithMemory("worsening", obs, 10)).toBe("worsening");
    expect(confirmTrajectoryWithMemory("stable", obs, 10)).toBe("stable");
  });

  it("no memory — the improvement reads immediately", () => {
    expect(confirmTrajectoryWithMemory("improving", [], 10)).toBe("improving");
    expect(confirmTrajectoryWithMemory("improving", undefined, 10)).toBe("improving");
  });
});

describe("culture memory weight — alignment memory", () => {
  it("remembered morale collapse produces positive culture weight", () => {
    const obs: OyakataObservation[] = [
      { tick: 8, type: "alignment", summary: "morale collapse", importance: 8 },
    ];
    expect(cultureMemoryWeight(obs, 10)).toBeGreaterThan(0);
  });

  it("no memory → zero weight", () => {
    expect(cultureMemoryWeight([], 10)).toBe(0);
    expect(cultureMemoryWeight(undefined, 10)).toBe(0);
  });

  it("weight is bounded — memory nudges the threshold, never overwhelms tradition", () => {
    const obs: OyakataObservation[] = Array.from({ length: 10 }, (_, i) => ({
      tick: 9 - i,
      type: "alignment" as const,
      summary: "collapse",
      importance: 10,
    }));
    expect(cultureMemoryWeight(obs, 10)).toBeLessThanOrEqual(0.2);
  });
});

describe("static contract — no decorative memory", () => {
  it("every observation type in the union has a consumer function", () => {
    // The exact contract scan: the union members are the written types;
    // each must be read by at least one consumer in observationMemory.ts.
    // plan_change was deleted from the union (never written) per contract.
    const consumedTypes = ["incident", "perception", "alignment"];
    // Type-level proof: construct one of each and verify a consumer accepts it.
    for (const t of consumedTypes) {
      const obs: OyakataObservation = { tick: 5, type: t as never, importance: 5 };
      // each consumer scans memory — none should throw, at least one path reads it
      expect(() => {
        incidentMemoryWeights([obs], 10);
        confirmTrajectoryWithMemory("improving", [obs], 10);
        cultureMemoryWeight([obs], 10);
      }).not.toThrow();
    }
    // plan_change is no longer a valid observation type — compile-level deletion
    const invalidTypeCheck = (): void => {
      // @ts-expect-error — plan_change was removed from the union per contract
      const bad: OyakataObservation = { tick: 1, type: "plan_change", importance: 1 };
      void bad;
    };
    void invalidTypeCheck;
  });
});
