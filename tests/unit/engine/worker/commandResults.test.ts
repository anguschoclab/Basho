/**
 * Wave 4 command-result contract pins.
 *
 * Worker handlers historically returned void: validation failures were silent
 * no-ops indistinguishable from applied commands. The normalized contract:
 * migrated handlers return a CommandResult, and the dispatcher posts exactly
 * one COMMAND_RESULT event per migrated command so the UI can surface
 * rejections instead of assuming success.
 */
import { describe, expect, it, vi } from "vitest";
import { MockFactory, type MockWorldOverrides } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import { metaCommands } from "@/engine/worker/commands/meta";
import { lifecycleCommands } from "@/engine/worker/commands/lifecycle";
import { governanceCommands } from "@/engine/worker/commands/governance";
import { economyCommands } from "@/engine/worker/commands/economy";
import { recruitmentCommands } from "@/engine/worker/commands/recruitment";
import { heyaCommands } from "@/engine/worker/commands/heya";
import type { WorkerRuntime } from "@/engine/worker/runtime";
import type { WorldState } from "@/engine/types/world";
import type { PendingExhibition } from "@/engine/types/world";
import { makeMockWorld } from "@tests/unit/engine/utils";

const PLAYER = "h-player";
const RIVAL = "h-rival";

function makeRt(world: WorldState): WorkerRuntime {
  return {
    world,
    worldVersion: 0,
    digestRevision: 0,
    simPaused: false,
    tickDepth: 0,
    post: vi.fn(),
    emitDigest: vi.fn(),
    syncWorld: vi.fn(),
    syncAndDigest: vi.fn(),
  };
}

function baseWorld(overrides: MockWorldOverrides = {}): WorldState {
  return MockFactory.createWorld({
    playerHeyaId: PLAYER,
    heyas: new Map([
      [PLAYER, mockHeya(PLAYER)],
      [RIVAL, mockHeya(RIVAL)],
    ]),
    ...overrides,
  });
}

function invitation(heyaId: string): PendingExhibition {
  return { id: `ex-${heyaId}`, heyaId, region: "Mongolia", prestige: 50, expiresAtWeek: 10 };
}

function rikishiFor(heyaId: string) {
  const r = mockRikishi("default_id", { heyaId });
  return r;
}

describe("command result contract — meta pilot domain", () => {
  it("ACCEPT_EXHIBITION against a rival invitation returns rejected with a reason", () => {
    const invite = invitation(RIVAL);
    const world = baseWorld({ pendingExhibitions: [invite] });
    const rt = makeRt(world);
    const result = metaCommands(rt).ACCEPT_EXHIBITION!({
      type: "ACCEPT_EXHIBITION",
      heyaId: RIVAL,
      invitationId: invite.id,
    });
    expect(result).toMatchObject({ status: "rejected" });
    expect((result as { reason?: string })?.reason).toBeTruthy();
  });

  it("ACCEPT_EXHIBITION with a valid player invitation returns applied", () => {
    const invite = invitation(PLAYER);
    const r = rikishiFor(PLAYER);
    const world = baseWorld({
      competition: { pendingExhibitions: [invite] },
      rikishi: new Map([[r.id, r]]),
      activeRikishiIds: new Set([r.id]),
    });
    const rt = makeRt(world);
    const result = metaCommands(rt).ACCEPT_EXHIBITION!({
      type: "ACCEPT_EXHIBITION",
      heyaId: PLAYER,
      invitationId: invite.id,
    });
    expect(result).toMatchObject({ status: "applied" });
  });

  it("BOOKMARK_ENTITY returns applied when the bookmark is recorded", () => {
    const world = baseWorld();
    const rt = makeRt(world);
    const result = metaCommands(rt).BOOKMARK_ENTITY!({
      type: "BOOKMARK_ENTITY",
      entityType: "rikishi",
      entityId: "r-1",
    });
    expect(result).toMatchObject({ status: "applied" });
  });
});

