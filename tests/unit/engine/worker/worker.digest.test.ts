import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import type { EngineCommand, WorkerEvent } from "@/engine/worker/types";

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
});

vi.mock("@/engine/worker/digestProjections", () => ({
  buildWeeklyDigest: vi.fn((world) => ({
    mockDigest: true,
    worldSeed: world?.seed,
  })),
}));

vi.mock("@/engine/generation/WorldFactory", () => ({
  generateInitialWorld: vi.fn((seed) => MockFactory.createWorld({ seed })),
}));

vi.mock("@/engine/tick/tickOrchestrator", () => ({
  tickOrchestrator: vi.fn((world) => ({ ...world, ticked: true })),
  advanceDaysFastOrchestrator: vi.fn((world, days) => ({
    ...world,
    ticked: true,
    daysAdvanced: days,
  })),
}));

await import("@/engine/worker/engine.worker");

/**
 * P4.9: Worker digest emission tests.
 * Verifies that TICK_DAY and TICK_MULTIPLE_DAYS emit
 * the correct number of TICK_COMPLETED / WORLD_UPDATED messages.
 */

async function sendCommand(cmd: EngineCommand) {
  const event = { data: cmd } as MessageEvent<EngineCommand>;
  // The handler is async (it awaits the BardEngine domain preload before
  // dispatch) — callers must await completion or messages lag assertions.
  await (mockGlobal.onmessage as (e: MessageEvent<EngineCommand>) => Promise<void>)!(event);
}

function getMessagesOfType(type: string): any[] {
  return mockPostMessage.mock.calls.map((call) => call[0]).filter((msg: any) => msg.type === type);
}

describe("P2.2: Worker digest emission", () => {
  beforeEach(() => {
    mockPostMessage.mockClear();
  });

  it("TICK_DAY emits exactly 1 TICK_COMPLETED", async () => {
    await sendCommand({ type: "START_WORLD", seed: "test-digest", playerHeyaId: "h1" });
    mockPostMessage.mockClear();

    await sendCommand({ type: "TICK_DAY" });

    const tickCompleted = getMessagesOfType("TICK_COMPLETED");
    expect(tickCompleted.length).toBe(1);
  });

  it("TICK_MULTIPLE_DAYS emits 1 TICK_COMPLETED (not per-day)", async () => {
    await sendCommand({ type: "START_WORLD", seed: "test-digest2", playerHeyaId: "h1" });
    mockPostMessage.mockClear();

    await sendCommand({ type: "TICK_MULTIPLE_DAYS", days: 3 });

    const tickCompleted = getMessagesOfType("TICK_COMPLETED");
    expect(tickCompleted.length).toBe(1);
  });
});
