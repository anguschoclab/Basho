/**
 * workerWorldPending.test.tsx
 * ===========================
 * T2 — the workerUpdatePending machine facet must tell the truth.
 *
 * `workerWorldReceived` arms `workerUpdatePending`; the machine uses it (via
 * requiredWorldSyncActions) to gate LOAD_WORLD pushes and tick draining while
 * a worker world is in transit to the React tree. But useWorkerSync dispatched
 * `workerWorldApplied` in the SAME callback that scheduled the transitional
 * updateWorld dispatch — before React even began, let alone committed, the
 * world. The facet therefore never represented reality and the gate never
 * gated anything.
 *
 * Seam: render useWorkerSync directly with an injected startTransition that
 * CAPTURES instead of executing, so the pre-commit window is observable.
 * Correct behavior: the facet stays armed until state.world is reference-equal
 * to the world object the worker delivered.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useWorkerSync } from "@/state/game/provider/useWorkerSync";
import { useGameStore } from "@/state/stores/gameStore";
import { createWorldSyncState, toWorldSyncSnapshot } from "@/state/game/worldSyncMachine";
import { initialGameState } from "@/state/game/gameTypes";
import type { GameState } from "@/state/game/gameTypes";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import type { WorldState } from "@/engine/types/world";
import { mockWorker } from "@tests/helpers/utils/mockWorker";

const { worker: fakeWorker } = mockWorker();

function resetStore() {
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
}

function makeState(world: WorldState | null, uiWorldRevision = 0): GameState {
  return { ...initialGameState, world, uiWorldRevision } as GameState;
}

function pendingFacet(): boolean {
  return useGameStore.getState().worldSync.workerUpdatePending;
}

describe("T2 — workerUpdatePending reflects an actually-committed world", () => {
  beforeEach(resetStore);
  afterEach(() => {
    useGameStore.setState({
      onWorldUpdated: null,
      worldSync: toWorldSyncSnapshot(createWorldSyncState()),
    });
  });

  it("stays armed while the transitional commit has not run, clears on reference-equal commit", () => {
    const captured: Array<() => void> = [];
    const capturingTransition = (cb: () => void) => {
      captured.push(cb);
    };
    const dispatch = vi.fn();

    const { rerender } = renderHook(
      ({ state }: { state: GameState }) => useWorkerSync(state, dispatch, capturingTransition, false),
      { initialProps: { state: makeState(null) } }
    );

    const delivered = MockFactory.createWorld();
    act(() => {
      useGameStore.getState().onWorldUpdated?.(delivered);
    });

    // The callback scheduled the commit but it has not executed — the React
    // tree still renders the OLD world. The gate must stay armed.
    expect(captured.length, "the world application must be deferred through startTransition").toBe(1);
    expect(dispatch, "reducer dispatch must not have run yet").not.toHaveBeenCalled();
    expect(
      pendingFacet(),
      "workerUpdatePending cleared before the world was committed — the gate is a lie"
    ).toBe(true);

    // Simulate the reducer commit: transition runs, dispatch fires, and the
    // provider re-renders with the SAME object reference as state.world.
    act(() => {
      captured.forEach((cb) => cb());
    });
    expect(dispatch).toHaveBeenCalledTimes(1);
    rerender({ state: makeState(delivered) });

    expect(
      pendingFacet(),
      "workerUpdatePending must clear once state.world is the delivered object"
    ).toBe(false);
  });

  it("does not clear when the committed world is a different object than the delivered one", () => {
    const captured: Array<() => void> = [];
    const capturingTransition = (cb: () => void) => {
      captured.push(cb);
    };
    const dispatch = vi.fn();

    const { rerender } = renderHook(
      ({ state }: { state: GameState }) => useWorkerSync(state, dispatch, capturingTransition, false),
      { initialProps: { state: makeState(null) } }
    );

    const delivered = MockFactory.createWorld();
    act(() => {
      useGameStore.getState().onWorldUpdated?.(delivered);
    });
    act(() => {
      captured.forEach((cb) => cb());
    });

    // The provider re-renders with some OTHER world object (e.g. a newer
    // UI-side mutation won the race) — the delivered world never landed.
    const impostor = MockFactory.createWorld();
    rerender({ state: makeState(impostor) });

    expect(
      pendingFacet(),
      "facet must not clear for a world object the worker never delivered"
    ).toBe(true);
  });

  it("a stale worker world is dropped without leaving the facet armed", () => {
    const captured: Array<() => void> = [];
    const capturingTransition = (cb: () => void) => {
      captured.push(cb);
    };
    const dispatch = vi.fn();

    // uiWorldRevision 5 with sentRevision 0 → the worker world is stale.
    // A tick is in flight so the LOAD_WORLD sync effect defers — otherwise it
    // would push on mount, advance sentRevision, and close the staleness
    // window before the worker world arrives (the real V22-01 mid-tick shape).
    act(() => {
      useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });
    });
    renderHook(
      ({ state }: { state: GameState }) => useWorkerSync(state, dispatch, capturingTransition, false),
      { initialProps: { state: makeState(MockFactory.createWorld(), 5) } }
    );

    const staleWorld = MockFactory.createWorld();
    act(() => {
      useGameStore.getState().onWorldUpdated?.(staleWorld);
    });

    expect(captured.length, "stale worlds must never be committed").toBe(0);
    expect(pendingFacet(), "the drop path must disarm the facet").toBe(false);
    expect(useGameStore.getState().worldSync.statuses).toContain("conflict");
  });
});
