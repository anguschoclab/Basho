/**
 * swissCoreSurface.test.ts — pins the shared-core export surface and ordinal
 * goldens (messiness-audit dedup, Step 4). Red until swissCore.ts exists.
 * Extends the dedup-characterization W-series pattern for canonical surfaces.
 */
import { describe, it, expect } from "vitest";
import {
  swissBanzukeOrdinal,
  swissPairOrdinal,
  pairByProximity,
  pairWinBuckets,
} from "@/engine/matchmaking/swissCore";
import { rankSeniority } from "@/constants/engine/rankDisplay";

import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";
import type { Rank } from "@/engine/types/banzuke";

describe("swissCore export surface", () => {
  it("exports the unified ordinal and pairing machinery", () => {
    expect(typeof swissBanzukeOrdinal).toBe("function");
    expect(typeof swissPairOrdinal).toBe("function");
    expect(typeof pairByProximity).toBe("function");
    expect(typeof pairWinBuckets).toBe("function");
  });
});

describe("swissBanzukeOrdinal goldens", () => {
  const mk = (rank: Rank, rankNumber: number, side: "east" | "west") =>
    createRikishiFixture("x", { id: "x", rank, rankNumber, side });

  it("yokozuna east 1 is the lowest (highest-seniority) ordinal", () => {
    const y1e = swissBanzukeOrdinal(mk("yokozuna", 1, "east"));
    const jk15w = swissBanzukeOrdinal(mk("jonokuchi", 15, "west"));
    expect(y1e).toBeLessThan(jk15w);
  });

  it("base equals rankSeniority × 100 across the hierarchy", () => {
    for (const rank of ["yokozuna", "ozeki", "maegashira", "juryo", "makushita", "jonokuchi"] as Rank[]) {
      const ordinal = swissBanzukeOrdinal(mk(rank, 1, "east"));
      expect(ordinal - (1 * 2 + 0)).toBe(rankSeniority(rank) * 100);
    }
  });

  it("east sorts before west within the same rank number", () => {
    expect(swissBanzukeOrdinal(mk("makushita", 3, "east"))).toBeLessThan(
      swissBanzukeOrdinal(mk("makushita", 3, "west"))
    );
  });

  it("juryo outranks makushita (the crossover-pool inversion fix)", () => {
    expect(swissBanzukeOrdinal(mk("juryo", 14, "west"))).toBeLessThan(
      swissBanzukeOrdinal(mk("makushita", 1, "east"))
    );
  });
});

describe("swissPairOrdinal — even-day west priority", () => {
  const mk = (side: "east" | "west") =>
    createRikishiFixture("x", { id: "x", rank: "maegashira", rankNumber: 5, side });

  it("odd days order east-before-west, even days flip", () => {
    const east = mk("east");
    const west = mk("west");
    expect(swissPairOrdinal(east, 1)).toBeLessThan(swissPairOrdinal(west, 1));
    expect(swissPairOrdinal(west, 2)).toBeLessThan(swissPairOrdinal(east, 2));
    expect(swissPairOrdinal(east, 1)).toBe(swissBanzukeOrdinal(east));
  });
});
