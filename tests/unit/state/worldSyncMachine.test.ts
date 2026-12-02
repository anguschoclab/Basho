import { describe, expect, it } from "vitest";
import {
  createWorldSyncState,
  deriveWorldSyncStatuses,
  reduceWorldSync,
  requiredWorldSyncActions,
  toWorldSyncSnapshot,
} from "@/state/game/worldSyncMachine";

describe("worldSyncMachine", () => {
  it("starts clean with no required actions", () => {
    const state = createWorldSyncState();
    expect(deriveWorldSyncStatuses(state)).toEqual(["clean"]);
    expect(requiredWorldSyncActions(state)).toEqual({});
  });

  it("a UI revision makes the worker sync localDirty and requires that revision", () => {
    const state = reduceWorldSync(createWorldSyncState(), { type: "uiRevision", revision: 3 });
    expect(deriveWorldSyncStatuses(state)).toContain("localDirty");
    expect(requiredWorldSyncActions(state)).toEqual({ sendLoadWorldRevision: 3 });
  });

  it("syncStarted records FIFO ordering while syncInFlight awaits acknowledgement", () => {
    let state = reduceWorldSync(createWorldSyncState(), { type: "uiRevision", revision: 3 });
    state = reduceWorldSync(state, { type: "syncStarted", revision: 3 });
    expect(deriveWorldSyncStatuses(state)).toContain("syncInFlight");
    expect(deriveWorldSyncStatuses(state)).not.toContain("localDirty");
    expect(requiredWorldSyncActions(state)).toEqual({});
  });

  it("a mutation during tickInFlight is explicitly syncQueued, not a hidden boolean combination", () => {
    let state = reduceWorldSync(createWorldSyncState(), { type: "tickStarted" });
    state = reduceWorldSync(state, { type: "uiRevision", revision: 4 });
    expect(deriveWorldSyncStatuses(state)).toEqual(
      expect.arrayContaining(["tickInFlight", "syncQueued"])
    );
    expect(requiredWorldSyncActions(state)).toEqual({});
  });

  it("tick completion unqueues the dirty revision for synchronization", () => {
    let state = reduceWorldSync(createWorldSyncState(), { type: "tickStarted" });
    state = reduceWorldSync(state, { type: "uiRevision", revision: 4 });
    state = reduceWorldSync(state, { type: "tickCompleted" });
    expect(deriveWorldSyncStatuses(state)).toContain("localDirty");
    expect(requiredWorldSyncActions(state)).toEqual({ sendLoadWorldRevision: 4 });
  });

  it("a queued tick may start only after the dirty revision has been ordered to the worker", () => {
    let state = reduceWorldSync(createWorldSyncState(), { type: "uiRevision", revision: 2 });
    state = reduceWorldSync(state, { type: "tickRequested" });
    expect(requiredWorldSyncActions(state)).toEqual({ sendLoadWorldRevision: 2 });
    state = reduceWorldSync(state, { type: "syncStarted", revision: 2 });
    expect(requiredWorldSyncActions(state)).toEqual({ startTick: true });
  });

  it("a stale worker-world drop enters conflict until the replacement sync is acknowledged", () => {
    let state = reduceWorldSync(createWorldSyncState(), { type: "uiRevision", revision: 8 });
    state = reduceWorldSync(state, { type: "staleWorkerWorldDropped" });
    expect(deriveWorldSyncStatuses(state)).toContain("conflict");
    state = reduceWorldSync(state, { type: "syncStarted", revision: 8 });
    state = reduceWorldSync(state, { type: "syncAcknowledged", revision: 8 });
    expect(deriveWorldSyncStatuses(state)).not.toContain("conflict");
  });

  it("worker world receipt is workerDirty until the UI applies it", () => {
    let state = reduceWorldSync(createWorldSyncState(), { type: "workerWorldReceived" });
    expect(deriveWorldSyncStatuses(state)).toContain("workerDirty");
    state = reduceWorldSync(state, { type: "workerWorldApplied" });
    expect(deriveWorldSyncStatuses(state)).toEqual(["clean"]);
  });

  it("publishes a serializable snapshot with derived statuses", () => {
    const state = reduceWorldSync(createWorldSyncState(), { type: "uiRevision", revision: 5 });
    expect(toWorldSyncSnapshot(state)).toEqual({
      ...state,
      statuses: ["localDirty"],
    });
  });

  it("pause is represented as an explicit paused facet of tickInFlight", () => {
    let state = reduceWorldSync(createWorldSyncState(), { type: "tickStarted" });
    state = reduceWorldSync(state, { type: "simPauseChanged", paused: true });
    expect(deriveWorldSyncStatuses(state)).toContain("paused");
    expect(deriveWorldSyncStatuses(state)).toContain("tickInFlight");
  });
});
