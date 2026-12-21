/**
 * flowActionsPendingTick.test.ts
 *
 * Regression test for the bashoSlice-during-pendingTick race (audit finding).
 *
 * Interactive basho actions (SIMULATE_BOUT, SIMULATE_ALL_BOUTS, END_BASHO,
 * START_BASHO, SET_BOUT_TACTIC) mutate `state.world` on the main thread and
 * rely on useWorkerSync pushing the result to the worker via LOAD_WORLD.
 * That sync is deferred while `pendingTick` — and when the in-flight tick's
 * WORLD_UPDATED lands, `updateWorld` replaces `state.world` entirely, so the
 * deferred sync pushes the worker's own world back and the main-thread write
 * is silently lost (same failure class as the LOAD_WORLD mid-tick drop).
 *
 * The fix gates the world-mutating dispatchers on `pendingTick` and surfaces
 * the drop through `commandRejected` — the same user-visible mechanism
 * sendCommand uses.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockWorker } from "@tests/helpers/utils/mockWorker";
import { renderHook } from "@testing-library/react";
import { useFlowActions } from "@/state/game/provider/useFlowActions";
import { useGameStore } from "@/state/stores/gameStore";
import { createWorldSyncState, toWorldSyncSnapshot } from "@/state/game/worldSyncMachine";
import type { GameState, GameAction } from "@/state/game/gameTypes";
import { createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import { mockGameState } from "@tests/helpers/utils/mockGameContext";

function renderFlowActions() {
  const dispatch = vi.fn<(a: GameAction) => void>();
  const startTransition = (cb: () => void) => cb();
  const state = mockGameState({
    world: makeMockWorld({}),
    uiWorldRevision: 0,
  });
  const { result } = renderHook(() => useFlowActions(state, dispatch, startTransition));
  return { result, dispatch };
}

describe("useFlowActions — world-mutating dispatchers vs pendingTick", () => {
  beforeEach(() => {
    useGameStore.setState({
      worldSync: toWorldSyncSnapshot(createWorldSyncState()),
      commandRejected: null,
      worker: mockWorker().worker,
    });
  });

  it.each([
    ["startBasho", (f: ReturnType<typeof useFlowActions>) => f.startBasho()],
    ["simulateBout", (f: ReturnType<typeof useFlowActions>) => f.simulateBout(0, "b1")],
    ["simulateAllBouts", (f: ReturnType<typeof useFlowActions>) => f.simulateAllBouts()],
    ["endBasho", (f: ReturnType<typeof useFlowActions>) => f.endBasho()],
    [
      "setBoutTactic",
      (f: ReturnType<typeof useFlowActions>) => f.setBoutTactic("b1", "ALL_OUT"),
    ],
  ])("drops %s mid-tick instead of letting the write be reverted", (label, invoke) => {
    useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });
    const { result, dispatch } = renderFlowActions();

    invoke(result.current);

    expect(dispatch, `${label} must not mutate world mid-tick`).not.toHaveBeenCalled();
    const notice = useGameStore.getState().commandRejected;
    expect(notice, `${label} drop must surface a notice`).toBeTruthy();
  });

  it.each([
    ["startBasho", "START_BASHO", (f: ReturnType<typeof useFlowActions>) => f.startBasho()],
    ["simulateBout", "SIMULATE_BOUT", (f: ReturnType<typeof useFlowActions>) => f.simulateBout(0, "b1")],
    ["endBasho", "END_BASHO", (f: ReturnType<typeof useFlowActions>) => f.endBasho()],
  ])("dispatches %s normally when no tick is pending", (label, expectedType, invoke) => {
    useGameStore.setState({ worldSync: toWorldSyncSnapshot(createWorldSyncState()) });
    const { result, dispatch } = renderFlowActions();

    invoke(result.current as ReturnType<typeof useFlowActions>);

    expect(dispatch, `${label} should dispatch when idle`).toHaveBeenCalledTimes(1);
    // Exact-args evidence: the dispatched action carries the expected type —
    // cardinality alone would pass on any arbitrary mutation dispatch.
    const action = dispatch.mock.calls[0][0] as { type: string };
    expect(action.type).toBe(expectedType);
  });
});

describe("useFlowActions — mutation dispatch acceptance is reported", () => {
  beforeEach(() => {
    useGameStore.setState({
      worldSync: toWorldSyncSnapshot(createWorldSyncState()),
      commandRejected: null,
      worker: mockWorker().worker,
    });
  });

  it("endBasho returns false when the dispatch is dropped mid-tick", () => {
    useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });
    const { result } = renderFlowActions();

    const accepted = result.current.endBasho();

    expect(accepted, "a dropped END_BASHO must report non-acceptance").toBe(false);
  });

  it("endBasho returns true when the dispatch lands", () => {
    const { result, dispatch } = renderFlowActions();

    const accepted = result.current.endBasho();

    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: "END_BASHO" }));
    expect(accepted, "an accepted END_BASHO must report acceptance").toBe(true);
  });

  it("startBasho reports acceptance uniformly through the same gate", () => {
    const { result, dispatch } = renderFlowActions();
    expect(result.current.startBasho()).toBe(true);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: "START_BASHO" }));

    useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });
    expect(result.current.startBasho()).toBe(false);
  });
});
