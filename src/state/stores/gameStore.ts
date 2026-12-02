/**
 * gameStore.ts
 * ============
 * Zustand store for Basho Engine Phase 2.
 * Manages the Web Worker lifecycle and the UI-visible state (UIDigest).
 */

import { create } from "zustand";
import type { UIDigest } from "@/presenters/uiDigest";
import type { WorldState } from "@/engine/types/world";
import type { EngineCommand, WorkerEvent } from "@/engine/worker/types";
import { WORKER_PROTOCOL_VERSION } from "@/engine/worker/types";
import { warn } from "@/engine/utils/Logger";
import {
  createWorldSyncState,
  toWorldSyncSnapshot,
  type WorldSyncSnapshot,
} from "@/state/game/worldSyncMachine";

/**
 * Represents the state and actions available in the global Game Store.
 */
interface GameStoreState {
  /** The UI-visible summary of the game state. */
  digest: UIDigest | null;
  /** Monotonic revision counter — increments only when the worker builds a new digest. */
  digestRevision: number;
  /** Last world state received from the worker after long-running simulations. */
  workerWorld: WorldState | null;
  /** Monotonic version counter for state synchronization. */
  worldVersion: number;
  /** Lock flag to prevent concurrent tick commands. */
  pendingTick: boolean;
  /**
   * Queued day-tick intent (V18). advanceDay/advanceOneDay set this flag
   * instead of posting TICK_DAY directly; useWorkerSync drains it only
   * after any same-action main-thread world mutation has been pushed to
   * the worker via LOAD_WORLD and no tick is in flight. Worker FIFO then
   * guarantees LOAD_WORLD lands before TICK_DAY.
   */
  queuedTick: boolean;
  /** Whether the engine is currently busy with a simulation. */
  isSimulating: boolean;
  /** Whether a running multi-day simulation is paused. */
  simPaused: boolean;
  /** Current simulation progress details. */
  progress: { message: string; current: number; total: number } | null;
  /** Error message if a simulation fails. */
  error: string | null;
  /** User-visible notice for the most recently dropped command (mid-tick). */
  commandRejected: string | null;
  /** Most recent per-phase tick timing trace emitted by the worker. */
  lastPerfTrace: Array<{ phaseName: string; durationMs: number; impactSize?: number }> | null;
  /** Latest revisioned LOAD_WORLD acknowledgement emitted by the worker. */
  lastSyncAckRevision: number;
  /** Serializable UI↔worker synchronization snapshot for diagnostics and tests. */
  worldSync: WorldSyncSnapshot;
  /** Whether to show the onboarding tour. */
  showTour: boolean;
  /** Reason for dismissing the tour (e.g., 'completed', 'skipped'). */
  dismissedTourReason: string | null;

  /** Reference to the engine background worker. */
  worker: Worker | null;

  /**
   * Optional callback invoked when the worker emits WORLD_UPDATED.
   * Used to sync the main-thread world after worker-driven simulation completes.
   */
  onWorldUpdated: ((world: WorldState) => void) | null;

  // Actions
  /** Initializes the engine background worker. */
  initWorker: () => void;
  /**
   * Sends a command to the background worker.
   * @returns false when the command was dropped (tick in progress) so
   *          callers can abort their own state changes and/or surface it.
   */
  sendCommand: (command: EngineCommand) => boolean;
  /** Sets the UI digest. */
  setDigest: (digest: UIDigest) => void;
  /** Toggles the simulation state. */
  setSimulating: (isSimulating: boolean) => void;
  /** Updates simulation progress. */
  setProgress: (progress: { message: string; current: number; total: number } | null) => void;
  /** Sets the error state. */
  setError: (error: string | null) => void;
  /** Sets the world updated callback. */
  setOnWorldUpdated: (cb: ((world: WorldState) => void) | null) => void;
  /** Dismisses the onboarding tour. */
  dismissTour: (reason: string) => void;
  /** Checks if the onboarding tour should be triggered based on world state. */
  checkTourTrigger: (world: WorldState) => void;
}

type StoreSet = (partial: Partial<GameStoreState>) => void;
type StoreGet = () => GameStoreState;

