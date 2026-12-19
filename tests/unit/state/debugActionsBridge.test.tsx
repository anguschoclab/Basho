/**
 * debugActionsBridge.test.tsx
 * ===========================
 * T4 — the provider exposes a narrow debug bridge
 * (`window.__BASHO_GAME_ACTIONS__` = { updateWorld, syncWorld }) alongside the
 * existing `__BASHO_WORLD__`/`__BASHO_STORE__` handles, so e2e fixtures can
 * graft world state through the CANONICAL uiWorldRevision → LOAD_WORLD sync
 * path instead of posting raw clientRevision:0 loads to the worker.
 *
 * Seam: real GameProvider + fake worker (v22 harness pattern).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { GameProvider } from "@/state/game/GameContext";
import { useGame } from "@/state/game/useGame";
import { useGameStore } from "@/state/stores/gameStore";
import { createWorldSyncState, toWorldSyncSnapshot } from "@/state/game/worldSyncMachine";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import type { EngineCommand } from "@/engine/worker/types";
import type { WorldState } from "@/engine/types/world";
import { mockWorker } from "@tests/helpers/utils/mockWorker";

const { worker: fakeWorker, postMessage: workerPostMessage } = mockWorker();

interface DebugActions {
  updateWorld: (world: WorldState) => void;
  syncWorld: () => void;
}

function bridge(): DebugActions | undefined {
  return (window as { __BASHO_GAME_ACTIONS__?: DebugActions }).__BASHO_GAME_ACTIONS__;
}

describe("T4 — window.__BASHO_GAME_ACTIONS__ debug bridge", () => {
  beforeEach(() => {
    workerPostMessage.mockClear();
    useGameStore.setState({
      worker: fakeWorker,
      worldSync: toWorldSyncSnapshot(createWorldSyncState()),
      commandRejected: null,
      error: null,
      digest: null,
      digestRevision: 0,
      workerWorld: null,
      worldVersion: 0,
      isSimulating: false,
      progress: null,
      onWorldUpdated: null,
    });
  });

  afterEach(() => {
    useGameStore.setState({
      onWorldUpdated: null,
      worldSync: toWorldSyncSnapshot(createWorldSyncState()),
    });
  });

  it("exposes updateWorld + syncWorld that drive the canonical LOAD_WORLD sync", () => {
    const { result } = renderHook(() => useGame(), { wrapper: GameProvider });
    act(() => result.current.updateWorld(MockFactory.createWorld()));
    workerPostMessage.mockClear();

    const actions = bridge();
    expect(actions, "window.__BASHO_GAME_ACTIONS__ must be exposed").toBeDefined();
    expect(typeof actions?.updateWorld).toBe("function");
    expect(typeof actions?.syncWorld).toBe("function");

    const grafted = MockFactory.createWorld({ year: 2042 });
    act(() => {
      actions!.updateWorld(grafted);
      actions!.syncWorld();
    });

    expect(result.current.state.world, "updateWorld must commit through the reducer").toBe(grafted);
    const loads = workerPostMessage.mock.calls
      .map(([cmd]) => cmd as EngineCommand)
      .filter((c) => c.type === "LOAD_WORLD");
    const last = loads.at(-1) as Extract<EngineCommand, { type: "LOAD_WORLD" }> | undefined;
    expect(last, "syncWorld must push LOAD_WORLD to the worker").toBeDefined();
    expect(last!.world).toBe(grafted);
    expect(
      last!.clientRevision,
      "the client revision must be a real incremented uiWorldRevision, not 0"
    ).toBeGreaterThan(0);
  });
});
