/**
 * Explicit UI↔worker world synchronization machine.
 *
 * The interactive basho adapter may temporarily mutate the UI copy, while the
 * worker remains the canonical owner for commands and ticking. This module
 * makes the synchronization facets explicit instead of encoding them in an
 * emergent combination of refs and booleans. Facets are intentionally
 * orthogonal: a dirty sync can coexist with tickInFlight, and pause is a
 * facet of the worker activity rather than a separate ownership mode.
 */

export type WorldSyncStatus =
  | "clean"
  | "localDirty"
  | "syncQueued"
  | "syncInFlight"
  | "workerDirty"
  | "tickInFlight"
  | "conflict"
  | "paused";

export interface WorldSyncState {
  /** Latest UI-authored world revision observed by the provider. */
  localRevision: number;
  /** Latest UI revision ordered into the worker command queue. Worker FIFO makes
   *  this sufficient ordering for a subsequent TICK_DAY even before the ack. */
  sentRevision: number;
  /** Latest LOAD_WORLD revision explicitly acknowledged by the worker. */
  acknowledgedRevision: number;
  /** Revision whose LOAD_WORLD command has been posted but not acknowledged. */
  syncInFlightRevision: number | null;
  /** Whether a pendingTick-setting command is executing in the worker. */
  workerBusy: boolean;
  /** User intent to tick once synchronization/activity gates allow it. */
  tickQueued: boolean;
  /** A worker world update has arrived but not yet been applied by React. */
  workerUpdatePending: boolean;
  /** Simulation pause control — meaningful only while workerBusy. */
  simPaused: boolean;
  /** A stale worker output was discarded; cleared when replacement sync acks. */
  conflictActive: boolean;
}

export interface WorldSyncSnapshot extends WorldSyncState {
  statuses: WorldSyncStatus[];
}

export type WorldSyncEvent =
  | { type: "uiRevision"; revision: number }
  | { type: "syncStarted"; revision: number }
  | { type: "syncAcknowledged"; revision: number }
  | { type: "tickRequested" }
  | { type: "tickStarted" }
  | { type: "tickCompleted" }
  | { type: "workerWorldReceived" }
  | { type: "workerWorldApplied" }
  | { type: "staleWorkerWorldDropped" }
  | { type: "simPauseChanged"; paused: boolean };

export interface WorldSyncActions {
  /** Revision whose world must be posted as LOAD_WORLD. */
  sendLoadWorldRevision?: number;
  /** Queued TICK_DAY may now be posted; worker FIFO preserves LOAD→TICK order. */
  startTick?: boolean;
}

export function createWorldSyncState(): WorldSyncState {
  return {
    localRevision: 0,
    sentRevision: 0,
    acknowledgedRevision: 0,
    syncInFlightRevision: null,
    workerBusy: false,
    tickQueued: false,
    workerUpdatePending: false,
    simPaused: false,
    conflictActive: false,
  };
}

export function reduceWorldSync(state: WorldSyncState, event: WorldSyncEvent): WorldSyncState {
  switch (event.type) {
    case "uiRevision":
      return { ...state, localRevision: Math.max(state.localRevision, event.revision) };
    case "syncStarted":
      return {
        ...state,
        sentRevision: Math.max(state.sentRevision, event.revision),
        syncInFlightRevision: event.revision,
      };
    case "syncAcknowledged": {
      const matchesInFlight = state.syncInFlightRevision === event.revision;
      return {
        ...state,
        acknowledgedRevision: Math.max(state.acknowledgedRevision, event.revision),
        syncInFlightRevision: matchesInFlight ? null : state.syncInFlightRevision,
        conflictActive: matchesInFlight ? false : state.conflictActive,
      };
    }
    case "tickRequested":
      return { ...state, tickQueued: true };
    case "tickStarted":
      return { ...state, workerBusy: true, tickQueued: false };
    case "tickCompleted":
      return { ...state, workerBusy: false, simPaused: false };
    case "workerWorldReceived":
      return { ...state, workerUpdatePending: true };
    case "workerWorldApplied":
      return { ...state, workerUpdatePending: false };
    case "staleWorkerWorldDropped":
      return { ...state, workerUpdatePending: false, conflictActive: true };
    case "simPauseChanged":
      return { ...state, simPaused: event.paused };
  }
}

/** Derived synchronization facets. Multiple facets can be true at once. */
export function deriveWorldSyncStatuses(state: WorldSyncState): WorldSyncStatus[] {
  const statuses: WorldSyncStatus[] = [];
  const dirty = state.localRevision > state.sentRevision;
  if (dirty) statuses.push(state.workerBusy ? "syncQueued" : "localDirty");
  if (state.syncInFlightRevision !== null) statuses.push("syncInFlight");
  if (state.workerBusy) statuses.push("tickInFlight");
  if (state.simPaused) statuses.push("paused");
  if (state.workerUpdatePending) statuses.push("workerDirty");
  if (state.conflictActive) statuses.push("conflict");
  return statuses.length > 0 ? statuses : ["clean"];
}

/**
 * Actions the provider must perform for the current machine state.
 * `transitionPending` models React's async render commit window: a mutation
 * dispatched inside startTransition may not yet have produced its revision.
 */
export function requiredWorldSyncActions(
  state: WorldSyncState,
  opts: { transitionPending?: boolean } = {}
): WorldSyncActions {
  const dirty = state.localRevision > state.sentRevision;
  if (dirty && !state.workerBusy) {
    return { sendLoadWorldRevision: state.localRevision };
  }
  if (
    state.tickQueued &&
    !state.workerBusy &&
    !dirty &&
    !opts.transitionPending &&
    state.workerUpdatePending === false
  ) {
    return { startTick: true };
  }
  return {};
}

export function toWorldSyncSnapshot(state: WorldSyncState): WorldSyncSnapshot {
  return { ...state, statuses: deriveWorldSyncStatuses(state) };
}

export function sameWorldSyncState(a: WorldSyncState, b: WorldSyncState): boolean {
  return (
    a.localRevision === b.localRevision &&
    a.sentRevision === b.sentRevision &&
    a.acknowledgedRevision === b.acknowledgedRevision &&
    a.syncInFlightRevision === b.syncInFlightRevision &&
    a.workerBusy === b.workerBusy &&
    a.tickQueued === b.tickQueued &&
    a.workerUpdatePending === b.workerUpdatePending &&
    a.simPaused === b.simPaused &&
    a.conflictActive === b.conflictActive
  );
}
