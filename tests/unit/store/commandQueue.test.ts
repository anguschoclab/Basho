/**
 * Command Queue Tests (B4.1.3)
 * Verifies that non-tick commands are rejected while a tick is in progress.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { useGameStore } from "@/state/stores/gameStore";
import { createWorldSyncState, toWorldSyncSnapshot } from "@/state/game/worldSyncMachine";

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
    const mockWorker = { postMessage: mockPostMessage } as any;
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
  });

  it("sendCommand allows non-tick commands when pendingTick is false", () => {
    const mockPostMessage = vi.fn();
    const mockWorker = { postMessage: mockPostMessage } as any;
    useGameStore.setState({
      worker: mockWorker,
      worldSync: toWorldSyncSnapshot(createWorldSyncState()),
    });

    useGameStore
      .getState()
      .sendCommand({ type: "OFFER_CONTRACT", candidateId: "c1", heyaId: "h1" });

    expect(mockPostMessage).toHaveBeenCalled();
  });

  it("sendCommand allows tick commands when pendingTick is false", () => {
    const mockPostMessage = vi.fn();
    const mockWorker = { postMessage: mockPostMessage } as any;
    useGameStore.setState({
      worker: mockWorker,
      worldSync: toWorldSyncSnapshot(createWorldSyncState()),
    });

    useGameStore.getState().sendCommand({ type: "TICK_DAY" });
    expect(mockPostMessage).toHaveBeenCalled();
  });

  it("sendCommand rejects tick commands when pendingTick is true (existing behavior)", () => {
    const mockPostMessage = vi.fn();
    const mockWorker = { postMessage: mockPostMessage } as any;
    useGameStore.setState({
      worker: mockWorker,
    });
    useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });

    useGameStore.getState().sendCommand({ type: "TICK_DAY" });
    expect(mockPostMessage).not.toHaveBeenCalled();
  });
});
