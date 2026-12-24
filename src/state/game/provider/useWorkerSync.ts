/**
 * useWorkerSync.ts
 *
 * Worker lifecycle + world-sync effects for GameProvider: worker init,
 * world-update subscription, autosave side-effect, debug exposure, and
 * the uiWorldRevision → worker LOAD_WORLD sync. Also builds the weekly
 * digest fallback when the store lacks one.
 */

import { useMemo, useEffect, useRef } from "react";
import { error as logError } from "@/engine/utils/Logger";
import type { WorldState } from "@/engine/types/world";
import { autosaveWithSignal } from "@/state/game/gameHelpers";
import { buildWeeklyDigest } from "@/presenters/uiDigest";
import type { GameState } from "@/state/game/gameTypes";
import * as actions from "@/state/game/gameActions";
import { useGameStore } from "@/state/stores/gameStore";
import { requiredWorldSyncActions, type WorldSyncSnapshot } from "@/state/game/worldSyncMachine";


/**
 * V22-01/WS3-04 world-update handler: a WORLD_UPDATED posted while an
 * unsynced UI revision is outstanding (uiRev > sentRevision) was computed off
 * the pre-mutation copy — applying it would silently revert the newer world
 * (e.g. a mid-tick save load whose LOAD_WORLD is deferred on pendingTick).
 * Drop it; the deferred sync re-pushes the real world once the tick clears.
 * Otherwise the delivered object is tracked in pendingWorkerWorldRef and
 * committed through a transition; workerWorldApplied fires only when that
 * exact object reference lands in state.world (see the disarm effect).
 */
function createWorldUpdateHandler(opts: {
  uiRevRef: { current: number };
  pendingWorkerWorldRef: { current: WorldState | null };
  applySyncEvent: (event: import("@/state/game/worldSyncMachine").WorldSyncEvent) => void;
  startTransition: (cb: () => void) => void;
  dispatch: React.Dispatch<import("@/state/game/gameTypes").GameAction>;
}) {
  const { uiRevRef, pendingWorkerWorldRef, applySyncEvent, startTransition, dispatch } = opts;
  return (world: WorldState) => {
    applySyncEvent({ type: "workerWorldReceived" });
    if (uiRevRef.current > useGameStore.getState().worldSync.sentRevision) {
      pendingWorkerWorldRef.current = null;
      applySyncEvent({ type: "staleWorkerWorldDropped" });
      return;
    }
    pendingWorkerWorldRef.current = world;
    startTransition(() => dispatch(actions.updateWorld(world)));
  };
}

/**
 * V18: queued day-tick drain. advanceDay/advanceOneDay register a
 * queuedTick intent instead of posting TICK_DAY directly (V18 worker-sync
 * race — the tick's own pendingTick flag deferred the LOAD_WORLD sync, so
 * the worker ticked its stale pre-bout world). The tick may only fire once
 * every outstanding uiWorldRevision bump has been synced — the LOAD_WORLD
 * effect in useWorkerSync runs earlier in the same effect pass and updates
 * lastSyncedUiRevision — and no tick is in flight. Worker FIFO then
 * guarantees LOAD_WORLD lands before TICK_DAY.
 *
 * isPending gate: simulateAllBouts wraps its dispatch in startTransition,
 * so the uiWorldRevision bump commits in a LATER render than the queuedTick
 * flag set by a same-action advanceDay — the rev gate alone can't see the
 * uncommitted mutation. Holding the drain until the transition settles
 * covers that window; a no-op transition still clears isPending, so the
 * flag can never starve the queue.
 * The drain is now a pure read of machine truth: tickRequested is dispatched
 * at the origin (useFlowActions' queueTick), tickStarted synchronously inside
 * sendCommand when TICK_DAY actually posts — which also clears the machine's
 * tickQueued facet, so no flag needs manual clearing and a dropped post
 * simply leaves the intent queued for the next state change.
 */
function useTickDrain(
  worldSync: WorldSyncSnapshot,
  isPending: boolean,
  sendCommand: (command: import("@/engine/worker/types").EngineCommand) => boolean
): void {
  useEffect(() => {
    if (!worldSync.tickQueued) return;
    const action = requiredWorldSyncActions(useGameStore.getState().worldSync, {
      transitionPending: isPending,
    });
    if (!action.startTick) return;
    sendCommand({ type: "TICK_DAY" });
    // Deps exclude state.uiWorldRevision: revision bumps reach this drain
    // through the machine (the LOAD_WORLD effect dispatches uiRevision
    // earlier in the same pass) — a direct rev dep is a redundant trigger.
  }, [worldSync, isPending, sendCommand]);
}

