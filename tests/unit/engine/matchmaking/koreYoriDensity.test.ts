import { describe, it, expect } from "vitest";
import { buildSwissTorikumi } from "@/engine/matchmaking/SwissAlgorithm";
import { makeMockBasho } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";
import type { Rank } from "@/engine/types/banzuke";
import { assertDefined } from "@tests/helpers/assertions";

/**
 * Torikumi-realism audit Fix 4b — kore-yori sanyaku density. The elite block
 * was yokozuna/ozeki-only, so with two ozeki whose mutual bout is reserved
 * for senshuraku, days 13–14 had an EMPTY block: sekiwake/komusubi fell
 * into the open Swiss pool and sanyaku spent the final days facing
 * mid-maegashira (measured 0–22% elite opposition vs real life's heavy
 * intra-sanyaku final stretch). Real kore-yori includes the full sanyaku.
 * Red until the block widens.
 */

function mk(id: string, rank: Rank, rankNumber: number, side: "east" | "west", wins: number): Rikishi {
  return mockRikishi(id, {
    division: "makuuchi",
    rank,
    rankNumber,
    side,
  });
}

describe("kore-yori sanyaku density", () => {
  it("ozeki face sekiwake/komusubi on day 13-14 when the ozeki-ozeki finale is reserved", () => {
    const roster: Rikishi[] = [
      mk("o1e", "ozeki", 1, "east", 9),
      mk("o1w", "ozeki", 1, "west", 10),
      mk("s1e", "sekiwake", 1, "east", 8),
      mk("s1w", "sekiwake", 1, "west", 6),
      mk("k1e", "komusubi", 1, "east", 7),
      mk("k1w", "komusubi", 1, "west", 5),
      mk("m1", "maegashira", 1, "east", 8),
      mk("m2", "maegashira", 2, "east", 7),
    ];
    const basho = makeMockBasho({ day: 13 });
    for (const r of roster) {
      const wins = Number(r.id === "o1e" ? 9 : r.id === "o1w" ? 10 : r.id === "s1e" ? 8 : r.id === "s1w" ? 6 : r.id === "k1e" ? 7 : r.id === "k1w" ? 5 : r.id === "m1" ? 8 : 7);
      basho.standings.set(r.id, { wins, losses: 12 - wins });
    }

    const pairings = buildSwissTorikumi(basho, roster, { seed: "kore-test", day: 13 });
    const pairs = pairings.map((p) => [p.eastId, p.westId].sort().join("|"));

    // The ozeki-ozeki finale stays reserved for day 15.
    expect(pairs).not.toContain("o1e|o1w");
    // But each ozeki must face a fellow sanyaku man, not a maegashira.
    const sanyaku = new Set(["o1e", "o1w", "s1e", "s1w", "k1e", "k1w"]);
    for (const ozeki of ["o1e", "o1w"]) {
      const bout = pairings.find((p) => p.eastId === ozeki || p.westId === ozeki);
      const opp = assertDefined(bout).eastId === ozeki ? assertDefined(bout).westId : assertDefined(bout).eastId;
      expect(sanyaku.has(opp), `${ozeki} opponent ${opp} should be sanyaku`).toBe(true);
    }
  });
});
