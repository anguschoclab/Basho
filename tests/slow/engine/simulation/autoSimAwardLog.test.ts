/**
 * autoSimAwardLog.test.ts — headless awardLog fidelity.
 *
 * The interactive path writes basho-end award entries (yusho, jun-yusho,
 * sansho) into world.history.awardLog via recordBashoHistory inside
 * concludeBashoCompetition. AutoSim deliberately bypasses endBasho, so
 * without a parity write the log only ever fills with bout-level kinboshi
 * entries headless — and every system that reads the log (sansho-sweep
 * board, press-corps awards, trophy presentation texture) is dark in
 * measurement lanes. This pins the parity: two headless bashos must each
 * land their basho-end entries.
 *
 * Slow tier: multi-basho simulation does not belong in the unit suite.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { BardEngine } from "@/engine/bard/BardEngine";
import type { WorldState } from "@/engine/types/world";

describe("headless autosim awardLog parity", () => {
  beforeAll(async () => {
    await BardEngine.loadDomains();
  });

  it("two headless bashos each write yusho entries into the award log", () => {
    let world: WorldState = generateInitialWorld("autosim-awardlog");
    world = { ...world, playerHeyaId: undefined };
    const result = runAutoSim(world, {
      duration: { type: "basho", count: 2 },
      stopConditions: [],
      verbosity: "minimal",
      delegationPolicy: "balanced",
      observerMode: true,
    });
    const finalWorld = result.finalWorld;

    const log = (finalWorld.history?.awardLog ?? []) as Array<{
      bashoName: string;
      year: number;
      type: string;
      winnerId: string;
    }>;
    const yushoEntries = log.filter((e) => e.type === "yusho");
    // One per completed basho — the ledger count is the ground truth.
    const completedBashos = (finalWorld.history?.ledger ?? []).length;
    expect(completedBashos).toBeGreaterThanOrEqual(2);
    expect(yushoEntries.length).toBeGreaterThanOrEqual(2);

    // Entries carry the real winner of a real basho — no fabrication.
    const ledger = finalWorld.history.ledger as Array<{ bashoName: string; year: number; yusho: string }>;
    for (const entry of yushoEntries) {
      const record = ledger.find((l) => l.bashoName === entry.bashoName && l.year === entry.year);
      expect(record).toBeDefined();
      expect(entry.winnerId).toBe(record?.yusho);
    }
  });
});