function initWorker(get: StoreGet, set: StoreSet) {
  if (get().worker) return;

  // Vite-native worker initialization
  const worker = new Worker(new URL("../../engine/worker/engine.worker.ts", import.meta.url), {
    type: "module",
  });

  // A catastrophic worker failure (uncaught exception, module load error)
  // never posts an ERROR event — without onerror, pendingTick stays true
  // forever and every subsequent command is silently dropped.
  const onWorkerFailure = (message: string) =>
    set({
      error: message,
      isSimulating: false,
      pendingTick: false,
      progress: null,
    });
  worker.onerror = (event) => {
    onWorkerFailure(`Simulation worker crashed: ${event.message || "unknown error"}`);
  };
  worker.onmessageerror = () => {
    onWorkerFailure("Simulation worker returned an unreadable message");
  };

  worker.onmessage = (event: MessageEvent<WorkerEvent>) => {
    const data = event.data;

    switch (data.type) {
      case "READY":
        // Protocol gate: a stale/mismatched worker must never be allowed to
        // desynchronize silently — zero-backcompat means hard failure, not
        // tolerated legacy shapes.
        if (data.protocolVersion !== WORKER_PROTOCOL_VERSION) {
          set({
            error: `Worker protocol mismatch: expected v${WORKER_PROTOCOL_VERSION}, got v${data.protocolVersion}. Reload the application.`,
            pendingTick: false,
            isSimulating: false,
          });
          break;
        }
        // A world-less worker can never complete a tick — if a pending tick
        // was armed before READY landed (or the world failed to load), clear
        // it now rather than soft-locking (V21-03). A real world still lets
        // the tick's own completion do the clearing.
        if (!data.worldExists) set({ pendingTick: false });
        break;
      case "TICK_COMPLETED":
        set({
          // Null-world completions carry no digest — keep the last good one.
          digest: data.digest ?? get().digest,
          digestRevision: data.digestRevision ?? get().digestRevision + 1,
          isSimulating: false,
          simPaused: false,
          progress: null,
          pendingTick: false,
        });
        break;
      case "DIGEST_UPDATED":
        set({
          digest: data.digest,
          digestRevision: data.digestRevision ?? get().digestRevision + 1,
        });
        break;
      case "WORLD_UPDATED":
        set({
          workerWorld: data.world,
          worldVersion: data.version ?? get().worldVersion + 1,
          // Only a sync posted inside a tick command's execution completes the
          // pending window — a queued non-tick command's sync arriving while a
          // tick still runs must not open the drop-guard early.
          pendingTick: data.clearsPendingTick === true ? false : get().pendingTick,
        });
        get().onWorldUpdated?.(data.world);
        get().checkTourTrigger(data.world);
        break;
      case "PROGRESS":
        set({ progress: { message: data.message, current: data.current, total: data.total } });
        break;
      case "WORLD_SYNCED":
        set({ lastSyncAckRevision: data.clientRevision });
        break;
      case "COMMAND_RESULT":
        // Worker-side validation rejection — surface through the same channel
        // as main-thread drop-gate rejections so the UI renders one honest
        // notice regardless of which boundary refused the command.
        if (data.status === "rejected") {
          set({ commandRejected: `Command "${data.commandType}" rejected: ${data.reason}` });
        }
        break;
      case "ERROR":
        set({ error: data.message, isSimulating: false, pendingTick: false });
        break;
      case "PERF_TRACE":
        set({ lastPerfTrace: data.trace });
        break;
    }
  };

  set({ worker });
}

function sendCommand(get: StoreGet, set: StoreSet, command: EngineCommand): boolean {
  const { worker, pendingTick } = get();

  // B4.1.3: Reject ALL commands while a tick is in progress.
  // Previously only tick commands were blocked, but non-tick commands
  // (OFFER_CONTRACT, BUY_MYOSEKI, etc.) could interleave with async
  // TICK_MULTIPLE_DAYS loops via the worker's await yield point.
  // Exception: PAUSE_SIM/RESUME_SIM MUST pass through — they are the
  // mechanism by which a running multi-day loop is interrupted, and the
  // worker reads simPaused only at the loop top between day ticks.
  const isPauseControl = command.type === "PAUSE_SIM" || command.type === "RESUME_SIM";
  if (pendingTick && !isPauseControl) {
    const notice = `Command "${command.type}" dropped - tick in progress`;
    warn(notice, "Store");
    // Surface the drop so the UI can render it — a silent console.warn is
    // how the mid-tick LOAD_WORLD revert went unnoticed.
    set({ commandRejected: notice });
    return false;
  }

  if (!worker) {
    initWorker(get, set);
  }

  // Some commands imply simulation start
  if (command.type === "TICK_MULTIPLE_DAYS") {
    set({ isSimulating: true, error: null, pendingTick: true });
  } else if (command.type === "TICK_DAY") {
    set({ pendingTick: true });
  } else if (command.type === "PAUSE_SIM") {
    set({ simPaused: true });
  } else if (command.type === "RESUME_SIM") {
    set({ simPaused: false });
  } else if (command.type === "GO_ON_HOLIDAY") {
    // GO_ON_HOLIDAY advances the sim on the worker thread; serialize it so
    // repeated clicks can't interleave with the holiday advance loop.
    set({ isSimulating: true, error: null, pendingTick: true });
  }

  get().worker?.postMessage(command);
  return true;
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  digest: null,
  digestRevision: 0,
  workerWorld: null,
  worldVersion: 0,
  pendingTick: false,
  queuedTick: false,
  isSimulating: false,
  simPaused: false,
  progress: null,
  error: null,
  commandRejected: null,
  lastPerfTrace: null,
  lastSyncAckRevision: 0,
  worldSync: toWorldSyncSnapshot(createWorldSyncState()),
  showTour: false,
  dismissedTourReason: null,
  worker: null,
  onWorldUpdated: null,

  initWorker: () => initWorker(get, set),
  sendCommand: (command: EngineCommand) => sendCommand(get, set, command),

  setDigest: (digest) => set({ digest }),
  setSimulating: (isSimulating) => set({ isSimulating }),
  setProgress: (progress) => set({ progress }),
  setError: (error) => set({ error }),
  setOnWorldUpdated: (cb) => set({ onWorldUpdated: cb }),
  dismissTour: (reason: string) => {
    localStorage.setItem("sumo_tour_dismissed", "true");
    set({ showTour: false, dismissedTourReason: reason });
  },
  checkTourTrigger: (world: WorldState) => {
    if (localStorage.getItem("sumo_tour_dismissed")) return;
    if (get().dismissedTourReason) return;

    const step = world.tutorialState?.currentStep;
    const isInterim = world.cyclePhase === "interim";

    if (isInterim && step === "FIRST_BASHO_STARTED") {
      set({ showTour: true });
    }
  },
}));
