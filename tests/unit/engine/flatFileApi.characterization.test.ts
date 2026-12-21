/**
 * Golden-master characterization for flat-file exports that Phase-2 moves into
 * their sibling directories (lifecycle.ts → lifecycle/, shikona.ts → shikona/):
 *   checkRetirement, generateShikona, generateRikishiName, generateOyakataName
 * Plus banzuke.ts non-barrel exports (compareBanzuke, computeVariableSanyakuCounts).
 *
 * Written BEFORE the moves; must pass unchanged after (import paths will be
 * updated to the new module locations in the same commit as the move).
 */
import { describe, it, expect } from "vitest";
import { checkRetirement } from "@/engine/lifecycle/retirementCheck";
import { generateShikona, generateRikishiName } from "@/engine/shikona/generateShikona";
import { generateOyakataName } from "@/engine/shikona/oyakataNames";
import { compareBanzuke } from "@/engine/banzuke/banzukeOps";
import { computeVariableSanyakuCounts } from "@/engine/banzuke/banzukeQuota";
import { SeededRNG } from "@/engine/core/rng";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";
import type { BanzukeEntry, BashoPerformance, BanzukeSnapshot, Division, Rank, RankPosition, Side } from "@/engine/types/banzuke";
import { isNumberedRank } from "@/engine/types/banzuke";

describe("checkRetirement — golden master", () => {
  const cases: Array<[label: string, birthYear: number, overrides: Partial<Rikishi>]> = [
    ["young-healthy", 2005, {}],
    [
      "young-career-injury",
      2005,
      { injured: true, injuryWeeksRemaining: 60, injuryStatus: { type: "strain", severity: "serious", weeksRemaining: 60 } },
    ],
    ["age-27", 1999, {}],
    ["age-30-decline", 1996, {}],
    ["age-35", 1991, {}],
    ["age-40", 1986, {}],
    ["yokozuna-33", 1993, { rank: "yokozuna" }],
    ["intai-announced", 1995, { intaiAnnouncementWeek: 1 } as Partial<Rikishi>],
  ];
  for (const [label, birthYear, ov] of cases) {
    it(`${label}`, () => {
      const r = mockRikishi(`r-${label}`, { birthYear, ...ov });
      expect(checkRetirement(r, 2026, "seed-A", 1)).toMatchSnapshot();
      expect(checkRetirement(r, 2026, "seed-B", 1)).toMatchSnapshot();
    });
  }
});

describe("shikona.ts names — golden master", () => {
  it("generateShikona across configs", () => {
    const out = [
      generateShikona("s1"),
      generateShikona("s2", { heyaId: "heya-1" }),
      generateShikona("s3", { heyaPrefix: "Isegahama" }),
      generateShikona("s4", { nationality: "MN" }),
      generateShikona("s5", { rank: "yokozuna" }),
      generateShikona("s1", { rng: new SeededRNG("fixed") }),
    ];
    expect(out).toMatchSnapshot();
  });

  it("generateRikishiName / generateOyakataName seeded", () => {
    expect([
      generateRikishiName("n1"),
      generateRikishiName("n2"),
      generateOyakataName("o1"),
      generateOyakataName("o2"),
      generateRikishiName("n1", new SeededRNG("alt")),
    ]).toMatchSnapshot();
  });
});

describe("banzuke.ts flat exports — golden master", () => {
  function entry(
    id: string,
    rank: Rank,
    rankNumber: number | undefined,
    side: Side,
    division: Division = "makuuchi"
  ): BanzukeEntry {
    const position: RankPosition = isNumberedRank(rank)
      ? { rank, rankNumber: rankNumber ?? 1, side }
      : { rank, rankNumber: undefined, side };
    return { rikishiId: id, position, division };
  }
  function snap(
    ids: string[],
    ranks: Array<[Rank, number | undefined, Side]>,
    division: Division = "makuuchi"
  ): BanzukeSnapshot {
    const assignments = ids.map((id, i) => {
      const [rank, rankNumber, side] = ranks[i];
      const position: RankPosition = isNumberedRank(rank)
        ? { rank, rankNumber: rankNumber ?? 1, side }
        : { rank, rankNumber: undefined, side };
      return { rikishiId: id, position };
    });
    const emptyDivision = (d: Division) => ({ division: d, slots: [], assignments: [] });
    const divisions: BanzukeSnapshot["divisions"] = {
      makuuchi: emptyDivision("makuuchi"),
      juryo: emptyDivision("juryo"),
      makushita: emptyDivision("makushita"),
      sandanme: emptyDivision("sandanme"),
      jonidan: emptyDivision("jonidan"),
      jonokuchi: emptyDivision("jonokuchi"),
    };
    divisions[division] = { division, slots: [], assignments };
    return {
      year: 2026,
      bashoNumber: 1,
      divisions,
    };
  }

  it("compareBanzuke movement classification", () => {
    const prev = snap(
      ["r1", "r2", "r3"],
      [
        ["maegashira", 1, "east"],
        ["maegashira", 2, "east"],
        ["maegashira", 3, "east"],
      ]
    );
    const curr = snap(
      ["r1", "r2", "r4"],
      [
        ["komusubi", undefined, "east"],
        ["maegashira", 5, "west"],
        ["maegashira", 1, "east"],
      ]
    );
    const rikishiMap = new Map([
      ["r1", mockRikishi("r1")],
      ["r2", mockRikishi("r2")],
      ["r4", mockRikishi("r4")],
    ]);
    expect(compareBanzuke(curr, prev, rikishiMap)).toMatchSnapshot();
    expect(compareBanzuke(curr, null, rikishiMap)).toMatchSnapshot();
  });

  it("computeVariableSanyakuCounts", () => {
    const entries = [
      entry("y1", "yokozuna", undefined, "east"),
      entry("o1", "ozeki", undefined, "east"),
      entry("o2", "ozeki", undefined, "west"),
      entry("s1", "sekiwake", undefined, "east"),
      entry("k1", "komusubi", undefined, "east"),
      entry("m1", "maegashira", 1, "east"),
    ];
    const perf = new Map<string, BashoPerformance>([
      [
        "o1",
        { rikishiId: "o1", wins: 13, losses: 2, absences: 0, promoteToYokozuna: true },
      ],
      ["s1", { rikishiId: "s1", wins: 12, losses: 3, absences: 0 }],
      ["k1", { rikishiId: "k1", wins: 9, losses: 6, absences: 0 }],
      ["m1", { rikishiId: "m1", wins: 14, losses: 1, absences: 0 }],
    ]);
    expect(computeVariableSanyakuCounts(entries, perf, new Set(["o2"]))).toMatchSnapshot();
  });
});
