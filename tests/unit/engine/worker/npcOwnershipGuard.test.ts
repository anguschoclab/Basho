/**
 * npcOwnershipGuard.test.ts
 * ==========================
 * V17-F15 — stable-management worker commands must reject NPC heyaIds.
 * StablePage renders mutation controls for any route-selected heya, so the
 * worker boundary is the enforcement point.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { heyaCommands } from "@/engine/worker/commands/heya";
import { recruitmentCommands } from "@/engine/worker/commands/recruitment";
import { createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { WorkerRuntime } from "@/engine/worker/runtime";

function makeRt(world: ReturnType<typeof createWorldFixture>): WorkerRuntime {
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

function worldWithPlayerAndNpc() {
  const world = createWorldFixture({
    seed: "guard-test",
    year: 2024,
    week: 10,
    playerHeyaId: "h-player",
    heyas: new Map([
      ["h-player", createHeyaFixture("h-player", { funds: 50_000_000 })],
      ["h-npc", createHeyaFixture("h-npc", { funds: 50_000_000 })],
    ]),
  });
  return world;
}

describe("worker stable-management ownership guards", () => {
  beforeEach(() => vi.clearAllMocks());

  it("BUILD_INFRASTRUCTURE on an NPC heya is a no-op", async () => {
    const world = worldWithPlayerAndNpc();
    const rt = makeRt(world);
    const handlers = heyaCommands(rt);
    const fundsBefore = rt.world!.heyas.get("h-npc")!.funds;
    await handlers.BUILD_INFRASTRUCTURE!({
      type: "BUILD_INFRASTRUCTURE",
      heyaId: "h-npc",
      facilityId: "weights_room",
    });
    expect(rt.world!.heyas.get("h-npc")!.funds).toBe(fundsBefore);
  });

  it("BUILD_INFRASTRUCTURE on the player's heya still applies", async () => {
    const world = worldWithPlayerAndNpc();
    const rt = makeRt(world);
    const handlers = heyaCommands(rt);
    const fundsBefore = rt.world!.heyas.get("h-player")!.funds;
    await handlers.BUILD_INFRASTRUCTURE!({
      type: "BUILD_INFRASTRUCTURE",
      heyaId: "h-player",
      facilityId: "weights_room",
    });
    // The command path ran — world was re-resolved (new object) or at least
    // the handler did not early-return on ownership.
    expect(rt.syncAndDigest).toHaveBeenCalledTimes(1);
    // State evidence: the build actually applied — the player's funds moved,
    // so the cardinality above is a real application, not a spurious sync.
    expect(rt.world!.heyas.get("h-player")!.funds).not.toBe(fundsBefore);
  });

  it("BUILD_YOUTH_ACADEMY on an NPC heya is a no-op", async () => {
    const world = worldWithPlayerAndNpc();
    const rt = makeRt(world);
    const handlers = recruitmentCommands(rt);
    const worldRef = rt.world;
    await handlers.BUILD_YOUTH_ACADEMY!({
      type: "BUILD_YOUTH_ACADEMY",
      heyaId: "h-npc",
    });
    // Guard must prevent resolveImpacts entirely — world reference unchanged.
    expect(rt.world).toBe(worldRef);
  });

  it("INVEST_ACADEMY on an NPC heya is a no-op", async () => {
    const world = worldWithPlayerAndNpc();
    const rt = makeRt(world);
    const handlers = recruitmentCommands(rt);
    const worldRef = rt.world;
    await handlers.INVEST_ACADEMY!({
      type: "INVEST_ACADEMY",
      heyaId: "h-npc",
      amount: 1_000_000,
    });
    expect(rt.world).toBe(worldRef);
  });
});
