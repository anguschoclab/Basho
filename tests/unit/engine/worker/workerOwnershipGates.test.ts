/**
 * V21-04 (P2) — worker ownership gates.
 *
 * Sibling commands (WITHDRAW_RIKISHI, RETIRE_RIKISHI, BUY_PHYSIO, SET_HEYA_DIET,
 * the whole recruitment file) refuse commands aimed outside the player's
 * stable once `world.playerHeyaId` exists. The economy/governance files and
 * two rikishi setters in heya.ts never check — a stray or forged command can
 * debit a rival's funds (PREPAY_LOAN), rewrite a rival's clan (CHANGE_ICHIMON),
 * renew a rival's sponsor, or trade elders' myoseki.
 *
 * Pin contract: with a player heya in the world, a command targeting a RIVAL
 * heya/person/rikishi must produce no world sync (handler returns early —
 * nothing to post). Commands targeting the PLAYER's own heya must still run
 * (control — proves the harness isn't just dead).
 */
import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";
import type { EngineCommand, WorkerEvent } from "@/engine/worker/types";
import type { WorldState } from "@/engine/types/world";
import type { Oyakata } from "@/engine/types/oyakata";
import type { Sponsor } from "@/engine/types/sponsors";
import { mockWorkerGlobal } from "@tests/helpers/utils/mockWorker";
import { MockFactory } from "@tests/helpers/utils/MockFactory";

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

function gateWorld(): WorldState {
  const playerHeya = makeMockHeya("h-player", { rikishiIds: ["r-player"] });
  const rivalHeya = makeMockHeya("h-rival", { rikishiIds: ["r-rival"] });
  const rivalRikishi = mockRikishi("r-rival", { heyaId: "h-rival" });
  const playerRikishi = mockRikishi("r-player", { heyaId: "h-player" });
  const oyakata = new Map<string, Oyakata>([
    ["o-player", { id: "o-player", heyaId: "h-player" } as Oyakata],
    ["o-rival", { id: "o-rival", heyaId: "h-rival" } as Oyakata],
  ]);
  const sponsor = MockFactory.createSponsor("s1", {
    relationships: [
      MockFactory.createSponsorRelationship("rel-rival", {
        sponsorId: "s1",
        targetType: "heya",
        targetId: "h-rival",
        role: "benefactor",
        strength: 3,
        startedAtTick: 0,
        endsAtTick: 100,
      }),
      MockFactory.createSponsorRelationship("rel-player", {
        sponsorId: "s1",
        targetType: "heya",
        targetId: "h-player",
        role: "benefactor",
        strength: 3,
        startedAtTick: 0,
        endsAtTick: 100,
      })
    ],
  });
  return makeMockWorld({
    playerHeyaId: "h-player",
    heyas: new Map([
      ["h-player", playerHeya],
      ["h-rival", rivalHeya],
    ]),
    rikishi: new Map([
      ["r-rival", rivalRikishi],
      ["r-player", playerRikishi],
    ]),
    oyakata,
    economy: {
      sponsorPool: {
        sponsors: new Map([["s1", sponsor]]),
        koenkais: new Map(),
      },
      myosekiMarket: {
        stocks: {
          "m-held": { id: "m-held", name: "M Held", prestigeTier: "modest", holderId: "o-rival", ownerId: "o-rival", status: "held" },
          "m-leased": { id: "m-leased", name: "M Leased", prestigeTier: "modest", holderId: "o-rival", ownerId: "o-rival", status: "leased" },
          "m-held-p": { id: "m-held-p", name: "M Held P", prestigeTier: "modest", holderId: "o-player", ownerId: "o-player", status: "held" },
          "m-leased-p": { id: "m-leased-p", name: "M Leased P", prestigeTier: "modest", holderId: "o-player", ownerId: "o-player", status: "leased" },
        },
        history: [],
      },
    },
  });
}