describe("command result contract — lifecycle domain", () => {
  it("TICK_DAY returns applied after advancing a loaded world", () => {
    const world = baseWorld();
    const rt = makeRt(world);
    const result = lifecycleCommands(rt).TICK_DAY!({ type: "TICK_DAY" });
    expect(result).toMatchObject({ status: "applied" });
  });

  it("TICK_DAY returns rejected when no world is loaded", () => {
    const rt = makeRt(makeMockWorld());
    rt.world = null;
    const result = lifecycleCommands(rt).TICK_DAY!({ type: "TICK_DAY" });
    expect(result).toMatchObject({ status: "rejected" });
  });

  it("PAUSE_SIM returns applied", () => {
    const rt = makeRt(baseWorld());
    const result = lifecycleCommands(rt).PAUSE_SIM!({ type: "PAUSE_SIM" });
    expect(result).toMatchObject({ status: "applied" });
  });
});

describe("command result contract — governance domain", () => {
  it("RESOLVE_CRISIS with a mismatched crisis id returns rejected", () => {
    const world = baseWorld({ pendingCrisis: { id: "crisis-real", title: "Crisis", description: "d", options: [] } });
    const rt = makeRt(world);
    const result = governanceCommands(rt).RESOLVE_CRISIS!({
      type: "RESOLVE_CRISIS",
      crisisId: "crisis-wrong",
      choice: "harsh",
    });
    expect(result).toMatchObject({ status: "rejected" });
  });

  it("ISSUE_RULING for a ruling outside the player heya returns rejected", () => {
    const world = baseWorld({
      economy: {
        governanceLog: [
          { id: "ruling-1", date: "2025-01", heyaId: RIVAL, type: "warning", severity: "low", reason: "r", effects: {} },
        ],
      },
    });
    const rt = makeRt(world);
    const result = governanceCommands(rt).ISSUE_RULING!({
      type: "ISSUE_RULING",
      rulingId: "ruling-1",
      severity: "standard",
    });
    expect(result).toMatchObject({ status: "rejected" });
  });

  it("CHANGE_ICHIMON for a rival heya returns rejected with ownership reason", () => {
    const rt = makeRt(baseWorld());
    const result = governanceCommands(rt).CHANGE_ICHIMON!({
      type: "CHANGE_ICHIMON",
      heyaId: RIVAL,
      ichimon: "Dewanoumi",
    });
    expect(result).toMatchObject({ status: "rejected" });
    expect((result as { reason?: string })?.reason).toMatch(/player/);
  });

  it("VOTE_COUNCIL_MOTION returns rejected when no world is loaded", () => {
    const rt = makeRt(baseWorld());
    rt.world = null;
    const result = governanceCommands(rt).VOTE_COUNCIL_MOTION!({
      type: "VOTE_COUNCIL_MOTION",
      motionId: "m-1",
      vote: "for",
    });
    expect(result).toMatchObject({ status: "rejected", reason: "no world loaded" });
  });
});

describe("command result contract — economy domain", () => {
  it("BUY_MYOSEKI for a rival buyer heya returns rejected", () => {
    const rt = makeRt(baseWorld());
    const result = economyCommands(rt).BUY_MYOSEKI!({
      type: "BUY_MYOSEKI",
      myosekiId: "m-1",
      buyerId: "o-1",
      buyerHeyaId: RIVAL,
    });
    expect(result).toMatchObject({ status: "rejected" });
  });

  it("HIRE_STAFF targeting a rival heya returns rejected with ownership reason", () => {
    const rt = makeRt(baseWorld());
    const result = economyCommands(rt).HIRE_STAFF!({
      type: "HIRE_STAFF",
      heyaId: RIVAL,
      role: "technique_coach",
    });
    expect(result).toMatchObject({ status: "rejected" });
    expect((result as { reason?: string })?.reason).toMatch(/player/);
  });

  it("PREPAY_LOAN returns rejected when no world is loaded", () => {
    const rt = makeRt(baseWorld());
    rt.world = null;
    const result = economyCommands(rt).PREPAY_LOAN!({
      type: "PREPAY_LOAN",
      heyaId: PLAYER,
      loanId: "l-1",
    });
    expect(result).toMatchObject({ status: "rejected", reason: "no world loaded" });
  });

  it("LIST_MYOSEKI_FOR_SALE returns rejected when the holder does not match", () => {
    const world = baseWorld({
      economy: {
        myosekiMarket: {
          stocks: {
            "m-1": { id: "m-1", name: "M1", prestigeTier: "modest", holderId: "someone-else", ownerId: "someone-else", status: "held" },
          },
          history: [],
        },
      },
    });
    const rt = makeRt(world);
    const result = economyCommands(rt).LIST_MYOSEKI_FOR_SALE!({
      type: "LIST_MYOSEKI_FOR_SALE",
      myosekiId: "m-1",
      holderId: "o-1",
    });
    expect(result).toMatchObject({ status: "rejected" });
  });
});

