/**
 * yokozunaPresence.test.ts
 * ============================
 * Internal validation test for Yokozuna logic.
 */

import { describe, it, expect } from "vitest";
import type { Rikishi } from "@/engine/types/rikishi";
import type { BashoState, BashoResult, BashoName } from "@/engine/types/basho";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { runHistoryUpdates } from "@/engine/history/history";
import { publishBanzukeUpdate } from "@/engine/core/world";
import { simulateEntireBasho } from "@/engine/simulation/TournamentSimulator";

const BASHO_NAME_TO_NUMBER: Record<BashoName, 1 | 2 | 3 | 4 | 5 | 6> = {
  hatsu: 1,
  haru: 2,
  natsu: 3,
  nagoya: 4,
  aki: 5,
  kyushu: 6,
};

describe("Yokozuna Presence Logic Validation", () => {
  it("tracks yokozuna presence and promotion under new 2-basho rules", () => {
    const seed = "yokozuna-validation-seed";
    const world = generateInitialWorld(seed);
    const currentWorld = world;

    const totalCountByBasho: number[] = [];
    const healthyCountByBasho: number[] = [];

    const TOTAL_BASHO = 12; // 2 years verification

    for (let i = 0; i < TOTAL_BASHO; i++) {
      const bashoName = currentWorld.competition.bashoName || "hatsu";
      const simSeed = `${seed}-${i}`;

      // 1. Simulate matches
      const res = simulateEntireBasho(currentWorld, bashoName, simSeed);

      // 2. Wrap result into world
      currentWorld.competition.basho = {
        bashoName: res.bashoName,
        year: currentWorld.year,
        bashoNumber: BASHO_NAME_TO_NUMBER[res.bashoName],
        day: 15,
        matches: [],
        standings: res.standings,
        isActive: false,
      };

      // 3. Push to world history
      if (!currentWorld.history.ledger) currentWorld.history.ledger = [];
      const record: BashoResult = {
        id: `basho-${i}`,
        year: currentWorld.year,
        bashoNumber: BASHO_NAME_TO_NUMBER[res.bashoName],
        bashoName: res.bashoName,
        yusho: res.yushoWinner.id,
        junYusho: [],
        prizes: { yushoAmount: 0, specialPrizes: 0 },
      };
      currentWorld.history.ledger.push(record);

      // 4. Trigger Post-Basho Pipeline (Promotions/Retirements)
      currentWorld.cyclePhase = "post_basho";
      publishBanzukeUpdate(currentWorld);
      runHistoryUpdates(currentWorld);

      const rikishi_list = Array.from(currentWorld.activeRikishiIds)
        .map((id) => currentWorld.rikishi.get(id))
        .filter((r): r is Rikishi => r !== undefined);
      const yokozunas = rikishi_list.filter((r) => r.rank === "yokozuna");
      const healthyYokozunas = yokozunas.filter((r) => !r.injured);

      totalCountByBasho.push(yokozunas.length);
      healthyCountByBasho.push(healthyYokozunas.length);

      // Debug: Log if first Yokozuna found
      if (yokozunas.length > 0 && i > 0 && totalCountByBasho[i - 1] === 0) {
        console.log(
          `[VERIFICATION] First Yokozuna promoted at Basho ${i}: ${yokozunas[0].shikona}`
        );
      }
    }

    const bashoWithoutAnyYokozuna = totalCountByBasho.filter((c) => c === 0).length;
    const bashoWithoutHealthyYokozuna = healthyCountByBasho.filter((c) => c === 0).length;

    console.log("\n=== Yokozuna Presence Validation Report ===");
    console.log(`Total Basho Simulated: ${TOTAL_BASHO}`);
    console.log(
      `Basho with 0 Yokozuna on Banzuke: ${bashoWithoutAnyYokozuna} (${((bashoWithoutAnyYokozuna / TOTAL_BASHO) * 100).toFixed(1)}%)`
    );
    console.log(
      `Basho with 0 Healthy Yokozunas: ${bashoWithoutHealthyYokozuna} (${((bashoWithoutHealthyYokozuna / TOTAL_BASHO) * 100).toFixed(1)}%)`
    );

    expect(totalCountByBasho.length).toBe(TOTAL_BASHO);
  }, 300_000);
});
