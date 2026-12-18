/**
 * V21-03 (P0) worker half — pending-tick commands must post a completion
 * event even when `rt.world` is null.
 *
 * sendCommand sets `pendingTick` synchronously on the main thread; only a
 * worker event clears it (TICK_COMPLETED / WORLD_UPDATED[clearsPendingTick]
 * / ERROR). When the worker has no world the tick handlers silently no-op —
 * nothing is posted — so the flag stays set forever and every later command
 * is dropped: session soft-lock.
 *
 * Pin: with no LOAD_WORLD ever sent, TICK_DAY / TICK_MULTIPLE_DAYS /
 * GO_ON_HOLIDAY must each produce a TICK_COMPLETED post so the store can
 * unlatch pendingTick.
 */
import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";
import type { EngineCommand, WorkerEvent } from "@/engine/worker/types";

const originalSelf = globalThis.self;
const originalPostMessage = globalThis.postMessage;
const originalOnmessage = globalThis.onmessage;

const mockPostMessage = vi.fn();

interface MockWorkerGlobal {
  postMessage: (message: WorkerEvent) => void;
  onmessage: ((event: MessageEvent<EngineCommand>) => void) | null;
  self?: any;
}

const mockGlobal = globalThis as unknown as MockWorkerGlobal;
mockGlobal.postMessage = mockPostMessage;
mockGlobal.onmessage = null;
if (!mockGlobal.self) {
  mockGlobal.self = globalThis;
}

afterAll(() => {
  if (originalPostMessage === undefined) {
    delete (globalThis as { postMessage?: unknown }).postMessage;
  } else {
    mockGlobal.postMessage = originalPostMessage;
  }
  if (originalOnmessage === undefined) {
    delete (globalThis as { onmessage?: unknown }).onmessage;
  } else {
    mockGlobal.onmessage = originalOnmessage;
  }
  if (originalSelf === undefined) {
    delete (globalThis as { self?: unknown }).self;
  } else {
    mockGlobal.self = originalSelf;
  }
});

vi.mock("@/engine/worker/digestProjections", () => ({
  buildWeeklyDigest: vi.fn(() => ({ mockDigest: true })),
}));

vi.mock("@/engine/generation/WorldFactory", () => ({
  generateInitialWorld: vi.fn(() => {
    throw new Error("world generation not expected in this test");
  }),
}));

vi.mock("@/engine/tick/tickOrchestrator", () => ({
  tickOrchestrator: vi.fn((world) => world),
  advanceDaysFastOrchestrator: vi.fn((world) => world),
}));

await import("@/engine/worker/engine.worker");

const triggerMessage = async (data: EngineCommand) => {
  if (mockGlobal.onmessage) {
    await mockGlobal.onmessage({ data } as MessageEvent<EngineCommand>);
  }
};

describe("V21-03 — null-world worker must still close the pendingTick window", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    { type: "TICK_DAY" },
    { type: "TICK_MULTIPLE_DAYS", days: 3 },
    { type: "GO_ON_HOLIDAY", config: { target: "nextWeek" } },
  ] as const)(
    "$type posts TICK_COMPLETED when rt.world is null (so the store unlatches pendingTick)",
    async (command) => {
      // No LOAD_WORLD — rt.world stays null. Only the initial READY has posted.
      vi.clearAllMocks();

      await triggerMessage(command as unknown as EngineCommand);

      const completed = mockPostMessage.mock.calls.find(
        (c) => (c[0] as { type?: string })?.type === "TICK_COMPLETED"
      );
      expect(
        completed,
        `${command.type} with a null world must post TICK_COMPLETED or the main thread soft-locks`
      ).toBeDefined();
      // No world → no digest — the completion must not pretend one exists.
      expect((completed![0] as { digest?: unknown }).digest).toBeUndefined();
    }
  );
});
