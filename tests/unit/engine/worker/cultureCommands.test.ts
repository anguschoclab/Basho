import { describe, expect, it, vi, beforeEach, afterAll } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import { createPersonIdentity } from "@/engine/generation/PersonIdentityService";
import type { EngineCommand, WorkerEvent } from "@/engine/worker/types";
import type { WorldState } from "@/engine/types/world";
import { mockWorkerGlobal } from "@tests/helpers/utils/mockWorker";

const originalSelf = globalThis.self;
const originalPostMessage = globalThis.postMessage;
const originalOnmessage = globalThis.onmessage;
const mockPostMessage = vi.fn();
// SEAM: engine.worker expects a worker global surface Node doesn't provide. The
// DOM-lib types on globalThis (WindowEventHandlers this-binding) don't match the
// worker contract, so the boundary conversion lives here once; all access below
// is typed through the seam.
interface WorkerSurface {
  postMessage: (message: WorkerEvent) => void;
  onmessage: ((event: MessageEvent<EngineCommand>) => void) | null;
}
const mockGlobal = mockWorkerGlobal() as WorkerSurface;
mockGlobal.postMessage = mockPostMessage;
mockGlobal.onmessage = null;
if (!Reflect.get(globalThis, "self")) Reflect.set(globalThis, "self", globalThis);

afterAll(() => {
  if (originalPostMessage === undefined)
    Reflect.deleteProperty(globalThis, "postMessage");
  else mockGlobal.postMessage = originalPostMessage;
  if (originalOnmessage === undefined)
    Reflect.deleteProperty(globalThis, "onmessage");
  else mockGlobal.onmessage = originalOnmessage;
  if (originalSelf === undefined) Reflect.deleteProperty(globalThis, "self");
  else Reflect.set(globalThis, "self", originalSelf);
});

vi.mock("@/engine/worker/digestProjections", () => ({
  buildWeeklyDigest: vi.fn(() => ({ mockDigest: true })),
}));
vi.mock("@/engine/tick/tickOrchestrator", () => ({
  tickOrchestrator: vi.fn((world) => ({ ...world })),
  advanceDaysFastOrchestrator: vi.fn((world) => ({ ...world })),
}));

await import("@/engine/worker/engine.worker");
const send = async (data: EngineCommand) => {
  if (mockGlobal.onmessage) await mockGlobal.onmessage({ data } as MessageEvent<EngineCommand>);
};
function lastSyncedWorld(): WorldState {
  const calls = mockPostMessage.mock.calls
    .map((c) => c[0] as WorkerEvent)
    .filter((e) => e.type === "WORLD_UPDATED");
  expect(calls.length, "worker never emitted WORLD_UPDATED").toBeGreaterThan(0);
  return (calls[calls.length - 1] as { world: WorldState }).world;
}
function commandResults() {
  return mockPostMessage.mock.calls
    .map((c) => c[0] as WorkerEvent)
    .filter((e) => e.type === "COMMAND_RESULT") as Array<
    WorkerEvent & { status: string; reason?: string }
  >;
}

async function loadCultureWorld() {
  const world = MockFactory.createWorld({ seed: "culture-worker" });
  world.playerHeyaId = "heya-p";
  world.heyas.set("heya-p", mockHeya("heya-p", { funds: 5_000_000 }));
  world.heyas.set("heya-npc", mockHeya("heya-npc", { funds: 5_000_000 }));
  world.personIdentities = new Map([
    ["person-1", createPersonIdentity({ id: "person-1", seed: "culture-worker", birthYear: 1995 })],
  ]);
  world.narrative.culture = {
    version: 1,
    heyas: { "heya-p": { ritualPolicy: { observance: "casual", weeklyBudgetYen: 500_000 } } },
  };
  await send({ type: "LOAD_WORLD", clientRevision: 0, world });
}

