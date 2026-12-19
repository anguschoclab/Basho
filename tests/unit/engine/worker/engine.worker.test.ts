import { describe, it, expect, vi, beforeEach, afterAll, type Mock } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import type { EngineCommand, WorkerEvent } from "@/engine/worker/types";
import { WORKER_PROTOCOL_VERSION } from "@/engine/worker/types";
import type { UIDigest } from "@/engine/worker/digestProjections";
import { logger } from "@/engine/utils/Logger";
import { mockWorkerGlobal } from "@tests/helpers/utils/mockWorker";

// Save original globals to restore after tests finish and avoid polluting globals
const originalSelf = globalThis.self;
const originalPostMessage = globalThis.postMessage;
const originalOnmessage = globalThis.onmessage;

const mockPostMessage = vi.fn();


// SEAM-CAST DOCUMENTED: the test harness emulates the web-worker global scope
// (postMessage/onmessage/self) inside the Node/jsdom test environment — there is
// no honest way to type globalThis as a worker global, so this single boundary
// cast is centralized here instead of scattered across every message probe.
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

// Mock other dependencies
vi.mock("@/engine/worker/digestProjections", () => ({
  buildWeeklyDigest: vi.fn((world) => ({
    mockDigest: true,
    worldSeed: world?.seed,
  })),
}));

vi.mock("@/engine/generation/WorldFactory", () => ({
  generateInitialWorld: vi.fn((seed) => MockFactory.createWorld({ seed })),
}));

vi.mock("@/engine/tick/tickOrchestrator", () => ({
  tickOrchestrator: vi.fn((world) => ({ ...world, ticked: true })),
  advanceDaysFastOrchestrator: vi.fn((world, days) => ({
    ...world,
    ticked: true,
    daysAdvanced: days,
  })),
}));

// Import the worker script which will attach to globalThis.self.onmessage
await import("@/engine/worker/engine.worker");

// READY is posted once at module import — capture before any beforeEach clear.
const bootEvents = mockPostMessage.mock.calls.map(([event]) => event);

