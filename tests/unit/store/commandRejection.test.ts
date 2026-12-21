/**
 * commandRejection.test.ts
 *
 * Regression tests for silent command drops (audit WS3-04 / WS5-03 / WS9).
 *
 * When `pendingTick` is set, `sendCommand` drops every non-pause command with
 * only a console warning. A `LOAD_WORLD` issued mid-sim is silently dropped
 * on the worker side while the reducer has already swapped the world — the
 * in-flight tick's WORLD_UPDATED then reverts the user's load. The fix makes
 * rejection observable: sendCommand reports it (return value) and stores a
 * user-facing notice so the UI can surface it.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { useGameStore } from "@/state/stores/gameStore";
import { createWorldSyncState, toWorldSyncSnapshot } from "@/state/game/worldSyncMachine";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

// Worker seam: the store only calls postMessage on the worker — the partial
// mock is a documented boundary escape, centralized here.
function makeMockWorker(postMessage: ReturnType<typeof vi.fn>): Worker {
  return malformedInput<Worker>({ postMessage }, "store test worker implements only the postMessage channel");
}

describe("sendCommand rejection feedback", () => {
  beforeEach(() => {
    useGameStore.setState({
      worldSync: toWorldSyncSnapshot(createWorldSyncState()),
      worker: null,
      error: null,
      isSimulating: false,
    });
  });

  it("returns false and records a user-visible notice when a command is dropped mid-tick", () => {
    const mockPostMessage = vi.fn();
    useGameStore.setState({
      worker: makeMockWorker(mockPostMessage),
    });
    useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });

    const accepted = useGameStore
      .getState()
      .sendCommand({ type: "LOAD_WORLD", clientRevision: 0, world: makeMockWorld({}) });

    expect(accepted).toBe(false);
    expect(mockPostMessage).not.toHaveBeenCalled();
    // The store must surface the rejection so UI can render it — silent
    // console.warn is how the load-revert bug went unnoticed.
    const notice = useGameStore.getState().commandRejected;
    expect(typeof notice === "string" && notice.length > 0).toBe(true);
    expect(notice).toContain("LOAD_WORLD");
  });

  it("returns true and posts the command when no tick is pending", () => {
    const mockPostMessage = vi.fn();
    useGameStore.setState({
      worker: makeMockWorker(mockPostMessage),
      worldSync: toWorldSyncSnapshot(createWorldSyncState()),
    });

    const accepted = useGameStore
      .getState()
      .sendCommand({ type: "LOAD_WORLD", clientRevision: 0, world: makeMockWorld({}) });

    expect(accepted).toBe(true);
    expect(mockPostMessage).toHaveBeenCalledTimes(1);
    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: "LOAD_WORLD", clientRevision: 0 })
    );
  });

  it("PAUSE_SIM still passes through mid-tick (returns true)", () => {
    const mockPostMessage = vi.fn();
    useGameStore.setState({
      worker: makeMockWorker(mockPostMessage),
    });
    useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });

    const accepted = useGameStore.getState().sendCommand({ type: "PAUSE_SIM" });
    expect(accepted).toBe(true);
    expect(mockPostMessage).toHaveBeenCalledTimes(1);
    expect(mockPostMessage).toHaveBeenCalledWith({ type: "PAUSE_SIM" });
  });

  it("a worker runtime error clears pendingTick and surfaces the failure", () => {
    // initWorker wires onmessage but never onerror — a worker crash leaves
    // pendingTick true forever and silently drops every later command.
    let fakeWorker: {
      onmessage: ((e: MessageEvent) => void) | null;
      onerror: ((e: Event) => void) | null;
      postMessage: ReturnType<typeof vi.fn>;
      terminate: ReturnType<typeof vi.fn>;
    };
    vi.stubGlobal(
      "Worker",
      // `new Worker(...)` requires a constructable — a function returning an
      // object works (the returned object wins over `this`).
      function () {
        fakeWorker = {
          onmessage: null,
          onerror: null,
          postMessage: vi.fn(),
          terminate: vi.fn(),
        };
        return fakeWorker;
      }
    );
    try {
      useGameStore.setState({ worker: null, isSimulating: true });
      useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });
      useGameStore.getState().initWorker();

      fakeWorker!.onerror?.(new Event("error"));

      const s = useGameStore.getState();
      expect(s.worldSync.workerBusy).toBe(false);
      expect(s.isSimulating).toBe(false);
      expect(s.error).toBeTruthy();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
