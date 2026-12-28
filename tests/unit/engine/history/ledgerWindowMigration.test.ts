/**
 * ledgerWindowMigration.test.ts
 * ==============================
 * D27-R3 contract tests — ledger-window migration invariants.
 *
 * The basho ledger's hot window is being tightened (HISTORY_MAX_ENTRIES 500
 * binds at year 83 — decorative at any real horizon) because cold storage
 * archives the full BashoResult substrate at basho time. The prerequisite is
 * that the three deep-scan consumers stop reading career depth from the
 * windowed ledger and read it from the incrementally-maintained, persistently
 * complete historyIndex instead:
 *
 *   - hallOfFame.processChampions (yusho counting, yearly)
 *   - planOutcomes.countYushoWins (NPC plan metrics)
 *   - hofProjection yushoList (HoF page projection)
 *
 * These tests pin the post-migration semantics: yusho that have windowed out
 * of the hot ledger must still count, because the index carries every basho
 * ever published in a faithful world. Red pre-migration (consumers scan only
 * the ledger), green post.
 */

import { describe, it, expect } from "vitest";
import {
  createRikishiFixture,
  createHeyaFixture,
  createWorldFixture,
} from "@tests/helpers/utils/factoryCore";
import { processYearEndInduction } from "@/engine/history/hallOfFame";
import { computePlanBaseline } from "@/engine/npc/planOutcomes";
import { projectHOFUIDigest } from "@/presenters/projections/hofProjection";
import { makeBashoKey, createEmptyHistoryIndex } from "@/engine/history/historyIndex";
import type { BashoHistorySummary } from "@/engine/history/historyIndex";
import type { BashoName } from "@/engine/types/basho";
import type { WorldState } from "@/engine/types/world";
import type { HallOfFameState, HoFInductee } from "@/engine/history/hallOfFame";

const BASHO_NAMES: BashoName[] = ["hatsu", "haru", "natsu", "nagoya", "aki", "kyushu"];

function summaryFor(year: number, bashoNumber: 1 | 2 | 3 | 4 | 5 | 6, yusho: string): BashoHistorySummary {
  return {
    bashoKey: makeBashoKey(year, bashoNumber),
    year,
    bashoNumber,
    bashoName: BASHO_NAMES[bashoNumber - 1],
    yusho,
    junYusho: [],
    hasBanzukeSnapshot: false,
    sortKey: `${year}-${bashoNumber}`,
  };
}

/** World where `champId` won `yushoYears` championships that exist ONLY in
 *  the history index — the ledger carries one recent unrelated basho, so the
 *  championships have windowed out of any year-scale hot window. */
function worldWithWindowedYusho(champId: string, yushoCount: number): WorldState {
  const champ = createRikishiFixture(champId, {
    heyaId: "heya-a",
    rank: "yokozuna",
    careerWins: 400,
    careerLosses: 100,
  });
  const other = createRikishiFixture("other1", { heyaId: "heya-a", rank: "maegashira" });
  const heya = createHeyaFixture("heya-a", { rikishiIds: [champId, "other1"] });

  const idx = createEmptyHistoryIndex();
  // Championships across prior years — deep history, windowed out of the ledger
  for (let i = 0; i < yushoCount; i++) {
    const year = 2024 + Math.floor(i / 2);
    const bashoNumber = ((i % 2) + 1) as 1 | 2;
    const s = summaryFor(year, bashoNumber, champId);
    idx.basho[s.bashoKey] = s;
    idx.bashoKeys.push(s.bashoKey);
  }

  // The hot ledger's only entry: a recent basho the champion did NOT win
  const ledger = [
    {
      id: "2026-1",
      year: 2026,
      bashoNumber: 1 as const,
      bashoName: "hatsu" as const,
      yusho: "other1",
      junYusho: [],
      prizes: { yushoAmount: 10_000_000, specialPrizes: 2_000_000 },
    },
  ];

  return createWorldFixture({
    year: 2027,
    rikishi: new Map([
      [champId, champ],
      ["other1", other],
    ]),
    heyas: new Map([["heya-a", heya]]),
    history: ledger as never,
    historyIndex: idx,
  });
}

describe("D27-R3 — deep-history consumers read the persistent index, not the windowed ledger", () => {
  it("champion induction counts yusho that have windowed out of the ledger", () => {
    // CHAMPION_YUSHO_MIN is 3 — three index-only championships must induct
    const world = worldWithWindowedYusho("champ1", 3);
    const inductees = processYearEndInduction(world);
    const champion = inductees.find((i) => i.rikishiId === "champ1" && i.category === "champion");
    expect(champion).toBeDefined();
    expect(champion?.stats.yushoCount).toBe(3);
  });

  it("computePlanBaseline counts yusho that have windowed out of the ledger", () => {
    const world = worldWithWindowedYusho("champ1", 3);
    const baseline = computePlanBaseline(world, "heya-a");
    expect(baseline.yushoWins).toBe(3);
  });

  it("hofProjection yushoList surfaces yusho that have windowed out of the ledger", () => {
    const world = worldWithWindowedYusho("champ1", 2);
    const inductees: HoFInductee[] = [
      {
        rikishiId: "champ1",
        shikona: "Champ-zan",
        category: "champion",
        inductionYear: 2026,
        stats: { highestRank: "yokozuna", careerWins: 400, careerLosses: 100 },
      },
    ];
    const hof: HallOfFameState = {
      version: "1.0.0",
      lastProcessedYear: 2026,
      inductees,
      inducted: { "champ1::champion": true },
    };
    const worldWithHof = createWorldFixture({
      ...world,
      hallOfFame: hof,
    });
    const digest = projectHOFUIDigest(worldWithHof);
    const ind = digest.inductees.find((i) => i.rikishiId === "champ1");
    expect(ind?.yushoList).toHaveLength(2);
    expect(ind?.yushoList?.[0]).toMatchObject({ year: 2024 });
  });

  it("does not double-count when the same basho exists in both ledger and index", () => {
    // The hot window and the index overlap by design for recent bashos —
    // counting must source from exactly one of them.
    const world = worldWithWindowedYusho("champ1", 3);
    // Put one of the champion's winning bashos in the hot ledger too
    const ledgerEntry = {
      id: "2024-1",
      year: 2024,
      bashoNumber: 1 as const,
      bashoName: "hatsu" as const,
      yusho: "champ1",
      junYusho: [],
      prizes: { yushoAmount: 10_000_000, specialPrizes: 2_000_000 },
    };
    const overlapping = createWorldFixture({
      rikishi: world.rikishi,
      heyas: world.heyas,
      year: world.year,
      history: [ledgerEntry] as never,
      historyIndex: world.history.historyIndex,
    });
    const baseline = computePlanBaseline(overlapping, "heya-a");
    expect(baseline.yushoWins).toBe(3);
  });
});
