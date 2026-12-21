import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";
import type { EngineCommand, WorkerEvent } from "@/engine/worker/types";
import type { WorldState } from "@/engine/types/world";
import { createDefaultTutorialState } from "@/engine/types/tutorial";
import { mockWorkerGlobal } from "@tests/helpers/utils/mockWorker";
import { assertDefined } from "@tests/helpers/assertions";

const originalSelf = globalThis.self;
const originalPostMessage = globalThis.postMessage;
const originalOnmessage = globalThis.onmessage;

const mockPostMessage = vi.fn();


const mockGlobal = mockWorkerGlobal();
mockGlobal.postMessage = mockPostMessage;
mockGlobal.onmessage = null;
if (!mockGlobal.self) {
  mockGlobal.self = globalThis;
}

afterAll(() => {
  if (originalPostMessage === undefined) {
    delete (globalThis as { postMessage?: unknown }).postMessage;
  } else {
    mockGlobal.postMessage = originalPostMessage;
  }
  if (originalOnmessage === undefined) {
    delete (globalThis as { onmessage?: unknown }).onmessage;
  } else {
    mockGlobal.onmessage = originalOnmessage;
  }
  if (originalSelf === undefined) {
    delete (globalThis as { self?: unknown }).self;
  } else {
    mockGlobal.self = originalSelf;
  }
});

vi.mock("@/engine/worker/digestProjections", () => ({
  buildWeeklyDigest: vi.fn((world) => ({
    mockDigest: true,
    worldSeed: world?.seed,
  })),
}));

vi.mock("@/engine/generation/WorldFactory", () => ({
  generateInitialWorld: vi.fn((seed) => makeMockWorld({ seed })),
}));

vi.mock("@/engine/tick/tickOrchestrator", () => ({
  tickOrchestrator: vi.fn((world) => ({ ...world, ticked: true })),
  advanceDaysFastOrchestrator: vi.fn((world, days) => ({
    ...world,
    ticked: true,
    daysAdvanced: days,
  })),
}));

await import("@/engine/worker/engine.worker");

function makeWorldWithTutorial(tutorialState = createDefaultTutorialState()): WorldState {
  return makeMockWorld({ tutorialState });
}

describe("engine.worker — FINISH_EXHIBITION", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const triggerMessage = async (data: EngineCommand) => {
    if (mockGlobal.onmessage) {
      await mockGlobal.onmessage({ data } as MessageEvent<EngineCommand>);
    }
  };

  function getWorldUpdated(): WorldState | undefined {
    const call = mockPostMessage.mock.calls.find(
      (c) => (c[0] as { type?: string })?.type === "WORLD_UPDATED"
    );
    return call ? ((call[0] as { world: WorldState }).world as WorldState) : undefined;
  }

  it("FINISH_EXHIBITION sets flag, completed=true, and currentStep=DONE in one WORLD_UPDATED", async () => {
    const world = makeWorldWithTutorial();
    await triggerMessage({ type: "LOAD_WORLD", clientRevision: 0, world });
    vi.clearAllMocks();

    await triggerMessage({
      type: "FINISH_EXHIBITION",
      flag: "finishedExhibition",
      step: "FIRST_BASHO_STARTED",
    });

    const updated = getWorldUpdated();
    const ts = assertDefined(updated).tutorialState;
    expect(assertDefined(ts).completed).toBe(true);
    expect(assertDefined(ts).currentStep).toBe("DONE");
    expect(assertDefined(ts).flags.finishedExhibition).toBe(true);
  });

  it("FINISH_EXHIBITION emits exactly one WORLD_UPDATED (batched, not three)", async () => {
    const world = makeWorldWithTutorial();
    await triggerMessage({ type: "LOAD_WORLD", clientRevision: 0, world });
    vi.clearAllMocks();

    await triggerMessage({
      type: "FINISH_EXHIBITION",
      flag: "finishedExhibition",
      step: "FIRST_BASHO_STARTED",
    });

    const worldUpdatedCalls = mockPostMessage.mock.calls.filter(
      (c) => (c[0] as { type?: string })?.type === "WORLD_UPDATED"
    );
    expect(worldUpdatedCalls).toHaveLength(1);
  });

  it("FINISH_EXHIBITION creates default tutorialState if missing", async () => {
    const world = makeMockWorld({});
    await triggerMessage({ type: "LOAD_WORLD", clientRevision: 0, world });
    vi.clearAllMocks();

    await triggerMessage({
      type: "FINISH_EXHIBITION",
      flag: "finishedExhibition",
      step: "FIRST_BASHO_STARTED",
    });

    const updated = getWorldUpdated();
    expect(assertDefined(updated).tutorialState?.completed).toBe(true);
    expect(assertDefined(updated).tutorialState?.currentStep).toBe("DONE");
    expect(assertDefined(updated).tutorialState?.flags.finishedExhibition).toBe(true);
  });

  it("FINISH_EXHIBITION preserves existing flags", async () => {
    const world = makeWorldWithTutorial({
      ...createDefaultTutorialState(),
      flags: {
        ...createDefaultTutorialState().flags,
        seenStaminaTooltip: true,
        seenGripTooltip: true,
      },
    });
    await triggerMessage({ type: "LOAD_WORLD", clientRevision: 0, world });
    vi.clearAllMocks();

    await triggerMessage({
      type: "FINISH_EXHIBITION",
      flag: "finishedExhibition",
      step: "FIRST_BASHO_STARTED",
    });

    const updated = getWorldUpdated();
    expect(assertDefined(updated).tutorialState?.flags.seenStaminaTooltip).toBe(true);
    expect(assertDefined(updated).tutorialState?.flags.seenGripTooltip).toBe(true);
    expect(assertDefined(updated).tutorialState?.flags.finishedExhibition).toBe(true);
  });

  it("tour-race regression: checkTourTrigger does not see FIRST_BASHO_STARTED after FINISH_EXHIBITION", async () => {
    // Simulate what gameStore.checkTourTrigger does:
    // It reads world.tutorialState.currentStep from the WORLD_UPDATED payload.
    // After FINISH_EXHIBITION, currentStep is "DONE", not "FIRST_BASHO_STARTED",
    // so the tour trigger condition (step === "FIRST_BASHO_STARTED" && isInterim)
    // is never satisfied.
    const world = makeWorldWithTutorial();
    await triggerMessage({ type: "LOAD_WORLD", clientRevision: 0, world });
    vi.clearAllMocks();

    await triggerMessage({
      type: "FINISH_EXHIBITION",
      flag: "finishedExhibition",
      step: "FIRST_BASHO_STARTED",
    });

    const updated = getWorldUpdated();
    const step = assertDefined(updated).tutorialState?.currentStep;
    // checkTourTrigger only triggers when step === "FIRST_BASHO_STARTED"
    expect(step).not.toBe("FIRST_BASHO_STARTED");
    expect(step).toBe("DONE");
  });
});
