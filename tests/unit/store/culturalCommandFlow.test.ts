import { beforeEach, describe, expect, it, vi } from "vitest";
import { useGameStore } from "@/state/stores/gameStore";
import { createWorldSyncState, toWorldSyncSnapshot } from "@/state/game/worldSyncMachine";
import type { EngineCommand } from "@/engine/worker/types";

const mockWorker = {
  onmessage: null,
  postMessage: vi.fn(),
  terminate: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
};

class MockWorkerCtor {
  postMessage = mockWorker.postMessage;
  terminate = mockWorker.terminate;
  addEventListener = mockWorker.addEventListener;
  removeEventListener = mockWorker.removeEventListener;
  constructor() {
    return mockWorker;
  }
}
vi.stubGlobal("Worker", MockWorkerCtor);

describe("cultural store command flow", () => {
  beforeEach(() => {
    mockWorker.postMessage = vi.fn();
    useGameStore.setState({
      worker: null,
      worldSync: toWorldSyncSnapshot(createWorldSyncState()),
      commandRejected: null,
    });
  });

  it("posts all four player cultural commands through the worker boundary", () => {
    const store = useGameStore.getState();
    const commands: EngineCommand[] = [
      {
        type: "SET_RITUAL_POLICY",
        heyaId: "h",
        policy: { observance: "casual", weeklyBudgetYen: 100000 },
      },
      { type: "CONSULT_URANAI", heyaId: "h", targetPersonId: "p", tradition: "western" },
      { type: "PERFORM_RITUAL", heyaId: "h", targetPersonId: "p", ritual: "omikuji" },
      {
        type: "SCHEDULE_CULTURAL_EVENT",
        heyaId: "h",
        targetPersonId: "p",
        eventKind: "omikuji",
        date: { year: 2026, month: 1, day: 5 },
      },
    ];
    for (const command of commands) expect(store.sendCommand(command)).toBe(true);
    expect(mockWorker.postMessage.mock.calls.map((call) => call[0])).toEqual([...commands]);
  });

  it("returns false and does not post a cultural command while a tick is pending", () => {
    useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });
    const accepted = useGameStore.getState().sendCommand({
      type: "CONSULT_URANAI",
      heyaId: "h",
      targetPersonId: "p",
      tradition: "western",
    });
    expect(accepted).toBe(false);
    expect(mockWorker.postMessage).not.toHaveBeenCalled();
    expect(useGameStore.getState().commandRejected).toMatch(/CONSULT_URANAI/);
  });
});
