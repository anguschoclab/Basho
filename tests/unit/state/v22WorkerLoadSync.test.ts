/**
 * v22WorkerLoadSync.test.ts
 * =========================
 * V22-01 regression pin — the mid-tick save-load race.
 *
 * Loading a save (reducer LOAD_WORLD) replaces `state.world` and bumps
 * `uiWorldRevision` so the uiWorldRevision → worker sync effect pushes it
 * (useWorkerSync.ts:83-88). But the effect DEFERS on `pendingTick`, and the
 * in-flight tick's own completion posts WORLD_UPDATED → the onWorldUpdated
 * callback dispatches `updateWorld(tickedWorld)` — silently reverting the
 * player's loaded save. When pendingTick then clears, the deferred sync
 * pushes the ticked world, not the loaded one: the load is lost on both
 * sides of the boundary. The reducer comment at gameReducer.ts:36-39 names
 * this hazard (WS3-04); the stale-drop was never implemented.
 *
 * Pin invariant: a WORLD_UPDATED computed off a world older than the newest
 * UI-side revision must be dropped — the deferred LOAD_WORLD re-syncs the
 * worker once the tick flag clears.
 *
 * Seam: real GameProvider + real useWorkerSync + real sendCommand boundary,
 * Worker object faked (same harness as v18WorkerSyncOrder.test.ts).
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
import { gameReducer } from "@/state/game/gameReducer";
import * as actions from "@/state/game/gameActions";
import type { GameState } from "@/state/game/gameTypes";
import { mockWorker } from "@tests/helpers/utils/mockWorker";
import { mockGameState } from "@tests/helpers/utils/mockGameContext";

const { worker: fakeWorker, postMessage: workerPostMessage } = mockWorker();

function sentCommands(): EngineCommand[] {
  return workerPostMessage.mock.calls.map(([cmd]) => cmd as EngineCommand);
}

describe("V22-01 — mid-tick save load must survive the in-flight tick", () => {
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

  it("a WORLD_UPDATED older than the newest UI revision is dropped, not applied", () => {
    const { result } = renderHook(() => useGame(), { wrapper: GameProvider });
    // Seed a live world — UPDATE_WORLD does not bump uiWorldRevision.
    act(() => result.current.updateWorld(MockFactory.createWorld()));
    workerPostMessage.mockClear();

    // A tick goes in flight — sendCommand drops commands while pendingTick.
    act(() => {
      useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });
    });

    // The player imports a save mid-tick: reducer LOAD_WORLD replaces the
    // world and bumps uiWorldRevision; the sync effect defers on pendingTick.
    const loaded: WorldState = MockFactory.createWorld({ year: 2099 });
    act(() => result.current.loadWorldDirect(loaded));
    expect(result.current.state.world).toBe(loaded);
    expect(result.current.state.uiWorldRevision ?? 0).toBeGreaterThan(0);

    // The in-flight tick completes and posts its stale pre-load world.
    const staleTickWorld = MockFactory.createWorld({ year: 2001 });
    act(() => {
      useGameStore.getState().onWorldUpdated?.(staleTickWorld);
    });

    // Pre-fix: updateWorld(tickedWorld) silently reverts the loaded save.
    // Correct: the stale tick result is dropped (uiRev > lastSyncedUiRevision).
    expect(result.current.state.world, "the in-flight tick silently reverted the loaded save").toBe(
      loaded
    );
    expect(useGameStore.getState().worldSync.statuses).toContain("conflict");

    // When the tick flag clears, the deferred sync must push the LOADED
    // world to the worker — not the tick output it would have carried
    // pre-fix (state.world already reverted).
    act(() => {
      useGameStore.getState().dispatchSyncEvent({ type: "tickCompleted" });
    });
    const loads = sentCommands().filter((c) => c.type === "LOAD_WORLD");
    expect(loads.at(-1)?.world, "the deferred LOAD_WORLD must carry the loaded save").toBe(loaded);
  });

  it("control: with no pending UI revision, a tick result applies normally", () => {
    const { result } = renderHook(() => useGame(), { wrapper: GameProvider });
    act(() => result.current.updateWorld(MockFactory.createWorld()));
    workerPostMessage.mockClear();

    // Normal tick flow — no UI-side bump outstanding.
    const ticked = MockFactory.createWorld({ year: 2031 });
    act(() => {
      useGameStore.getState().onWorldUpdated?.(ticked);
    });
    expect(result.current.state.world).toBe(ticked);
  });
});

// ── V22-02: a UI→worker sync request must retry, not drop mid-tick ─────────
// useSaveLoadState's import path and SettingsSections' drift toggle both
// fired a raw `sendCommand({type:"LOAD_WORLD"})` — which sendCommand drops
// silently while pendingTick, with no retry: the worker keeps its stale
// copy and the next tick's WORLD_UPDATED reverts the UI. The fix routes both
// through the uiWorldRevision mechanism: a new SYNC_WORLD action bumps the
// revision (the deferred sync effect then retries until it lands) without
// LOAD_WORLD's phase reset — a settings toggle must not boot the player out
// of a basho screen.
describe("V22-02 — world-sync requests survive pendingTick", () => {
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

  it("SYNC_WORLD bumps uiWorldRevision and leaves world + phase untouched", () => {
    const world = MockFactory.createWorld();
    const state = mockGameState({
      uiWorldRevision: 3,
      phase: "interim",
      world,
    });
    const next = gameReducer(state, actions.syncWorld());
    expect(next.uiWorldRevision).toBe(4);
    expect(next.world).toBe(world);
    // Unlike LOAD_WORLD, no phase reset — a settings toggle mid-basho must
    // not eject the player to "interim".
    expect(next.phase).toBe("interim");
  });

  it("updateWorld + syncWorld retries the push until the worker gets the new world", () => {
    const { result } = renderHook(() => useGame(), { wrapper: GameProvider });
    act(() => result.current.updateWorld(MockFactory.createWorld()));
    workerPostMessage.mockClear();

    // Tick in flight — a raw sendCommand(LOAD_WORLD) here is dropped with no
    // retry (exactly how the pre-fix drift toggle was lost).
    act(() => {
      useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });
    });

    // The settings-toggle contract: swap the world, then request the sync.
    const base = result.current.state.world!;
    const toggled: WorldState = {
      ...base,
      settings: { ...(base.settings ?? {}), enableStyleDrift: true },
    } as WorldState;
    act(() => {
      result.current.updateWorld(toggled);
      result.current.syncWorld();
    });
    // Nothing may post mid-tick — but the revision bump is armed.
    expect(sentCommands().filter((c) => c.type === "LOAD_WORLD")).toHaveLength(0);

    // Flag clears → the deferred effect must push the TOGGLED world.
    act(() => {
      useGameStore.getState().dispatchSyncEvent({ type: "tickCompleted" });
    });
    const loads = sentCommands().filter((c) => c.type === "LOAD_WORLD");
    expect(loads.at(-1)?.world, "the retried LOAD_WORLD must carry the updated world").toBe(
      toggled
    );
  });
});

describe("reducer/worker command namespace separation", () => {
  it("the reducer save-import action does not reuse the worker LOAD_WORLD command name", () => {
    const world = MockFactory.createWorld();
    const action = actions.loadWorld(world);
    // Two different message shapes sharing one type name across the
    // worker/reducer boundary is how the mid-tick graft confusion started.
    expect(action.type).toBe("IMPORT_WORLD");
    expect(action.type).not.toBe("LOAD_WORLD");
  });
});
