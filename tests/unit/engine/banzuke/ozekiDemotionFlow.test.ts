import { describe, it, expect } from "vitest";
import { updateBanzuke } from "@/engine/banzuke/banzukeOps";
import type { BanzukeEntry, BashoPerformance, Division, RankPosition } from "@/engine/types/banzuke";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import { assertDefined } from "@tests/helpers/assertions";

function makeEntry(
  id: string,
  position: RankPosition,
  division: Division = "makuuchi"
): BanzukeEntry {
  return { rikishiId: id, position, division };
}

describe("ozeki demotion flow — demoted ozeki not re-seated in ozeki slot", () => {
  it("a demoted ozeki is assigned to sekiwake or below, not re-seated as ozeki", () => {
    // 2 ozeki: one stays (o1), one is demoted (o2)
    // The demoted ozeki (o2) should NOT appear in an ozeki slot in the new banzuke
    const entries: BanzukeEntry[] = [
      makeEntry("o1", { rank: "ozeki", side: "east" }),
      makeEntry("o2", { rank: "ozeki", side: "west" }),
      makeEntry("s1", { rank: "sekiwake", side: "east" }),
      makeEntry("s2", { rank: "sekiwake", side: "west" }),
      makeEntry("k1", { rank: "komusubi", side: "east" }),
      makeEntry("k2", { rank: "komusubi", side: "west" }),
      makeEntry("m1", { rank: "maegashira", rankNumber: 1, side: "east" }),
      makeEntry("m2", { rank: "maegashira", rankNumber: 2, side: "west" }),
      makeEntry("m3", { rank: "maegashira", rankNumber: 3, side: "east" }),
      makeEntry("m4", { rank: "maegashira", rankNumber: 4, side: "west" }),
    ];

    // o2 has a second consecutive make-koshi → demoted
    const perfById = new Map<string, BashoPerformance>([
      ["o1", { rikishiId: "o1", wins: 10, losses: 5, absences: 0 }],
      ["o2", { rikishiId: "o2", wins: 5, losses: 10, absences: 0 }],
      ["s1", { rikishiId: "s1", wins: 8, losses: 7, absences: 0 }],
      ["s2", { rikishiId: "s2", wins: 8, losses: 7, absences: 0 }],
    ]);

    const world = makeMockWorld();
    world.competition.ozekiKadoban = {
      o1: { isKadoban: false, consecutiveMakeKoshi: 0 },
      o2: { isKadoban: true, consecutiveMakeKoshi: 1 },
    };

    for (const e of entries) {
      world.rikishi.set(
        e.rikishiId,
        mockRikishi(e.rikishiId, {
          rank: e.position.rank,
          division: e.division,
          heyaId: "heya-1",
        })
      );
    }

    const result = updateBanzuke(entries, perfById, world, world.competition.ozekiKadoban);

    // Find where o2 was placed
    const o2Entry = result.newBanzuke.find((e) => e.rikishiId === "o2");
    expect(assertDefined(o2Entry).position.rank).not.toBe("ozeki");
  });
});
