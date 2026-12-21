import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useGameStore } from "@/state/stores/gameStore";
import { createWorldSyncState, toWorldSyncSnapshot } from "@/state/game/worldSyncMachine";
import type { WorkerEvent } from "@/engine/worker/types";
import type { WorldState } from "@/engine/types/world";

// Mock Worker constructor — returns a mock we can emit events through.
// The store's initWorker() will call `new Worker(url, opts)`, which invokes
// this mock, returning mockWorkerObj. The store then sets onmessage on it.
const mockWorkerObj: {
  onmessage: ((e: MessageEvent<WorkerEvent>) => void) | null;
  postMessage: ReturnType<typeof vi.fn>;
  terminate: ReturnType<typeof vi.fn>;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
} = {
  onmessage: null,
  postMessage: vi.fn(),
  terminate: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
};

class MockWorkerCtor {
  onmessage = mockWorkerObj.onmessage;
  postMessage = mockWorkerObj.postMessage;
  terminate = mockWorkerObj.terminate;
  addEventListener = mockWorkerObj.addEventListener;
  removeEventListener = mockWorkerObj.removeEventListener;
  constructor() {
    return mockWorkerObj;
  }
}
vi.stubGlobal("Worker", MockWorkerCtor);

describe("gameStore - pendingTick lifecycle", () => {
  beforeEach(() => {
    useGameStore.setState({
      digest: null,
      workerWorld: null,
      worldVersion: 0,
      worldSync: toWorldSyncSnapshot(createWorldSyncState()),
      isSimulating: false,
      progress: null,
      error: null,
      showTour: false,
      dismissedTourReason: null,
      worker: null,
      onWorldUpdated: null,
    });
    mockWorkerObj.onmessage = null;
    mockWorkerObj.postMessage = vi.fn();
  });

  afterEach(() => {
    useGameStore.setState({ worker: null });
  });

  // Call initWorker so the store wires up its real onmessage handler on our mock worker
  function initAndGetWorker() {
    useGameStore.getState().initWorker();
    return mockWorkerObj;
  }

  function emit(worker: typeof mockWorkerObj, event: WorkerEvent) {
    worker.onmessage?.({ data: event } as MessageEvent<WorkerEvent>);
  }

  it("TICK_DAY sets pendingTick to true", () => {
    initAndGetWorker();

    useGameStore.getState().sendCommand({ type: "TICK_DAY" });

    expect(useGameStore.getState().worldSync.workerBusy).toBe(true);
  });

  it("TICK_COMPLETED clears pendingTick", () => {
    const mockWorker = initAndGetWorker();
    useGameStore.setState({ isSimulating: true });
    useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });

    emit(mockWorker, {
      type: "TICK_COMPLETED",
      digest: {
        time: { label: "test" },
        headline: "",
        counts: { trainingEvents: 0, injuries: 0, recoveries: 0, economy: 0, scouting: 0 },
        sections: [],
      },
    });

    expect(useGameStore.getState().worldSync.workerBusy).toBe(false);
    expect(useGameStore.getState().isSimulating).toBe(false);
  });

  it("ERROR clears pendingTick", () => {
    const mockWorker = initAndGetWorker();
    useGameStore.setState({ isSimulating: true });
    useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });

    emit(mockWorker, {
      type: "ERROR",
      message: "Test error",
    });

    expect(useGameStore.getState().worldSync.workerBusy).toBe(false);
    expect(useGameStore.getState().isSimulating).toBe(false);
    expect(useGameStore.getState().error).toBe("Test error");
  });

  it("WORLD_UPDATED clears pendingTick when posted inside a tick command", () => {
    const mockWorker = initAndGetWorker();
    useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });

    emit(mockWorker, {
      type: "WORLD_UPDATED",
      world: { id: "test" } as WorldState,
      version: 1,
      clearsPendingTick: true,
    });

    expect(useGameStore.getState().worldSync.workerBusy).toBe(false);
  });

  it("a non-tick WORLD_UPDATED does NOT clear pendingTick (queued-command race)", () => {
    // A command queued behind TICK_MULTIPLE_DAYS syncs its world when it
    // runs — that WORLD_UPDATED must not end the pending window early, or
    // sendCommand's drop-guard fails open and commands interleave into the
    // still-running tick (search-oyakata graft-clobber e2e flake).
    const mockWorker = initAndGetWorker();
    useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });

    emit(mockWorker, {
      type: "WORLD_UPDATED",
      world: { id: "test" } as WorldState,
      version: 1,
      clearsPendingTick: false,
    });

    expect(useGameStore.getState().worldSync.workerBusy).toBe(true);
    // The world itself still syncs — only the flag clear is gated.
    expect(useGameStore.getState().workerWorld).toEqual({ id: "test" });

    // And a dropped follow-up command stays dropped.
    useGameStore
      .getState()
      .sendCommand({ type: "LOAD_WORLD", clientRevision: 0, world: {} as WorldState });
    expect(mockWorker.postMessage).not.toHaveBeenCalled();
  });

  it("second TICK_DAY is dropped while pendingTick is true", () => {
    const mockWorker = initAndGetWorker();
    useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });

    useGameStore.getState().sendCommand({ type: "TICK_DAY" });

    expect(mockWorker.postMessage).not.toHaveBeenCalled();

    // Positive control: once the tick completes the same command posts —
    // the negative above is pendingTick gating, not a dead worker seam.
    useGameStore.getState().dispatchSyncEvent({ type: "tickCompleted" });
    useGameStore.getState().sendCommand({ type: "TICK_DAY" });
    expect(mockWorker.postMessage).toHaveBeenCalled();
  });

  it("TICK_COMPLETED then TICK_DAY succeeds (not dropped)", () => {
    const mockWorker = initAndGetWorker();
    useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });

    emit(mockWorker, {
      type: "TICK_COMPLETED",
      digest: {
        time: { label: "test" },
        headline: "",
        counts: { trainingEvents: 0, injuries: 0, recoveries: 0, economy: 0, scouting: 0 },
        sections: [],
      },
    });

    expect(useGameStore.getState().worldSync.workerBusy).toBe(false);

    useGameStore.getState().sendCommand({ type: "TICK_DAY" });

    expect(mockWorker.postMessage).toHaveBeenCalledWith({ type: "TICK_DAY" });
    expect(useGameStore.getState().worldSync.workerBusy).toBe(true);
  });
});