describe("command result contract — recruitment domain", () => {
  it("OFFER_CONTRACT from a non-player heya returns rejected", () => {
    const rt = makeRt(baseWorld());
    const result = recruitmentCommands(rt).OFFER_CONTRACT!({
      type: "OFFER_CONTRACT",
      candidateId: "c-1",
      heyaId: RIVAL,
    });
    expect(result).toMatchObject({ status: "rejected" });
  });

  it("BUILD_YOUTH_ACADEMY for a rival heya returns rejected", () => {
    const rt = makeRt(baseWorld());
    const result = recruitmentCommands(rt).BUILD_YOUTH_ACADEMY!({
      type: "BUILD_YOUTH_ACADEMY",
      heyaId: RIVAL,
    });
    expect(result).toMatchObject({ status: "rejected" });
    expect((result as { reason?: string })?.reason).toMatch(/player/);
  });

  it("SEND_SCOUT returns rejected when no world is loaded", () => {
    const rt = makeRt(baseWorld());
    rt.world = null;
    const result = recruitmentCommands(rt).SEND_SCOUT!({
      type: "SEND_SCOUT",
      heyaId: PLAYER,
      scoutStaffId: "st-1",
      tier: "local",
    });
    expect(result).toMatchObject({ status: "rejected", reason: "no world loaded" });
  });

  it("OFFER_CONTRACT surfaces service-level failure as rejected with the service reason", () => {
    // Candidate c-missing does not exist — offerCandidate fails inside the
    // service. The contract must surface that reason, not just the ERROR post.
    const rt = makeRt(baseWorld());
    const result = recruitmentCommands(rt).OFFER_CONTRACT!({
      type: "OFFER_CONTRACT",
      candidateId: "c-missing",
      heyaId: PLAYER,
    });
    expect(result).toMatchObject({ status: "rejected" });
    expect((result as { reason?: string })?.reason).toBeTruthy();
  });
});

describe("command result contract — heya domain", () => {
  it("WITHDRAW_RIKISHI for a rival rikishi returns rejected", () => {
    const rt = makeRt(baseWorld());
    const result = heyaCommands(rt).WITHDRAW_RIKISHI!({
      type: "WITHDRAW_RIKISHI",
      rikishiId: "r-rival",
    });
    expect(result).toMatchObject({ status: "rejected" });
  });

  it("SET_HEYA_DIET for a rival heya returns rejected", () => {
    const rt = makeRt(baseWorld());
    const result = heyaCommands(rt).SET_HEYA_DIET!({
      type: "SET_HEYA_DIET",
      heyaId: RIVAL,
      diet: "maintenance",
    });
    expect(result).toMatchObject({ status: "rejected" });
  });

  it("ASSIGN_MENTOR with a rival apprentice returns rejected", () => {
    const rt = makeRt(baseWorld());
    const result = heyaCommands(rt).ASSIGN_MENTOR!({
      type: "ASSIGN_MENTOR",
      mentorId: "m-1",
      apprenticeId: "r-rival",
    });
    expect(result).toMatchObject({ status: "rejected" });
  });

  it("TREAT_INJURY returns rejected when no world is loaded", () => {
    const rt = makeRt(baseWorld());
    rt.world = null;
    const result = heyaCommands(rt).TREAT_INJURY!({
      type: "TREAT_INJURY",
      rikishiId: "r-1",
      weeks: 2,
    });
    expect(result).toMatchObject({ status: "rejected", reason: "no world loaded" });
  });
});