/** Rival-targeted commands that must be refused — grouped by their key. */
const RIVAL_COMMANDS: Array<{ label: string; command: EngineCommand }> = [
  // ── heya-keyed economy commands ──
  { label: "PREPAY_LOAN", command: { type: "PREPAY_LOAN", heyaId: "h-rival", loanId: "l1" } },
  { label: "REQUEST_BAILOUT", command: { type: "REQUEST_BAILOUT", heyaId: "h-rival" } },
  {
    label: "HIRE_STAFF",
    command: { type: "HIRE_STAFF", heyaId: "h-rival", role: "technique_coach" },
  },
  { label: "FIRE_STAFF", command: { type: "FIRE_STAFF", heyaId: "h-rival", staffId: "st1" } },
  {
    label: "HIRE_STAFF_CANDIDATE",
    command: { type: "HIRE_STAFF_CANDIDATE", heyaId: "h-rival", candidateId: "c1" },
  },
  {
    label: "RECRUIT_SPONSOR",
    command: { type: "RECRUIT_SPONSOR", heyaId: "h-rival", sponsorId: "s1" },
  },
  // ── person/relationship-keyed economy commands ──
  {
    label: "BUY_MYOSEKI",
    command: {
      type: "BUY_MYOSEKI",
      myosekiId: "m-held",
      buyerId: "o-rival",
      buyerHeyaId: "h-rival",
    },
  },
  {
    label: "LEASE_MYOSEKI",
    command: { type: "LEASE_MYOSEKI", myosekiId: "m-held", buyerId: "o-rival" },
  },
  {
    label: "LIST_MYOSEKI_FOR_SALE",
    command: { type: "LIST_MYOSEKI_FOR_SALE", myosekiId: "m-held", holderId: "o-rival" },
  },
  {
    label: "RETURN_MYOSEKI_LEASE",
    command: { type: "RETURN_MYOSEKI_LEASE", myosekiId: "m-leased", holderId: "o-rival" },
  },
  {
    label: "RENEW_SPONSOR",
    command: { type: "RENEW_SPONSOR", relationshipId: "rel-rival", sponsorId: "s1" },
  },
  // ── heya-keyed governance commands ──
  {
    label: "APPLY_PRESS_CONFERENCE",
    command: {
      type: "APPLY_PRESS_CONFERENCE",
      heyaId: "h-rival",
      reputationDelta: -50,
      moraleDelta: -50,
      mediaHeatDelta: 50,
    },
  },
  {
    label: "SPEND_POLITICAL_CAPITAL",
    command: { type: "SPEND_POLITICAL_CAPITAL", heyaId: "h-rival", amount: 50 },
  },
  {
    label: "REQUEST_POLITICAL_FAVOR",
    command: { type: "REQUEST_POLITICAL_FAVOR", heyaId: "h-rival", favorId: "f1" },
  },
  {
    label: "PROPOSE_COUNCIL_MOTION",
    command: {
      type: "PROPOSE_COUNCIL_MOTION",
      heyaId: "h-rival",
      motionType: "benefit_relief",
    },
  },
  {
    label: "CHANGE_ICHIMON",
    command: { type: "CHANGE_ICHIMON", heyaId: "h-rival", ichimon: "Dewanoumi" },
  },
  // ── rikishi-keyed heya setters ──
  {
    label: "SET_RIKISHI_DIET",
    command: { type: "SET_RIKISHI_DIET", rikishiId: "r-rival", diet: null },
  },
  {
    label: "SET_RIKISHI_EFFORT",
    command: { type: "SET_RIKISHI_EFFORT", rikishiId: "r-rival", effort: "hard" },
  },
];

describe("V21-04 — worker ownership gates on economy/governance/heya commands", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await triggerMessage({ type: "LOAD_WORLD", clientRevision: 0, world: gateWorld() });
    vi.clearAllMocks();
  });

  // Domains migrated to the Wave 4 result contract: rejection is OBSERVABLE
  // via COMMAND_RESULT rather than silent. Unmigrated domains still drop
  // silently until their migration slice lands (tracked by the ratchet).
  const RESULT_CONTRACT_COMMANDS = new Set([
    "APPLY_PRESS_CONFERENCE",
    "SPEND_POLITICAL_CAPITAL",
    "REQUEST_POLITICAL_FAVOR",
    "PROPOSE_COUNCIL_MOTION",
    "VOTE_COUNCIL_MOTION",
    "CHANGE_ICHIMON",
    "RESOLVE_CRISIS",
    "ISSUE_RULING",
    "HANDLE_MEDIA_EVENT",
  ]);

  it.each(RIVAL_COMMANDS)(
    "$label targeting a rival produces no world sync",
    async ({ command }) => {
      await triggerMessage(command);

      const events = mockPostMessage.mock.calls.map(
        (c) => c[0] as { type?: string; status?: string }
      );
      const syncEvents = events.filter((e) =>
        ["WORLD_UPDATED", "DIGEST_UPDATED", "TICK_COMPLETED"].includes(e.type ?? "")
      );
      expect(
        syncEvents,
        `${command.type} aimed at a rival must not mutate or sync the world`
      ).toEqual([]);
      if (RESULT_CONTRACT_COMMANDS.has(command.type)) {
        const results = events.filter((e) => e.type === "COMMAND_RESULT");
        expect(
          results,
          `${command.type} rejection must be observable through the result contract`
        ).toEqual([expect.objectContaining({ type: "COMMAND_RESULT", status: "rejected" })]);
      }
    }
  );

  it.each(RIVAL_COMMANDS)(
    "$label targeting the player still executes (control)",
    async ({ command }) => {
      const playerCommand = retargetToPlayer(command);
      await triggerMessage(playerCommand);

      const posted = mockPostMessage.mock.calls.map((c) => (c[0] as { type?: string })?.type);
      // The handler may no-op inside the engine fn on thin fixtures, but an
      // ungated command always reaches syncAndDigest → something posts.
      expect(
        posted.length,
        `${command.type} aimed at the player must run (syncAndDigest posts)`
      ).toBeGreaterThan(0);
    }
  );
});

/** Swap every rival-scoped id in a command for its player-side counterpart. */
function retargetToPlayer(command: EngineCommand): EngineCommand {
  const c = JSON.parse(JSON.stringify(command)) as Record<string, unknown>;
  for (const k of Object.keys(c)) {
    if (c[k] === "h-rival") c[k] = "h-player";
    if (c[k] === "o-rival") c[k] = "o-player";
    if (c[k] === "r-rival") c[k] = "r-player";
    if (c[k] === "rel-rival") c[k] = "rel-player";
    if (c[k] === "m-held") c[k] = "m-held-p";
    if (c[k] === "m-leased") c[k] = "m-leased-p";
  }
  return c as EngineCommand;
}
