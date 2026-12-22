import { describe, it, expect } from "vitest";
import { consolidateOyakataMemoryPure } from "@/engine/tick/phases/npc_ai/memory";
import { mockPerceptionSnapshot, mockEngineEvent } from "@tests/unit/engine/utils";
import { createWorldFixture as makeMockWorld, createOyakataFixture as mockOyakata } from "@tests/helpers/utils/factoryCore";
import type { Oyakata } from "@/engine/types/oyakata";
import type { PerceptionSnapshot } from "@/engine/npc/perception";
import { assertDefined } from "@tests/helpers/assertions";

function makeOyakata(): Oyakata {
  // "nurturer" carries the mentoring semantics the invented "mentor"
  // archetype intended — the double assertion hid the lie.
  return mockOyakata("o1", {
    heyaId: "h1",
    archetype: "nurturer",
    traits: { ambition: 50, patience: 50, risk: 50, tradition: 50, compassion: 50 },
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
    const world = makeMockWorld({ week: 5 });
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
    const world = makeMockWorld({ week: 5 });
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
    const world = makeMockWorld({ week: 5 });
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

  it("records heya-scoped incidents once per unique summary", () => {
    const world = makeMockWorld({ week: 5 });
    const oyakata = makeOyakata();
    const mkEvent = (summary: string) =>
      mockEngineEvent({
        id: `e-${summary}`,
        heyaId: "h1",
        week: 5,
        year: world.year,
        category: "discipline",
        type: "GOVERNANCE_RULING",
        importance: "major",
        summary,
      });
    world.narrative.events = {
      version: "1.0.0",
      dedupe: {},
      log: [mkEvent("Scandal ruling"), mkEvent("Scandal ruling"), mkEvent("Warning issued")],
    };

    const result = consolidateOyakataMemoryPure(world, oyakata, makePerception());
    const incidents = result.observations.filter((o) => o.type === "incident");
    expect(incidents.map((o) => o.summary)).toEqual(["Scandal ruling", "Warning issued"]);
  });
});
