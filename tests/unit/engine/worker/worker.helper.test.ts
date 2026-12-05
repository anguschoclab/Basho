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
    delete (globalThis as any).postMessage;
  } else {
    mockGlobal.postMessage = originalPostMessage;
  }
  if (originalOnmessage === undefined) {
    delete (globalThis as any).onmessage;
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

async function sendCommand(cmd: EngineCommand) {
  const event = { data: cmd } as MessageEvent<EngineCommand>;
  // The handler is async (it awaits the BardEngine domain preload before
  // dispatch) — callers must await completion or messages lag assertions.
  await (mockGlobal.onmessage as (e: MessageEvent<EngineCommand>) => Promise<void>)!(event);
}

function getMessagesOfType(type: string): any[] {
  return mockPostMessage.mock.calls.map((call) => call[0]).filter((msg: any) => msg.type === type);
}

/**
 * P4.16: Worker helper tests for syncAndDigest.
 * The syncAndDigest helper consolidates emitDigest() + syncWorld() calls.
 * After TICK_DAY, both TICK_COMPLETED (from emitDigest) and WORLD_UPDATED
 * (from syncWorld) should be emitted.
 */

describe("P3.3: syncAndDigest helper", () => {
  beforeEach(() => {
    mockPostMessage.mockClear();
  });

  it("TICK_DAY emits both TICK_COMPLETED and WORLD_UPDATED (syncAndDigest)", async () => {
    await sendCommand({ type: "START_WORLD", seed: "test-helper", playerHeyaId: "h1" } as any);
    mockPostMessage.mockClear();

    await sendCommand({ type: "TICK_DAY" });

    const tickCompleted = getMessagesOfType("TICK_COMPLETED");
    const worldUpdated = getMessagesOfType("WORLD_UPDATED");
    expect(tickCompleted.length).toBe(1);
    expect(worldUpdated.length).toBe(1);
  });

  it("TICK_MULTIPLE_DAYS emits both TICK_COMPLETED and WORLD_UPDATED", async () => {
    await sendCommand({ type: "START_WORLD", seed: "test-helper2", playerHeyaId: "h1" } as any);
    mockPostMessage.mockClear();

    await sendCommand({ type: "TICK_MULTIPLE_DAYS", days: 3 });

    const tickCompleted = getMessagesOfType("TICK_COMPLETED");
    const worldUpdated = getMessagesOfType("WORLD_UPDATED");
    expect(tickCompleted.length).toBe(1);
    expect(worldUpdated.length).toBe(1);
  });
});

/**
 * T1 — worker event ordering invariant (RED pin for the syncAndDigest fix).
 * WORLD_UPDATED must be posted before the digest/tick completion it pairs
 * with, so the main thread's workerUpdatePending gate arms before busy
 * clears and no completion is ever observed ahead of the world it describes.
 */
describe("T1: WORLD_UPDATED precedes completion/digest events", () => {
  beforeEach(() => {
    mockPostMessage.mockClear();
  });

  function postedTypes(): string[] {
    return mockPostMessage.mock.calls.map((call) => (call[0] as { type: string }).type);
  }

  it("TICK_DAY posts WORLD_UPDATED before TICK_COMPLETED", async () => {
    await sendCommand({ type: "START_WORLD", seed: "order-tick", playerHeyaId: "h1" } as any);
    mockPostMessage.mockClear();

    await sendCommand({ type: "TICK_DAY" });

    const types = postedTypes();
    const worldIdx = types.indexOf("WORLD_UPDATED");
    const completedIdx = types.indexOf("TICK_COMPLETED");
    expect(worldIdx, "expected WORLD_UPDATED to be posted").toBeGreaterThanOrEqual(0);
    expect(completedIdx, "expected TICK_COMPLETED to be posted").toBeGreaterThanOrEqual(0);
    expect(
      worldIdx,
      `WORLD_UPDATED (index ${worldIdx}) must precede TICK_COMPLETED (index ${completedIdx}); got ${types.join(",")}`
    ).toBeLessThan(completedIdx);
  });

  it("TICK_MULTIPLE_DAYS posts WORLD_UPDATED before TICK_COMPLETED", async () => {
    await sendCommand({ type: "START_WORLD", seed: "order-multi", playerHeyaId: "h1" } as any);
    mockPostMessage.mockClear();

    await sendCommand({ type: "TICK_MULTIPLE_DAYS", days: 2 });

    const types = postedTypes();
    const worldIdx = types.indexOf("WORLD_UPDATED");
    const completedIdx = types.indexOf("TICK_COMPLETED");
    expect(worldIdx).toBeGreaterThanOrEqual(0);
    expect(completedIdx).toBeGreaterThanOrEqual(0);
    expect(
      worldIdx,
      `WORLD_UPDATED (index ${worldIdx}) must precede TICK_COMPLETED (index ${completedIdx}); got ${types.join(",")}`
    ).toBeLessThan(completedIdx);
  });

  it("a non-tick syncAndDigest command posts WORLD_UPDATED before DIGEST_UPDATED", async () => {
    const world = MockFactory.createWorld({ seed: "order-nontick" });
    world.playerHeyaId = "heya-p";
    world.heyas.set("heya-p", MockFactory.createHeya("heya-p", { funds: 5_000_000 }));
    await sendCommand({ type: "LOAD_WORLD", clientRevision: 0, world } as any);
    mockPostMessage.mockClear();

    await sendCommand({
      type: "SET_RITUAL_POLICY",
      heyaId: "heya-p",
      policy: { observance: "casual", weeklyBudgetYen: 1000 },
    } as any);

    const types = postedTypes();
    const worldIdx = types.indexOf("WORLD_UPDATED");
    const digestIdx = types.indexOf("DIGEST_UPDATED");
    expect(worldIdx, `expected WORLD_UPDATED in ${types.join(",")}`).toBeGreaterThanOrEqual(0);
    expect(digestIdx, `expected DIGEST_UPDATED in ${types.join(",")}`).toBeGreaterThanOrEqual(0);
    expect(
      worldIdx,
      `WORLD_UPDATED (index ${worldIdx}) must precede DIGEST_UPDATED (index ${digestIdx}); got ${types.join(",")}`
    ).toBeLessThan(digestIdx);
  });
});
