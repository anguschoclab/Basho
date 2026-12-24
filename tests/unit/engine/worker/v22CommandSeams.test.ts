/**
 * V22 worker-command seam pins (V22-05/07/08/11/12).
 * Directly exercises the same handler maps the worker dispatch table uses.
 */
import { describe, expect, it, vi } from "vitest";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, type MockWorldOverrides, createOyakataFixture } from "@tests/helpers/utils/factoryCore";
import { metaCommands } from "@/engine/worker/commands/meta";
import { heyaCommands } from "@/engine/worker/commands/heya";
import { governanceCommands } from "@/engine/worker/commands/governance";
import type { WorkerRuntime } from "@/engine/worker/runtime";
import type { WorldState } from "@/engine/types/world";
import type { PendingExhibition } from "@/engine/types/world";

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
  return createWorldFixture({
    playerHeyaId: PLAYER,
    heyas: new Map([
      [PLAYER, createHeyaFixture(PLAYER)],
      [RIVAL, createHeyaFixture(RIVAL)],
    ]),
    ...overrides,
  });
}

function invitation(heyaId: string, overrides: Partial<PendingExhibition> = {}): PendingExhibition {
  return {
    id: `ex-${heyaId}`,
    heyaId,
    region: "Mongolia",
    prestige: 50,
    expiresAtWeek: 10,
    ...overrides,
  };
}

describe("V22-05 — exhibition commands are ownership-gated", () => {
  it("ACCEPT_EXHIBITION cannot accept a rival heya's invitation", async () => {
    const invite = invitation(RIVAL);
    const world = baseWorld({ pendingExhibitions: [invite] });
    const rt = makeRt(world);
    await metaCommands(rt).ACCEPT_EXHIBITION!({
      type: "ACCEPT_EXHIBITION",
      heyaId: RIVAL,
      invitationId: invite.id,
    });
    expect(rt.world!.competition.pendingExhibitions).toHaveLength(1);
    expect(rt.syncAndDigest).not.toHaveBeenCalled();
  });

  it("DECLINE_EXHIBITION cannot remove a rival heya's invitation", async () => {
    const invite = invitation(RIVAL);
    const world = baseWorld({ pendingExhibitions: [invite] });
    const rt = makeRt(world);
    await metaCommands(rt).DECLINE_EXHIBITION!({
      type: "DECLINE_EXHIBITION",
      heyaId: RIVAL,
      invitationId: invite.id,
    });
    expect(rt.world!.competition.pendingExhibitions).toHaveLength(1);
    expect(rt.syncAndDigest).not.toHaveBeenCalled();
  });
});

describe("V22-12 — exhibition acceptance validates the selected rikishi", () => {
  it("rejects an explicit rikishi outside the invited heya", async () => {
    const playerRikishi = createRikishiFixture("r-player", { heyaId: PLAYER });
    const invite = invitation(RIVAL);
    const world = baseWorld({
      competition: { pendingExhibitions: [invite] },
      rikishi: new Map([[playerRikishi.id, playerRikishi]]),
    });
    // Ownership gate would already reject a rival invitation, so make the
    // invitation player-owned but supply a foreign rikishi to isolate validation.
    const playerInvite = invitation(PLAYER, { id: "ex-player" });
    world.competition.pendingExhibitions = [playerInvite];
    const foreign = createRikishiFixture("r-foreign", { heyaId: RIVAL });
    world.rikishi.set(foreign.id, foreign);
    const rt = makeRt(world);
    await metaCommands(rt).ACCEPT_EXHIBITION!({
      type: "ACCEPT_EXHIBITION",
      heyaId: PLAYER,
      invitationId: playerInvite.id,
      rikishiId: foreign.id,
    });
    expect(rt.world!.competition.pendingExhibitions).toHaveLength(1);
    expect(rt.syncAndDigest).not.toHaveBeenCalled();
  });

  it("rejects a rikishi below the required rank", async () => {
    const low = createRikishiFixture("r-low", {
      heyaId: PLAYER,
      rank: "maegashira",
      division: "makuuchi",
    });
    const invite = invitation(PLAYER, { requiresRank: "sekiwake" });
    const world = baseWorld({
      competition: { pendingExhibitions: [invite] },
      rikishi: new Map([[low.id, low]]),
    });
    const rt = makeRt(world);
    await metaCommands(rt).ACCEPT_EXHIBITION!({
      type: "ACCEPT_EXHIBITION",
      heyaId: PLAYER,
      invitationId: invite.id,
      rikishiId: low.id,
    });
    expect(rt.world!.competition.pendingExhibitions).toHaveLength(1);
    expect(rt.syncAndDigest).not.toHaveBeenCalled();
  });
});

