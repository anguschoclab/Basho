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
import {
  createWorldSyncState,
  reduceWorldSync,
  requiredWorldSyncActions,
  sameWorldSyncState,
  toWorldSyncSnapshot,
  type WorldSyncEvent,
} from "@/state/game/worldSyncMachine";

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
  // Explicit synchronization machine — the reducer/provider effects mutate
  // only this serializable state rather than coordinating through emergent
  // combinations of refs and booleans.
  const syncMachineRef = useRef(createWorldSyncState());
  const applySyncEvent = (event: WorldSyncEvent) => {
    const next = reduceWorldSync(syncMachineRef.current, event);
    if (sameWorldSyncState(syncMachineRef.current, next)) return;
    syncMachineRef.current = next;
    useGameStore.setState({ worldSync: toWorldSyncSnapshot(next) });
  };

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
      if (uiRevRef.current > syncMachineRef.current.sentRevision) {
        applySyncEvent({ type: "staleWorkerWorldDropped" });
        return;
      }
      applySyncEvent({ type: "workerWorldApplied" });
      startTransition(() => dispatch(actions.updateWorld(world)));
    });
  }, [initWorker, setOnWorldUpdated, dispatch, startTransition]);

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

  // Mirror worker activity/pause/acknowledgement into the machine. These are
  // events, not derived React state, so the one-time world-update callback can
  // inspect the same synchronization facts as the effects below.
  const simPaused = useGameStore((s) => s.simPaused);
  const lastSyncAckRevision = useGameStore((s) => s.lastSyncAckRevision);
  const pendingTick = useGameStore((s) => s.pendingTick);
  useEffect(() => {
    applySyncEvent({ type: pendingTick ? "tickStarted" : "tickCompleted" });
  }, [pendingTick]);
  useEffect(() => {
    applySyncEvent({ type: "simPauseChanged", paused: simPaused });
  }, [simPaused]);
  useEffect(() => {
    if (lastSyncAckRevision > 0) {
      applySyncEvent({ type: "syncAcknowledged", revision: lastSyncAckRevision });
    }
  }, [lastSyncAckRevision]);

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
    const action = requiredWorldSyncActions(syncMachineRef.current);
    if (!state.world || pendingTick || action.sendLoadWorldRevision !== rev) return;
    const accepted = sendCommand({ type: "LOAD_WORLD", world: state.world, clientRevision: rev });
    if (accepted) applySyncEvent({ type: "syncStarted", revision: rev });
  }, [state.world, state.uiWorldRevision, pendingTick, sendCommand]);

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
  const queuedTick = useGameStore((s) => s.queuedTick);
  useEffect(() => {
    if (!queuedTick) return;
    applySyncEvent({ type: "tickRequested" });
    const action = requiredWorldSyncActions(syncMachineRef.current, {
      transitionPending: isPending,
    });
    if (pendingTick || !action.startTick) return;
    useGameStore.setState({ queuedTick: false });
    applySyncEvent({ type: "tickStarted" });
    sendCommand({ type: "TICK_DAY" });
  }, [queuedTick, pendingTick, isPending, state.uiWorldRevision, sendCommand]);

  return { digest };
}
