/**
 * V21-07 backfill pin — LOAD_WORLD must migrate saves whose candidates lack
 * `poolType` (written while the field was missing). Pool membership is the
 * source of truth: a candidate filed under "university" gets
 * poolType="university" so the maintenance eligibility shift fires.
 *
 * migrateWorldState is private; observed through LOAD_WORLD + a benign
 * sync-triggering command (PREPAY_LOAN on the player heya — impact may be
 * empty but syncAndDigest still posts WORLD_UPDATED).
 */
import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";
import type { EngineCommand, WorkerEvent } from "@/engine/worker/types";
import type { WorldState } from "@/engine/types/world";
import type { TalentCandidate } from "@/engine/types/talent";
import { mockWorkerGlobal } from "@tests/helpers/utils/mockWorker";
import { assertDefined } from "@tests/helpers/assertions";

const originalSelf = globalThis.self;
const originalPostMessage = globalThis.postMessage;
const originalOnmessage = globalThis.onmessage;

const mockPostMessage = vi.fn();


const mockGlobal = mockWorkerGlobal();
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

function lastWorldUpdated(): WorldState | undefined {
  const calls = mockPostMessage.mock.calls.filter(
    (c) => (c[0] as { type?: string })?.type === "WORLD_UPDATED"
  );
  return calls.length ? (calls[calls.length - 1][0] as { world: WorldState }).world : undefined;
}

describe("V21-07 — LOAD_WORLD backfills TalentCandidate.poolType", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("a legacy candidate filed under 'university' gets poolType='university' on load", async () => {
    const legacyCandidate = {
      candidateId: "c-legacy",
      personId: "p-legacy",
      name: "Legacy Uni Man",
      birthYear: 2008,
      // poolType deliberately absent — the pre-restore save shape.
    } as TalentCandidate;
    const world = makeMockWorld({
      playerHeyaId: "h-player",
      heyas: new Map([["h-player", makeMockHeya("h-player")]]),
      rikishi: new Map([["r1", mockRikishi("r1", { heyaId: "h-player" })]]),
      recruitment: {
        candidatePool: {
          version: "1.0.0",
          lastYearlyRefreshYear: 2025,
          candidates: { "c-legacy": legacyCandidate },
          pools: {
            high_school: {
              poolId: "hs",
              poolType: "high_school",
              refreshCadence: "monthly",
              populationCap: 20,
              hiddenReserveCap: 50,
              candidatesVisible: [],
              candidatesHidden: [],
              lastRefreshWeek: 0,
              scarcityBand: "normal",
              qualityBand: "normal",
            },
            university: {
              poolId: "uni",
              poolType: "university",
              refreshCadence: "yearly",
              populationCap: 20,
              hiddenReserveCap: 50,
              candidatesVisible: ["c-legacy"],
              candidatesHidden: [],
              lastRefreshWeek: 0,
              scarcityBand: "normal",
              qualityBand: "normal",
            },
            foreign: {
              poolId: "fr",
              poolType: "foreign",
              refreshCadence: "yearly",
              populationCap: 20,
              hiddenReserveCap: 50,
              candidatesVisible: [],
              candidatesHidden: [],
              lastRefreshWeek: 0,
              scarcityBand: "normal",
              qualityBand: "normal",
            },
          },
        },
      },
      economy: {},
    });

    await triggerMessage({ type: "LOAD_WORLD", clientRevision: 0, world });
    vi.clearAllMocks();

    // Benign command → syncAndDigest posts the migrated world back.
    await triggerMessage({ type: "PREPAY_LOAN", heyaId: "h-player", loanId: "none" });

    const synced = lastWorldUpdated();
    const migrated = assertDefined(synced).recruitment.candidatePool!.candidates["c-legacy"];
    expect(migrated.poolType).toBe("university");
  });
});
