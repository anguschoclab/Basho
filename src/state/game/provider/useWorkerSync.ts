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
import { requiredWorldSyncActions } from "@/state/game/worldSyncMachine";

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
  uiRevRef.current = state.uiWorldRevision ?? 0;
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

  // Initialize worker once on mount and wire world-update sync
  useEffect(() => {
    initWorker();
    setOnWorldUpdated((world: WorldState) => {
      // V22-01/WS3-04: a WORLD_UPDATED posted while an unsynced UI revision
      // is outstanding (uiRev > lastSynced) was computed off the pre-mutation
      // copy — applying it would silently revert the newer world (e.g. a
      // mid-tick save load whose LOAD_WORLD is deferred on pendingTick).
      // Drop it; the deferred sync below re-pushes the real world once the
      // tick flag clears.
      applySyncEvent({ type: "workerWorldReceived" });
      if (uiRevRef.current > useGameStore.getState().worldSync.sentRevision) {
        applySyncEvent({ type: "staleWorkerWorldDropped" });
        return;
      }
      applySyncEvent({ type: "workerWorldApplied" });
      startTransition(() => dispatch(actions.updateWorld(world)));
    });
  }, [initWorker, setOnWorldUpdated, dispatch, startTransition, applySyncEvent]);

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
    // Read the post-dispatch machine, not the render-time subscription — the
    // uiRevision event above may have just advanced localRevision.
    const machine = useGameStore.getState().worldSync;
    const action = requiredWorldSyncActions(machine);
    if (!state.world || machine.workerBusy || action.sendLoadWorldRevision !== rev) return;
    const accepted = sendCommand({ type: "LOAD_WORLD", world: state.world, clientRevision: rev });
    if (accepted) applySyncEvent({ type: "syncStarted", revision: rev });
  }, [state.world, state.uiWorldRevision, worldSync, sendCommand, applySyncEvent]);

  // V18: queued day-tick drain. advanceDay/advanceOneDay register a
  // queuedTick intent instead of posting TICK_DAY directly (V18 worker-sync
  // race — the tick's own pendingTick flag deferred the LOAD_WORLD sync, so
  // the worker ticked its stale pre-bout world). The tick may only fire once
  // every outstanding uiWorldRevision bump has been synced — the LOAD_WORLD
  // effect above runs earlier in the same effect pass and updates
  // lastSyncedUiRevision — and no tick is in flight. Worker FIFO then
  // guarantees LOAD_WORLD lands before TICK_DAY.
  //
  // isPending gate: simulateAllBouts wraps its dispatch in startTransition,
  // so the uiWorldRevision bump commits in a LATER render than the queuedTick
  // flag set by a same-action advanceDay — the rev gate alone can't see the
  // uncommitted mutation. Holding the drain until the transition settles
  // covers that window; a no-op transition still clears isPending, so the
  // flag can never starve the queue.
  // The drain is now a pure read of machine truth: tickRequested is dispatched
  // at the origin (useFlowActions' queueTick), tickStarted synchronously inside
  // sendCommand when TICK_DAY actually posts — which also clears the machine's
  // tickQueued facet, so no flag needs manual clearing and a dropped post
  // simply leaves the intent queued for the next state change.
  useEffect(() => {
    if (!worldSync.tickQueued) return;
    const action = requiredWorldSyncActions(useGameStore.getState().worldSync, {
      transitionPending: isPending,
    });
    if (!action.startTick) return;
    sendCommand({ type: "TICK_DAY" });
  }, [worldSync, isPending, state.uiWorldRevision, sendCommand]);

  return { digest };
}
