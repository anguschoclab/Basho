import { describe, it, expect } from "vitest";
import { consolidateOyakataMemoryPure } from "@/engine/tick/phases/npc_ai/memory";
import { createWorldFixture, createOyakataFixture, mockEngineEvent, mockPerceptionSnapshot } from "@tests/helpers/utils/factoryCore";
import type { Oyakata } from "@/engine/types/oyakata";
import type { PerceptionSnapshot } from "@/engine/npc/perception";
import { assertDefined } from "@tests/helpers/assertions";

function makeOyakata(): Oyakata {
  // "nurturer" carries the mentoring semantics the invented "mentor"
  // archetype intended — the double assertion hid the lie.
  return createOyakataFixture("o1", {
    heyaId: "h1",
    archetype: "nurturer",
    traits: { starBias: 0.5, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
    mood: "content",
  });
}

function makePerception(overrides: Partial<PerceptionSnapshot> = {}): PerceptionSnapshot {
  return mockPerceptionSnapshot({
    moraleBand: "content",
    runwayBand: "comfortable",
    ...overrides,
  });
}

describe("Bug K: consolidateOyakataMemoryPure does not mutate input oyakata", () => {
  it("returns memory object without mutating the original oyakata", () => {
    const world = createWorldFixture({ week: 5 });
    const oyakata = makeOyakata();
    const originalMemory = oyakata.memory;

    const result = consolidateOyakataMemoryPure(world, oyakata, makePerception());

    // Original oyakata should NOT be mutated
    expect(oyakata.memory).toBe(originalMemory);
    // Result should be a new memory object
    expect(typeof result).toBe("object");
    expect(result).not.toBe(originalMemory);
    expect(Array.isArray(result.observations)).toBe(true);
  });

  it("adds observation for mutinous morale", () => {
    const world = createWorldFixture({ week: 5 });
    const oyakata = makeOyakata();

    const result = consolidateOyakataMemoryPure(
      world,
      oyakata,
      makePerception({ moraleBand: "mutinous" })
    );

    const alignmentObs = result.observations.find((o) => o.type === "alignment");
    expect(assertDefined(alignmentObs).summary).toContain("morale collapse");
  });

  it("caps observations at 10", () => {
    const world = createWorldFixture({ week: 5 });
    const oyakata = makeOyakata();
    // Pre-fill with 12 observations
    const existingObs = Array.from({ length: 12 }, (_, i) => ({
      tick: i,
      type: "perception" as const,
      summary: `obs-${i}`,
      importance: 5,
    }));
    oyakata.memory = {
      observations: existingObs,
      coreDirectives: [],
      lastConsolidationTick: 0,
      planHistory: [],
      decisionHistory: [],
      opponentModels: {},
    };

    const result = consolidateOyakataMemoryPure(
      world,
      oyakata,
      makePerception({ moraleBand: "mutinous" })
    );

    expect(result.observations.length).toBeLessThanOrEqual(10);
  });

  it("records heya-scoped incidents once per unique structured content (D4 phase 1)", () => {
    // Post-relocation contract: incident observations carry the structured
    // event reference (eventType + eventData), not resolved text — the NPC
    // memory layer is engine-internal and text resolution cannot run
    // worker-side. Dedupe keys on structured content: two events of the same
    // type with identical data payloads are the same memory; distinct data
    // payloads are distinct memories.
    const world = createWorldFixture({ week: 5 });
    const oyakata = makeOyakata();
    const mkEvent = (id: string, data: NonNullable<import("@/engine/types/events").EngineEvent["data"]>) =>
      mockEngineEvent({
        id,
        heyaId: "h1",
        week: 5,
        year: world.year,
        category: "discipline",
        type: "GOVERNANCE_RULING",
        importance: "major",
        data,
      });
    world.narrative.events = {
      version: "1.0.0",
      dedupe: {},
      log: [
        mkEvent("e-scandal-1", { incident: "scandal", reason: "violence" }),
        mkEvent("e-scandal-2", { incident: "scandal", reason: "violence" }),
        mkEvent("e-warning-1", { incident: "warning", reason: "late_paperwork" }),
      ],
    };

    const result = consolidateOyakataMemoryPure(world, oyakata, makePerception());
    const incidents = result.observations.filter((o) => o.type === "incident");
    expect(incidents).toHaveLength(2);
    for (const obs of incidents) {
      expect(obs.eventType).toBe("GOVERNANCE_RULING");
      expect(obs.eventData).toBeDefined();
    }
    const payloads = incidents.map((o) => JSON.stringify(o.eventData)).sort();
    expect(payloads).toEqual([
      JSON.stringify({ incident: "scandal", reason: "violence" }),
      JSON.stringify({ incident: "warning", reason: "late_paperwork" }),
    ]);
  });
});
