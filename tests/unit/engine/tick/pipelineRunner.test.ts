import { describe, it, expect, vi } from "vitest";
import {
  runPipeline,
  emptyDeltas,
  defaultActiveModifiers,
  type PipelinePhase,
} from "@/engine/tick/pipelineRunner";
import { createEmptyImpact } from "@/engine/core/StateImpact";
import type { StateImpact } from "@/engine/core/StateImpact";
import type { WorldState } from "@/engine/types/world";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import { assertDefined } from "@tests/helpers/assertions";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

function makePipelineWorld(dayIndexGlobal = 0): WorldState {
  return MockFactory.createWorld({ dayIndexGlobal });
}

describe("emptyDeltas", () => {
  it("returns an empty mutation ledger", () => {
    expect(emptyDeltas()).toEqual({
      revenue: 0,
      expenses: 0,
      statChanges: {},
      injuriesSustained: [],
    });
  });
});

describe("defaultActiveModifiers", () => {
  it("returns neutral raw component structure", () => {
    const am = defaultActiveModifiers();
    expect(am.facilityGrowthMult).toBe(1.0);
    expect(am.nutritionMult).toBe(1.0);
    expect(am.degeikoMult).toBe(1.0);
    expect(am.recoveryMultiplier).toBe(1.0);
    expect(am.financialPenalty).toBe(false);
    expect(am.moraleBoost).toBe(false);
    expect(am.styleDriftMults).toEqual({
      power: 1.0,
      speed: 1.0,
      technique: 1.0,
      balance: 1.0,
      stamina: 1.0,
      mental: 1.0,
    });
  });

  it("does not have trainingMultiplier field", () => {
    const am = defaultActiveModifiers();
    expect(Object.hasOwn(am, "trainingMultiplier")).toBe(false);
  });
});

describe("pipelineRunner - PERF flag", () => {
  it("tracks performance and posts message when __PERF__ is true", () => {
    const world = makePipelineWorld(1);
    const postMessageMock = vi.fn<(message: unknown) => void>();

    vi.stubGlobal("__PERF__", true);
    vi.stubGlobal("postMessage", postMessageMock);

    try {
      // Test with StateImpact
      function mockPhase1(): StateImpact {
        return {
          ...createEmptyImpact({ source: "pipelineRunner.test", timestamp: 1 }),
          entities: {
            heyaUpdates: new Map([["h1", { prestige: 60 }]]),
          },
        };
      }

      function mockPhase2(w: WorldState): WorldState {
        return { ...w, dayIndexGlobal: w.dayIndexGlobal * 2 };
      }

      runPipeline(world, [mockPhase1, mockPhase2]);

      expect(postMessageMock).toHaveBeenCalledWith({
        type: "PERF_TRACE",
        trace: [
          expect.objectContaining({
            phaseName: "mockPhase1",
            impactSize: 1,
          }),
          expect.objectContaining({
            phaseName: "mockPhase2",
            impactSize: undefined,
          }),
        ],
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("pipelineRunner", () => {
  it("runs phases in sequence", () => {
    const world = makePipelineWorld();
    const invocationOrder: string[] = [];
    let phase1Input: WorldState | undefined;
    let phase2Input: WorldState | undefined;

    const phase1: PipelinePhase = (w) => {
      invocationOrder.push("phase1");
      phase1Input = w;
      return { ...w, dayIndexGlobal: w.dayIndexGlobal + 1 };
    };
    const phase2: PipelinePhase = (w) => {
      invocationOrder.push("phase2");
      phase2Input = w;
      return { ...w, dayIndexGlobal: w.dayIndexGlobal * 2 };
    };

    const result = runPipeline(world, [phase1, phase2]);

    expect(invocationOrder).toEqual(["phase1", "phase2"]);
    expect(phase1Input).toBe(world);
    expect(phase2Input).not.toBe(world);
    expect(phase2Input?.dayIndexGlobal).toBe(1);
    expect(result.dayIndexGlobal).toBe(2);
  });

  it("rolls back to snapshot on phase error", () => {
    const world = makePipelineWorld();
    const invocationOrder: string[] = [];

    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const phase1: PipelinePhase = (w) => {
      invocationOrder.push("phase1");
      return { ...w, dayIndexGlobal: 10 };
    };
    function badPhase(): never {
      invocationOrder.push("badPhase");
      throw new Error("Boom");
    }
    const phase3: PipelinePhase = (w) => {
      invocationOrder.push("phase3");
      return { ...w, dayIndexGlobal: w.dayIndexGlobal + 5 };
    };

    const result = runPipeline(world, [phase1, badPhase, phase3]);

    expect(invocationOrder).toEqual(["phase1", "badPhase", "phase3"]);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[Pipeline] FATAL ERROR in phase: "badPhase"',
      expect.objectContaining({ message: "Boom" })
    );

    // badPhase throws, rolling back to phase1's result (10), then phase3 adds 5
    expect(result.dayIndexGlobal).toBe(15);

    consoleErrorSpy.mockRestore();
  });

  it("rolls back to snapshot if phase wipes core entity maps", () => {
    const world = makePipelineWorld();
    const invocationOrder: string[] = [];

    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const phase1: PipelinePhase = (w) => {
      invocationOrder.push("phase1");
      return { ...w, dayIndexGlobal: 10 };
    };
    function badPhase(w: WorldState): WorldState {
      invocationOrder.push("badPhase");
      // Wipes heyas
      return malformedInput<WorldState>(
        { ...w, heyas: undefined },
        "pipeline rollback must reject structurally invalid phase output"
      );
    }
    const phase3: PipelinePhase = (w) => {
      invocationOrder.push("phase3");
      return { ...w, dayIndexGlobal: w.dayIndexGlobal + 5 };
    };

    const result = runPipeline(world, [phase1, badPhase, phase3]);

    expect(invocationOrder).toEqual(["phase1", "badPhase", "phase3"]);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[Pipeline] FATAL ERROR in phase: "badPhase"',
      expect.objectContaining({
        message:
          '[pipelineRunner] Phase "badPhase" returned invalid WorldState (heyas or rikishi map missing).',
      })
    );

    // badPhase throws validation error, rolling back to phase1's result (10)
    expect(result.dayIndexGlobal).toBe(15);

    consoleErrorSpy.mockRestore();
  });

  it("does not snapshot state for pure phases, allowing in-place mutations to persist on error", () => {
    const heya = mockHeya("h1", { prestige: 10 });
    const world = MockFactory.createWorld({ heyas: new Map([["h1", heya]]) });

    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const purePhase: PipelinePhase = (w) => {
      // Illegal in-place mutation
      assertDefined(w.heyas.get("h1"), "heya h1").prestige = 99;
      throw new Error("Boom");
    };
    purePhase.pure = true;

    runPipeline(world, [purePhase]);

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[Pipeline] FATAL ERROR in phase: "purePhase"',
      expect.objectContaining({ message: "Boom" })
    );

    // Mutation persists because pure phases don't snapshot
    expect(assertDefined(world.heyas.get("h1"), "heya h1").prestige).toBe(99);

    consoleErrorSpy.mockRestore();
  });
});