describe("culture worker commands", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await loadCultureWorld();
  });

  it("defines all player cultural commands in the worker union", () => {
    const commands: EngineCommand[] = [
      {
        type: "SET_RITUAL_POLICY",
        heyaId: "h",
        policy: { observance: "casual", weeklyBudgetYen: 1000 },
      },
      { type: "CONSULT_URANAI", heyaId: "h", targetPersonId: "p", tradition: "nineStarKi" },
      { type: "PERFORM_RITUAL", heyaId: "h", targetPersonId: "p", ritual: "yakubarai" },
      {
        type: "SCHEDULE_CULTURAL_EVENT",
        heyaId: "h",
        targetPersonId: "p",
        eventKind: "omikuji",
        date: { year: 2027, month: 1, day: 2 },
      },
    ];
    expect(commands.map((c) => c.type)).toEqual([
      "SET_RITUAL_POLICY",
      "CONSULT_URANAI",
      "PERFORM_RITUAL",
      "SCHEDULE_CULTURAL_EVENT",
    ]);
  });

  it("CONSULT_URANAI applies the real service, charges once, syncs, and survives a tick", async () => {
    await send({
      type: "CONSULT_URANAI",
      heyaId: "heya-p",
      targetPersonId: "person-1",
      tradition: "nineStarKi",
    });
    expect(commandResults().at(-1)?.status).toBe("applied");
    await send({ type: "TICK_DAY" });
    const world = lastSyncedWorld();
    expect(world.heyas.get("heya-p")?.funds).toBe(4_970_000);
    expect(Object.values(world.narrative.culture?.heyas["heya-p"]?.payments ?? {})).toHaveLength(1);
    expect(typeof world.narrative.culture?.heyas["heya-p"]?.activeEffects?.["person-1"]).toBe("object");
  });

  it("PERFORM_RITUAL rejects a foreign heya without mutating either heya", async () => {
    await send({
      type: "PERFORM_RITUAL",
      heyaId: "heya-npc",
      targetPersonId: "person-1",
      ritual: "yakubarai",
    });
    expect(commandResults().at(-1)?.status).toBe("rejected");
    // A rejection does not sync state. Force an unrelated accepted player
    // command to emit the worker world, then verify neither heya was charged.
    await send({
      type: "SET_RITUAL_POLICY",
      heyaId: "heya-p",
      policy: { observance: "casual", weeklyBudgetYen: 500_000 },
    });
    const world = lastSyncedWorld();
    expect(world.heyas.get("heya-npc")?.funds).toBe(5_000_000);
    expect(world.heyas.get("heya-p")?.funds).toBe(5_000_000);
  });

  it("SET_RITUAL_POLICY persists through the canonical worker state", async () => {
    await send({
      type: "SET_RITUAL_POLICY",
      heyaId: "heya-p",
      policy: { observance: "traditional", weeklyBudgetYen: 250_000 },
    });
    expect(commandResults().at(-1)?.status).toBe("applied");
    await send({ type: "TICK_DAY" });
    expect(lastSyncedWorld().narrative.culture?.heyas["heya-p"]?.ritualPolicy).toEqual({
      observance: "traditional",
      weeklyBudgetYen: 250_000,
    });
  });

  it("SCHEDULE_CULTURAL_EVENT creates a schedule row without charging immediately", async () => {
    await send({
      type: "SCHEDULE_CULTURAL_EVENT",
      heyaId: "heya-p",
      targetPersonId: "person-1",
      eventKind: "omikuji",
      date: { year: 2026, month: 1, day: 3 },
    });
    expect(commandResults().at(-1)?.status).toBe("applied");
    const world = lastSyncedWorld();
    expect(
      Object.values(world.narrative.culture?.heyas["heya-p"]?.scheduledActions ?? {})
    ).toHaveLength(1);
    expect(world.heyas.get("heya-p")?.funds).toBe(5_000_000);
  });

  it("SET_RITUAL_POLICY accepts skeptical observance as a legitimate stable culture", async () => {
    await send({
      type: "SET_RITUAL_POLICY",
      heyaId: "heya-p",
      policy: { observance: "skeptical", weeklyBudgetYen: 50_000 },
    });
    expect(commandResults().at(-1)?.status).toBe("applied");
    expect(lastSyncedWorld().narrative.culture?.heyas["heya-p"]?.ritualPolicy?.observance).toBe(
      "skeptical"
    );
  });
});
