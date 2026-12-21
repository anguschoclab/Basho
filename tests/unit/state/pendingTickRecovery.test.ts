/**
 * V21-03 (P0) — pendingTick must recover when the worker has no world.
 *
 * The store sets `pendingTick` synchronously inside sendCommand; it is only
 * cleared by a worker event (WORLD_UPDATED clearsPendingTick / TICK_COMPLETED
 * / ERROR). When `rt.world === null` the worker's tick handlers silently
 * no-op → the flag stays forever and every later command is dropped: session
 * soft-lock. The worker already posts `READY { worldExists }` for exactly
 * this, but the READY case ignores it.
 *
 * Pins:
 *  1. READY {worldExists:false} clears pendingTick.
 *  2. TICK_COMPLETED without a digest clears pendingTick AND preserves the
 *     existing digest (worker can't emit a digest for a null world).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useGameStore } from "@/state/stores/gameStore";
import { createWorldSyncState, toWorldSyncSnapshot } from "@/state/game/worldSyncMachine";
import type { WorkerEvent } from "@/engine/worker/types";
import { WORKER_PROTOCOL_VERSION } from "@/engine/worker/types";
import type { UIDigest } from "@/engine/worker/digestProjections";

interface FakeWorker {
  postMessage: ReturnType<typeof vi.fn>;
  onmessage: ((e: MessageEvent<WorkerEvent>) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
  onmessageerror: ((e: MessageEvent) => void) | null;
}

let instances: FakeWorker[] = [];

class StubWorker implements FakeWorker {
  postMessage = vi.fn();
  onmessage: ((e: MessageEvent<WorkerEvent>) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  onmessageerror: ((e: MessageEvent) => void) | null = null;
  constructor() {
    instances.push(this);
  }
}

function startWorker(): FakeWorker {
  // sendCommand lazily inits the worker when none exists.
  useGameStore.getState().sendCommand({ type: "TICK_DAY" });
  const w = instances[instances.length - 1];
  expect(typeof w, "sendCommand should have spun up the fake worker").toBe("object");
  return w;
}

function postToStore(w: FakeWorker, data: WorkerEvent): void {
  w.onmessage!({ data } as MessageEvent<WorkerEvent>);
}

describe("worker protocol handshake", () => {
  beforeEach(() => {
    instances = [];
    vi.stubGlobal("Worker", StubWorker);
    useGameStore.setState({
      worker: null,
      worldSync: toWorldSyncSnapshot(createWorldSyncState()),
      isSimulating: false,
      digest: null,
      digestRevision: 0,
      error: null,
      commandRejected: null,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    useGameStore.setState({ worker: null });
  });

  it("a matching protocolVersion leaves the session usable", () => {
    const w = startWorker();
    postToStore(w, {
      type: "READY",
      worldExists: true,
      protocolVersion: WORKER_PROTOCOL_VERSION,
    } as WorkerEvent);
    expect(useGameStore.getState().error).toBeNull();
  });

  it("a mismatched protocolVersion surfaces an error instead of silently desynchronizing", () => {
    const w = startWorker();
    postToStore(w, { type: "READY", worldExists: true, protocolVersion: -999 } as WorkerEvent);
    expect(useGameStore.getState().error).toMatch(/protocol/i);
  });

  it("COMMAND_RESULT rejected surfaces through the commandRejected channel", () => {
    const w = startWorker();
    postToStore(w, {
      type: "COMMAND_RESULT",
      commandType: "ACCEPT_EXHIBITION",
      status: "rejected",
      reason: "invitation not found",
    } as WorkerEvent);
    expect(useGameStore.getState().commandRejected).toContain("ACCEPT_EXHIBITION");
    expect(useGameStore.getState().commandRejected).toContain("invitation not found");
  });

  it("COMMAND_RESULT applied does not surface a rejection", () => {
    const w = startWorker();
    useGameStore.setState({ commandRejected: null });
    postToStore(w, {
      type: "COMMAND_RESULT",
      commandType: "BOOKMARK_ENTITY",
      status: "applied",
    } as WorkerEvent);
    expect(useGameStore.getState().commandRejected).toBeNull();
  });
});

describe("V21-03 — pendingTick recovery on null-world worker", () => {
  beforeEach(() => {
    instances = [];
    vi.stubGlobal("Worker", StubWorker);
    useGameStore.setState({
      worker: null,
      worldSync: toWorldSyncSnapshot(createWorldSyncState()),
      isSimulating: false,
      digest: null,
      digestRevision: 0,
      error: null,
      commandRejected: null,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    useGameStore.setState({ worker: null });
  });

  it("READY {worldExists:false} clears a pending tick instead of leaving the session locked", () => {
    const w = startWorker();
    expect(useGameStore.getState().worldSync.workerBusy).toBe(true); // TICK_DAY armed it

    postToStore(w, {
      type: "READY",
      worldExists: false,
      protocolVersion: WORKER_PROTOCOL_VERSION,
    } as WorkerEvent);

    expect(useGameStore.getState().worldSync.workerBusy).toBe(false);
  });

  it("READY {worldExists:true} leaves pendingTick alone (normal boot doesn't clobber an in-flight tick)", () => {
    const w = startWorker();
    expect(useGameStore.getState().worldSync.workerBusy).toBe(true);

    postToStore(w, {
      type: "READY",
      worldExists: true,
      protocolVersion: WORKER_PROTOCOL_VERSION,
    } as WorkerEvent);

    expect(useGameStore.getState().worldSync.workerBusy).toBe(true);
  });

  it("TICK_COMPLETED without a digest clears pendingTick and preserves the existing digest", () => {
    const w = startWorker();
    const priorDigest: UIDigest = {
      time: { label: "2026 W1" },
      headline: "keep me",
      counts: { trainingEvents: 0, injuries: 0, recoveries: 0, economy: 0, scouting: 0 },
      sections: [],
    };
    useGameStore.setState({ digest: priorDigest, isSimulating: true });
    useGameStore.getState().dispatchSyncEvent({ type: "tickStarted" });

    postToStore(w, { type: "TICK_COMPLETED" } as WorkerEvent);

    expect(useGameStore.getState().worldSync.workerBusy).toBe(false);
    expect(useGameStore.getState().isSimulating).toBe(false);
    // The null-world completion carries no digest — the store must keep the
    // last good one instead of writing undefined over it.
    expect(useGameStore.getState().digest).toBe(priorDigest);
  });
});
