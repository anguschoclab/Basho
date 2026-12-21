/**
 * sekitoriSwissGolden.characterization.test.ts
 * ============================================
 * Golden-master capture of CURRENT sekitori torikumi output, written BEFORE
 * the swissCore extraction. Post-refactor gate: output must be byte-identical
 * after normalizing away ONLY the newly-unified "rank_proximity" reason tag
 * (the single sanctioned sekitori diff). Any other drift is a regression.
 */
import { describe, it, expect } from "vitest";
import { buildSwissTorikumi } from "@/engine/matchmaking/index";
import type { MatchPairing } from "@/engine/matchmaking/MatchmakingPhases";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import type { BashoState } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Rank } from "@/engine/types/banzuke";

/** Strip the sole sanctioned additive tag before comparison. */
function normalize(pairings: MatchPairing[]) {
  return pairings.map((p) => ({
    eastId: p.eastId,
    westId: p.westId,
    score: p.score,
    reasons: p.reasons.filter((r) => r !== "rank_proximity"),
  }));
}

function upperDeck(): Rikishi[] {
  const mk = (
    id: string,
    rank: Rank,
    rankNumber: number | undefined,
    side: "east" | "west",
    heya: string
  ) =>
    mockRikishi(id, {
      id,
      rank,
      rankNumber,
      side,
      heyaId: heya,
      division: "makuuchi",
    });
  return [
    mk("y1", "yokozuna", 1, "east", "h-y1"),
    mk("o1", "ozeki", 1, "east", "h-o1"),
    mk("s1", "sekiwake", 1, "east", "h-s1"),
    mk("k1", "komusubi", 1, "east", "h-k1"),
    mk("m1", "maegashira", 1, "east", "h-m1"),
    mk("m2", "maegashira", 2, "west", "h-m2"),
    mk("m3", "maegashira", 3, "east", "h-m3"),
    mk("m4", "maegashira", 4, "west", "h-m4"),
    mk("m5", "maegashira", 5, "east", "h-m5"),
    mk("m6", "maegashira", 6, "west", "h-m6"),
  ];
}

function withStandings(basho: BashoState, pool: Rikishi[], winsOf: (id: string) => number) {
  for (const r of pool) {
    const wins = winsOf(r.id);
    basho.standings.set(r.id, { wins, losses: Math.max(0, basho.day - 1 - wins) });
  }
}

describe("sekitori swiss golden master — pre-extraction capture", () => {
  for (const day of [1, 2, 5, 7]) {
    it(`phase1 day ${day}`, () => {
      const pool = upperDeck();
      const basho = MockFactory.createBasho({ day });
      withStandings(basho, pool, () => 0);
      const pairings = buildSwissTorikumi(basho, pool, { seed: `gold-${day}`, day });
      expect(normalize(pairings)).toMatchSnapshot();
    });
  }

  for (const day of [8, 12]) {
    it(`phase2 day ${day} — win buckets + hot-streak/yokozuna hooks`, () => {
      const pool = upperDeck();
      const basho = MockFactory.createBasho({ day });
      // y1 unbeaten (hot-streak shape), others spread across buckets
      withStandings(basho, pool, (id) =>
        id === "y1" ? day - 1 : Math.max(0, day - 3 - "o1s1k1m1m2".indexOf(id) / 2)
      );
      const pairings = buildSwissTorikumi(basho, pool, { seed: `gold-${day}`, day });
      expect(normalize(pairings)).toMatchSnapshot();
    });
  }

  for (const day of [13, 14, 15]) {
    it(`day ${day} — kore-yori / senshuraku`, () => {
      const pool = upperDeck();
      const basho = MockFactory.createBasho({ day });
      withStandings(basho, pool, (id) => (id === "y1" ? day - 2 : day - 4));
      const pairings = buildSwissTorikumi(basho, pool, { seed: `gold-${day}`, day });
      expect(normalize(pairings)).toMatchSnapshot();
    });
  }
});