export function useWorkerSync(
  state: GameState,
  dispatch: React.Dispatch<import("@/state/game/gameTypes").GameAction>,
  startTransition: (cb: () => void) => void,
  isPending: boolean
) {
  const sendCommand = useGameStore((s) => s.sendCommand);
  const initWorker = useGameStore((s) => s.initWorker);
  const setOnWorldUpdated = useGameStore((s) => s.setOnWorldUpdated);

  // Latest UI-side world revision — the onWorldUpdated callback (registered
  // once at mount) reads it through a ref so it always sees the current
  // render's revision, not the one captured at registration.
  const uiRevRef = useRef(0);
  useEffect(() => {
    uiRevRef.current = state.uiWorldRevision ?? 0;
  });
  // The synchronization machine lives in gameStore (Wave 4 / ADR-005) — this
  // hook forwards UI-side events and performs the actions the machine requires,
  // but never owns sync state. getState() reads inside callbacks always see the
  // current task's truth, closing the render-gap the old ref-machine had.
  const applySyncEvent = useGameStore((s) => s.dispatchSyncEvent);

  // Build digest outside the reducer (selector pattern) — pure, memoized.
  // The worker already builds the digest via buildWeeklyDigest — we only
  // rebuild locally if the store doesn't have one yet (e.g. main-thread
  // actions like SIMULATE_BOUT that don't go through the worker).
  const storeDigest = useGameStore((s) => s.digest);
  const digest = useMemo(() => {
    if (storeDigest) return storeDigest;
    if (!state.world) return null;
    try {
      return buildWeeklyDigest(state.world);
    } catch (err) {
      logError("Error building weekly digest", "GameContext", err);
      return null;
    }
  }, [storeDigest, state.world]);

  // The world object the worker most recently delivered but which has not
  // yet committed into the React tree. workerWorldApplied is dispatched only
  // when state.world IS this object — before that, the machine's
  // workerUpdatePending facet must stay armed so LOAD_WORLD pushes and tick
  // drains genuinely wait for the commit (previously the applied event fired
  // in the same callback that scheduled the transition, so the facet never
  // represented reality and the gate never gated anything).
  const pendingWorkerWorldRef = useRef<WorldState | null>(null);

  // Initialize worker once on mount and wire world-update sync
  useEffect(() => {
    initWorker();
    setOnWorldUpdated(
      createWorldUpdateHandler({ uiRevRef, pendingWorkerWorldRef, applySyncEvent, startTransition, dispatch })
    );
  }, [initWorker, setOnWorldUpdated, dispatch, startTransition, applySyncEvent]);

  // Disarm workerUpdatePending only when the delivered object actually
  // commits (reference equality — the structured-clone object passes through
  // the reducer unchanged). If a newer UI revision supersedes the delivery
  // before it lands, the conflict machinery owns resync and the pending
  // delivery no longer matters, so the facet clears as well.
  useEffect(() => {
    const pending = pendingWorkerWorldRef.current;
    if (!pending) return;
    const machine = useGameStore.getState().worldSync;
    if (state.world === pending || (state.uiWorldRevision ?? 0) > machine.sentRevision) {
      pendingWorkerWorldRef.current = null;
      applySyncEvent({ type: "workerWorldApplied" });
    }
  }, [state.world, state.uiWorldRevision, applySyncEvent]);

  // B4.1.2: Autosave as a side-effect of world changes, not inside the reducer.
  // This preserves reducer purity. The effect debounces via the world reference.
  useEffect(() => {
    if (state.world) {
      try {
        autosaveWithSignal(state.world);
      } catch {
        /* silent */
      }
    }
  }, [state.world]);

  // Expose the live world for E2E/debug inspection. Zero-cost (a reference,
  // not a copy) and lets tests poll world state without depending on
  // localStorage quota or save timing.
  useEffect(() => {
    (window as { __BASHO_WORLD__?: unknown }).__BASHO_WORLD__ = state.world;
    (window as { __BASHO_STORE__?: unknown }).__BASHO_STORE__ = useGameStore;
  }, [state.world]);

  // No mirror effects: tick lifecycle, pause, and sync acknowledgement are
  // event-sourced at their origin (sendCommand posts, worker message handler)
  // directly into the store-owned machine — there is nothing to mirror.
  const worldSync = useGameStore((s) => s.worldSync);

  // V5-B09: the interactive basho path (SIMULATE_BOUT / SIMULATE_ALL_BOUTS /
  // SET_BOUT_TACTIC / END_BASHO) still resolves on the main thread for
  // synchronous match animation. Those slice cases bump state.uiWorldRevision;
  // this effect pushes the resulting world to the worker via LOAD_WORLD so the
  // worker's authoritative copy can't go stale and re-resolve the day without
  // player tactics on the next TICK_DAY.
  // Gated on pendingTick: sendCommand drops commands mid-tick, so we wait for
  // the flag to clear and re-run rather than silently losing the sync.
  useEffect(() => {
    const rev = state.uiWorldRevision ?? 0;
    applySyncEvent({ type: "uiRevision", revision: rev });
    // Split-read, deliberate: revisions come from the post-dispatch machine
    // (uiRevision above may have advanced localRevision in-pass), while the
    // busy gate reads the subscription — never mutated in-effect, staleness
    // self-corrects next pass, and the genuine read keeps the dep honest (the
    // effect must refire when busy clears or queued syncs stall).
    const machine = useGameStore.getState().worldSync;
    const action = requiredWorldSyncActions(machine);
    if (!state.world || worldSync.workerBusy || action.sendLoadWorldRevision !== rev) return;
    const accepted = sendCommand({ type: "LOAD_WORLD", world: state.world, clientRevision: rev });
    if (accepted) applySyncEvent({ type: "syncStarted", revision: rev });
  }, [state.world, state.uiWorldRevision, worldSync, sendCommand, applySyncEvent]);

  // Hook composition preserves effect ordering — this drain still runs after
  // the LOAD_WORLD effect above in the same pass, which the V18 race
  // prevention documented inside useTickDrain depends on.
  useTickDrain(worldSync, isPending, sendCommand);

  return { digest };
}
