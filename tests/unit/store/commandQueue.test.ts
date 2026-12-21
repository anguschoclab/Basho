/**
 * Command Queue Tests (B4.1.3)
 * Verifies that non-tick commands are rejected while a tick is in progress.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { useGameStore } from "@/state/stores/gameStore";
import { createWorldSyncState, toWorldSyncSnapshot } from "@/state/game/worldSyncMachine";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

// Worker seam: the store only calls postMessage on the worker — the partial
// mock is a documented boundary escape, centralized here.
function makeMockWorker(postMessage: ReturnType<typeof vi.fn>): Worker {
  return malformedInput<Worker>({ postMessage }, "store test worker implements only the postMessage channel");
}

describe("Command queue (B4.1.3)", () => {
  beforeEach(() => {
    // Reset store state
    useGameStore.setState({
      worldSync: toWorldSyncSnapshot(createWorldSyncState()),
      worker: null,
      error: null,
    });
  });

  it("sendCommand rejects non-tick commands when pendingTick is true", () => {
    // Set up a mock worker
    const mockPostMessage = vi.fn();
    const mockWorker = makeMockWorker(mockPostMessage);
    useGameStore.setState({
      worker: mockWorker,
    });
    useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });

    // Try to send a non-tick command
    useGameStore
      .getState()
      .sendCommand({ type: "OFFER_CONTRACT", candidateId: "c1", heyaId: "h1" });

    // Should not post the message — command should be rejected
    expect(mockPostMessage).not.toHaveBeenCalled();

    // Positive control: once the tick completes the same command MUST post —
    // without this the negative above passes vacuously on a broken worker seam.
    useGameStore.getState().dispatchSyncEvent({ type: "tickCompleted" });
    useGameStore
      .getState()
      .sendCommand({ type: "OFFER_CONTRACT", candidateId: "c1", heyaId: "h1" });
    expect(mockPostMessage).toHaveBeenCalledTimes(1);
  });

  it("sendCommand allows non-tick commands when pendingTick is false", () => {
    const mockPostMessage = vi.fn();
    const mockWorker = makeMockWorker(mockPostMessage);
    useGameStore.setState({
      worker: mockWorker,
      worldSync: toWorldSyncSnapshot(createWorldSyncState()),
    });

    useGameStore
      .getState()
      .sendCommand({ type: "OFFER_CONTRACT", candidateId: "c1", heyaId: "h1" });

    expect(mockPostMessage).toHaveBeenCalledTimes(1);
    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: "OFFER_CONTRACT", candidateId: "c1", heyaId: "h1" })
    );
  });

  it("sendCommand allows tick commands when pendingTick is false", () => {
    const mockPostMessage = vi.fn();
    const mockWorker = makeMockWorker(mockPostMessage);
    useGameStore.setState({
      worker: mockWorker,
      worldSync: toWorldSyncSnapshot(createWorldSyncState()),
    });

    useGameStore.getState().sendCommand({ type: "TICK_DAY" });
    expect(mockPostMessage).toHaveBeenCalledTimes(1);
    expect(mockPostMessage).toHaveBeenCalledWith({ type: "TICK_DAY" });
  });

  it("sendCommand rejects tick commands when pendingTick is true (existing behavior)", () => {
    const mockPostMessage = vi.fn();
    const mockWorker = makeMockWorker(mockPostMessage);
    useGameStore.setState({
      worker: mockWorker,
    });
    useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });

    useGameStore.getState().sendCommand({ type: "TICK_DAY" });
    expect(mockPostMessage).not.toHaveBeenCalled();

    // Positive control: after tick completion a tick command is accepted again.
    useGameStore.getState().dispatchSyncEvent({ type: "tickCompleted" });
    useGameStore.getState().sendCommand({ type: "TICK_DAY" });
    expect(mockPostMessage).toHaveBeenCalledTimes(1);
  });
});