describe("engine.worker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const triggerMessage = async (data: EngineCommand) => {
    if (mockGlobal.onmessage) {
      await mockGlobal.onmessage({ data } as MessageEvent<EngineCommand>);
    }
  };

  it("READY handshake carries the current worker protocol version", () => {
    const ready = bootEvents.find((e) => e.type === "READY");
    expect(ready).toBeDefined();
    expect(ready).toMatchObject({ protocolVersion: WORKER_PROTOCOL_VERSION });
  });

  it("should handle START_WORLD command", async () => {
    await triggerMessage({
      type: "START_WORLD",
      seed: "test-seed",
      playerHeyaId: "heya-123",
    });

    // Non-tick commands emit DIGEST_UPDATED, not TICK_COMPLETED — the latter
    // clears pendingTick/isSimulating on the main thread and is reserved for
    // real tick completions.
    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "DIGEST_UPDATED",
        digest: {
          mockDigest: true,
          worldSeed: "test-seed",
        },
      })
    );
  });

  it("should handle LOAD_WORLD command", async () => {
    const world = MockFactory.createWorld({ seed: "loaded-seed" });
    await triggerMessage({
      type: "LOAD_WORLD",
      clientRevision: 0,
      world,
    });

    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "DIGEST_UPDATED",
        digest: {
          mockDigest: true,
          worldSeed: "loaded-seed",
        },
      })
    );
  });

  it("acknowledges every revisioned LOAD_WORLD with WORLD_SYNCED", async () => {
    // Protocol v2: clientRevision is a required part of the command shape —
    // unversioned legacy loads are a compile-time impossibility, so there is
    // no runtime negative case to pin.
    const world = MockFactory.createWorld({ seed: "revisioned-load" });
    await triggerMessage({ type: "LOAD_WORLD", world, clientRevision: 7 });
    expect(mockPostMessage).toHaveBeenCalledWith({ type: "WORLD_SYNCED", clientRevision: 7 });
  });

  it("posts COMMAND_RESULT for migrated (meta-domain) commands", async () => {
    const world = MockFactory.createWorld({ seed: "result-seed" });
    await triggerMessage({ type: "LOAD_WORLD", clientRevision: 0, world });
    vi.clearAllMocks();

    await triggerMessage({ type: "BOOKMARK_ENTITY", entityType: "rikishi", entityId: "r-1" });

    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "COMMAND_RESULT",
        commandType: "BOOKMARK_ENTITY",
        status: "applied",
      })
    );
  });

  it("should handle TICK_DAY command", async () => {
    // First load a world
    const world = MockFactory.createWorld({ seed: "tick-seed" });
    await triggerMessage({
      type: "LOAD_WORLD",
      clientRevision: 0,
      world,
    });
    vi.clearAllMocks();

    await triggerMessage({
      type: "TICK_DAY",
    });

    // Since tickOrchestrator is mocked to return { ...world, ticked: true }
    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "TICK_COMPLETED",
        digest: {
          mockDigest: true,
          worldSeed: "tick-seed",
        },
      })
    );
  });

  it("should emit WORLD_UPDATED after TICK_DAY (sync world to main thread)", async () => {
    const world = MockFactory.createWorld({ seed: "tick-sync-seed" });
    await triggerMessage({
      type: "LOAD_WORLD",
      clientRevision: 0,
      world,
    });
    vi.clearAllMocks();

    await triggerMessage({
      type: "TICK_DAY",
    });

    // TICK_DAY should also sync the world back to the main thread
    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "WORLD_UPDATED",
        world: expect.objectContaining({
          seed: "tick-sync-seed",
          ticked: true,
        }),
      })
    );
  });

  it("tags WORLD_UPDATED clearsPendingTick only inside a tick command", async () => {
    const world = MockFactory.createWorld({ seed: "tagged-seed" });
    await triggerMessage({ type: "LOAD_WORLD", clientRevision: 0, world });
    vi.clearAllMocks();

    // A non-tick command's sync must not clear pendingTick.
    await triggerMessage({
      type: "RESOLVE_LOOP_DECISION",
      decisionId: "d-none",
      optionId: "x",
    });
    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: "WORLD_UPDATED", clearsPendingTick: false })
    );

    vi.clearAllMocks();
    await triggerMessage({ type: "TICK_DAY" });
    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: "WORLD_UPDATED", clearsPendingTick: true })
    );
  });

  it("should handle invalid commands by logging a warning", async () => {
    const consoleWarnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});

    await triggerMessage(
      malformedInput<EngineCommand>(
        { type: "INVALID_COMMAND" },
        "worker must log and ignore unrecognized command types"
      )
    );

    expect(consoleWarnSpy).toHaveBeenCalledWith(
      "Unknown command: INVALID_COMMAND",
      "Worker",
      undefined
    );
    consoleWarnSpy.mockRestore();
  });

  it("should handle generic errors", async () => {
    // We mock the generateInitialWorld to throw an error for this specific test
    const { generateInitialWorld } = await import("@/engine/generation/WorldFactory");
    (generateInitialWorld as Mock).mockImplementationOnce(() => {
      throw new Error("Test error message");
    });

    await triggerMessage({
      type: "START_WORLD",
      seed: "error-seed",
    });

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: "ERROR",
      message: "Test error message",
    });
  });

  it("should handle error without message property gracefully", async () => {
    const { generateInitialWorld } = await import("@/engine/generation/WorldFactory");
    (generateInitialWorld as Mock).mockImplementationOnce(() => {
      throw "String error instead of Error object";
    });

    await triggerMessage({
      type: "START_WORLD",
      seed: "error-seed",
    });

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: "ERROR",
      message: "Unknown engine error",
    });
  });
});