describe("V22-07 — succession cannot be forced on a rival stable", () => {
  it("TRIGGER_SUCCESSION for another heya is a no-op", async () => {
    const world = baseWorld();
    const successor = createRikishiFixture("r-successor", { heyaId: RIVAL });
    world.rikishi.set(successor.id, successor);
    const oldMaster = createOyakataFixture("o-rival", { heyaId: RIVAL });
    world.oyakata.set(oldMaster.id, oldMaster);
    world.heyas.set(
      RIVAL,
      createHeyaFixture(RIVAL, { oyakataId: oldMaster.id, rikishiIds: [successor.id] })
    );
    const rt = makeRt(world);
    await metaCommands(rt).TRIGGER_SUCCESSION!({
      type: "TRIGGER_SUCCESSION",
      heyaId: RIVAL,
      successorId: successor.id,
    });
    expect(rt.world!.heyas.get(RIVAL)?.oyakataId).toBe(oldMaster.id);
    expect(rt.world!.oyakata.has(`oyakata_promoted_${successor.id}`)).toBe(false);
    expect(rt.syncAndDigest).not.toHaveBeenCalled();
  });
});

describe("V22-08 — player-less worlds keep retirement tooling unguarded", () => {
  it("RETIRE_RIKISHI applies when playerHeyaId is undefined", async () => {
    const rikishi = createRikishiFixture("r-tooling", { heyaId: RIVAL });
    const world = baseWorld({ rikishi: new Map([[rikishi.id, rikishi]]) });
    world.playerHeyaId = undefined;
    const rt = makeRt(world);
    await heyaCommands(rt).RETIRE_RIKISHI!({
      type: "RETIRE_RIKISHI",
      rikishiId: rikishi.id,
      reason: "tooling",
    });
    expect(rt.world!.historicalRikishi.get(rikishi.id)?.isRetired).toBe(true);
    expect(rt.world!.activeRikishiIds.has(rikishi.id)).toBe(false);
  });
});

describe("V22-11 — training state uses digest synchronization", () => {
  it("SET_TRAINING_STATE calls syncAndDigest, not syncWorld", async () => {
    const world = baseWorld();
    const rt = makeRt(world);
    await heyaCommands(rt).SET_TRAINING_STATE!({
      type: "SET_TRAINING_STATE",
      heyaId: PLAYER,
      trainingState: {
        heyaId: PLAYER,
        activeProfile: { intensity: "intensive", focus: "technique", styleBias: "neutral", recovery: "normal" },
        focusSlots: [],
      },
    });
    expect(rt.syncAndDigest).toHaveBeenCalledTimes(1);
    expect(rt.syncWorld).not.toHaveBeenCalled();
  });
});

describe("V22-06 — governance/media commands are scoped to the player", () => {
  function rulingFor(heyaId: string) {
    return {
      id: `ruling-${heyaId}`,
      date: "2026-01",
      heyaId,
      type: "fine" as const,
      severity: "medium" as const,
      reason: "test incident",
      effects: { scandalScoreDelta: 10 },
    };
  }

  it("ISSUE_RULING cannot resolve a ruling addressed to a rival heya", async () => {
    const world = baseWorld({ economy: { governanceLog: [rulingFor(RIVAL)] } });
    const before = world.heyas.get(RIVAL)!.scandalScore;
    const rt = makeRt(world);
    await governanceCommands(rt).ISSUE_RULING!({
      type: "ISSUE_RULING",
      rulingId: `ruling-${RIVAL}`,
      severity: "harsh",
    });
    expect(rt.world!.economy.governanceLog?.[0]?.playerChoice).toBeUndefined();
    expect(rt.world!.heyas.get(RIVAL)?.scandalScore).toBe(before);
    expect(rt.syncAndDigest).not.toHaveBeenCalled();
  });

  it("HANDLE_MEDIA_EVENT cannot resolve a ruling addressed to a rival heya", async () => {
    const world = baseWorld({ economy: { governanceLog: [rulingFor(RIVAL)] } });
    const rt = makeRt(world);
    await governanceCommands(rt).HANDLE_MEDIA_EVENT!({
      type: "HANDLE_MEDIA_EVENT",
      eventId: `ruling-${RIVAL}`,
      choice: "apologize",
    });
    expect(rt.world!.economy.governanceLog?.[0]?.playerChoice).toBeUndefined();
    expect(rt.syncAndDigest).not.toHaveBeenCalled();
  });

  it("RESOLVE_CRISIS ignores registry crises that are not pending", async () => {
    const rikishi = createRikishiFixture("r-fatigued", { heyaId: PLAYER, fatigue: 50 });
    const world = baseWorld({ rikishi: new Map([[rikishi.id, rikishi]]) });
    world.heyas.set(
      PLAYER,
      createHeyaFixture(PLAYER, {
        rikishiIds: [rikishi.id],
        welfareState: {
          welfareRisk: 50,
          activeDiet: "maintenance",
          complianceState: "compliant",
          weeksInState: 0,
          morale: 50,
        },
      })
    );
    const rt = makeRt(world);
    await governanceCommands(rt).RESOLVE_CRISIS!({
      type: "RESOLVE_CRISIS",
      crisisId: "stomach_flu",
      choice: "quarantine",
    });
    expect(rt.world!.rikishi.get(rikishi.id)?.fatigue).toBe(50);
    expect(rt.syncAndDigest).not.toHaveBeenCalled();
  });
});
