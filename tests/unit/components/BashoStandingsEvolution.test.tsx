import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { computeStandingsEvolution } from "@/components/basho/computeStandingsEvolution";
import type { BoutResult, MatchSchedule } from "@/engine/types/basho";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";

/**
 * WS3 — the chart must derive from the canonical flat `matches` array
 * (MatchSchedule.day + MatchSchedule.result), which is the shape the live
 * engine actually writes. The legacy `results: BoutResult[][]` field has
 * no writer anywhere in the codebase, so the chart was permanently empty
 * ("available after Day 2" on Day 6+).
 */

vi.mock("@tanstack/react-router", async () =>
  (await import("@tests/helpers/routerMock")).createTanStackRouterMock()
);

vi.mock("recharts", () => ({
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    LineChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    Line: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    Legend: () => null,
  }));

function makeResult(winnerId: string, loserId: string): BoutResult {
  return {
    boutId: `bout-${winnerId}-${loserId}`,
    winner: "east",
    winnerRikishiId: winnerId,
    loserRikishiId: loserId,
    kimarite: "yorikiri",
    kimariteName: "Yorikiri",
    stance: "belt-dominant",
    tachiaiWinner: "east",
    duration: 5,
    upset: false,
    kenshoEnvelopes: 0,
    momentumScore: 0,
    inBoutInjury: null,
    isTimeout: false,
    log: [],
  };
}

function makeMatch(
  day: number,
  winnerId: string,
  loserId: string,
  opts: { resolved?: boolean; isMaezumoBout?: boolean } = {}
): MatchSchedule {
  const { resolved = true, isMaezumoBout } = opts;
  return {
    boutId: `m-d${day}-${winnerId}-${loserId}`,
    day,
    eastRikishiId: winnerId,
    westRikishiId: loserId,
    result: resolved ? makeResult(winnerId, loserId) : undefined,
    ...(isMaezumoBout ? { isMaezumoBout: true } : {}),
  };
}

function makeRikishiMap(ids: string[]) {
  return new Map(
    ids.map((id, i) => [
      id,
      { id, shikona: `R${i}-${id}`, rank: "maegashira", division: "makuuchi" },
    ])
  ) as Map<string, { id: string; shikona: string; rank: string; division: string }>;
}

describe("computeStandingsEvolution — matches-derived (WS3)", () => {
  it("computes cumulative wins per day for top rikishi", () => {
    const basho = {
      day: 4,
      matches: [
        makeMatch(1, "r1", "r2"),
        makeMatch(1, "r3", "r4"),
        makeMatch(2, "r1", "r3"),
        makeMatch(2, "r2", "r4"),
        makeMatch(3, "r1", "r4"),
        makeMatch(3, "r2", "r3"),
      ],
      standings: new Map([
        ["r1", { wins: 3, losses: 0 }],
        ["r2", { wins: 1, losses: 2 }],
        ["r3", { wins: 1, losses: 2 }],
        ["r4", { wins: 0, losses: 3 }],
      ]),
    };
    const rikishiMap = new Map([
      ["r1", { id: "r1", shikona: "Alpha", rank: "yokozuna", division: "makuuchi" }],
      ["r2", { id: "r2", shikona: "Beta", rank: "ozeki", division: "makuuchi" }],
      ["r3", { id: "r3", shikona: "Gamma", rank: "sekiwake", division: "makuuchi" }],
      ["r4", { id: "r4", shikona: "Delta", rank: "maegashira", division: "makuuchi" }],
    ]);

    const { data, topIds } = computeStandingsEvolution(basho, rikishiMap, 8);

    expect(topIds[0]).toBe("r1");
    expect(data.length).toBeGreaterThanOrEqual(3);
    expect(data[0].day).toBe(1);
    // Alpha (r1) wins once per day: cumulative 1, 2, 3 across the first three points
    expect(data[0].Alpha).toBe(1);
    expect(data[1].Alpha).toBe(2);
    expect(data[2].Alpha).toBe(3);
    // Delta (r4) never wins
    expect(data[2].Delta).toBe(0);
  });

  it("ignores unresolved matches (future or same-day unfinished bouts)", () => {
    const basho = {
      day: 3,
      matches: [
        makeMatch(1, "r1", "r2"),
        makeMatch(2, "r1", "r2", { resolved: false }),
        makeMatch(3, "r1", "r2", { resolved: false }),
      ],
      standings: new Map([
        ["r1", { wins: 1, losses: 0 }],
        ["r2", { wins: 0, losses: 1 }],
      ]),
    };

    const { data } = computeStandingsEvolution(basho, makeRikishiMap(["r1", "r2"]), 8);

    const r1Label = "R0-r1";
    expect(data[0][r1Label]).toBe(1);
    // Unresolved days add nothing — cumulative stays flat
    expect(data[1][r1Label]).toBe(1);
    expect(data[2][r1Label]).toBe(1);
  });

  it("excludes maezumo bouts even when resolved (they never write standings)", () => {
    const basho = {
      day: 2,
      matches: [
        makeMatch(1, "r1", "r2"),
        makeMatch(1, "r1", "r3", { isMaezumoBout: true }),
      ],
      standings: new Map([
        ["r1", { wins: 1, losses: 0 }],
        ["r2", { wins: 0, losses: 1 }],
        ["r3", { wins: 0, losses: 0 }],
      ]),
    };

    const { data } = computeStandingsEvolution(
      basho,
      makeRikishiMap(["r1", "r2", "r3"]),
      8
    );

    expect(data[0]["R0-r1"]).toBe(1);
  });

  it("returns empty when there are no resolved matches", () => {
    const basho = {
      day: 3,
      matches: [makeMatch(1, "r1", "r2", { resolved: false })],
      standings: new Map([
        ["r1", { wins: 0, losses: 0 }],
        ["r2", { wins: 0, losses: 0 }],
      ]),
    };

    const { data, topIds } = computeStandingsEvolution(basho, makeRikishiMap(["r1"]), 8);

    expect(data).toHaveLength(0);
    expect(topIds).toHaveLength(0);
  });

  it("returns empty when matches is absent entirely", () => {
    const basho = {
      day: 3,
      standings: new Map([["r1", { wins: 2, losses: 0 }]]),
    };

    const { data, topIds } = computeStandingsEvolution(basho, makeRikishiMap(["r1"]), 8);

    expect(data).toHaveLength(0);
    expect(topIds).toHaveLength(0);
  });

  it("returns empty data before day 2", () => {
    const basho = {
      day: 1,
      matches: [makeMatch(1, "r1", "r2")],
      standings: new Map([
        ["r1", { wins: 1, losses: 0 }],
        ["r2", { wins: 0, losses: 1 }],
      ]),
    };

    const { data, topIds } = computeStandingsEvolution(basho, new Map(), 8);

    expect(data).toHaveLength(0);
    expect(topIds).toHaveLength(0);
  });

  it("respects maxLines limit", () => {
    const standings = new Map<string, { wins: number; losses: number }>();
    const matches: MatchSchedule[] = [];
    for (let i = 0; i < 10; i++) {
      standings.set(`r${i}`, { wins: 10 - i, losses: i });
    }
    matches.push(makeMatch(1, "r0", "r1"), makeMatch(2, "r0", "r2"));

    const basho = { day: 2, matches, standings };
    const rikishiMap = new Map();
    for (let i = 0; i < 10; i++) {
      rikishiMap.set(`r${i}`, { id: `r${i}`, shikona: `R${i}`, rank: "maegashira", division: "makuuchi" });
    }

    const { topIds } = computeStandingsEvolution(basho, rikishiMap, 4);

    expect(topIds).toHaveLength(4);
    expect(topIds[0]).toBe("r0");
  });

  it("excludes standings entries missing from rikishiMap (division unknowable)", () => {
    // DELIBERATE REWRITE (§3 standings scoping): the old pin had such entries
    // charting under bare-id labels. Division scoping cannot classify them,
    // and the engine-wide rule is exclude-on-unknown — production rikishiMap
    // covers every standings entrant, so the gap only arises from stale data.
    const basho = {
      day: 2,
      matches: [makeMatch(1, "r1", "r2"), makeMatch(2, "r1", "r2")],
      standings: new Map([
        ["r1", { wins: 2, losses: 0 }],
        ["r2", { wins: 0, losses: 2 }],
      ]),
    };

    const { topIds } = computeStandingsEvolution(basho, new Map(), 8);

    expect(topIds).not.toContain("r1");
    expect(topIds).not.toContain("r2");
  });

  it("counts a makuuchi win over a cross-division callup toward the winner's line", () => {
    // DELIBERATE CORRECTION (§3 standings scoping): the old fixture had the
    // JURYO callup winning and charting — but a callup's win accrues to the
    // juryo race, never the makuuchi chart. The pin's real intent is that a
    // cross-division bout is not dropped from the makuuchi winner's line, so
    // the fixture now flips the winner: r-makuuchi beats the callup.
    const basho = {
      day: 2,
      matches: [
        {
          ...makeMatch(1, "r-makuuchi", "r-juryo"),
          crossDivisionCallupId: "r-juryo",
        } as MatchSchedule,
      ],
      standings: new Map([
        ["r-juryo", { wins: 0, losses: 1 }],
        ["r-makuuchi", { wins: 1, losses: 0 }],
      ]),
    };

    const rikishiMap = new Map([
      ["r-juryo", { id: "r-juryo", shikona: "Juryo", rank: "juryo", division: "juryo" }],
      ["r-makuuchi", { id: "r-makuuchi", shikona: "Maku", rank: "maegashira", division: "makuuchi" }],
    ]);
    const { data, topIds } = computeStandingsEvolution(basho, rikishiMap, 8);

    expect(topIds).toContain("r-makuuchi");
    expect(topIds).not.toContain("r-juryo");
    expect(data[0]["Maku"]).toBe(1);
  });
});

describe("BashoStandingsEvolution component (WS3)", () => {
  afterEach(() => {
    cleanup();
  });

  it("does NOT render the empty-state copy when matches have resolved results on day 2+", async () => {
    const { BashoStandingsEvolution } = await import(
      "@/components/basho/BashoStandingsEvolution"
    );
    const basho = {
      day: 3,
      matches: [makeMatch(1, "r1", "r2"), makeMatch(2, "r1", "r2")],
      standings: new Map([
        ["r1", { wins: 2, losses: 0 }],
        ["r2", { wins: 0, losses: 2 }],
      ]),
    };
    const rikishiMap = new Map([
      ["r1", createRikishiFixture("r1", { shikona: "Alpha", rank: "maegashira" })],
      ["r2", createRikishiFixture("r2", { shikona: "Beta", rank: "maegashira" })],
    ]);

    render(
      <BashoStandingsEvolution basho={basho} rikishiMap={rikishiMap} />
    );

    expect(screen.queryByText(/available after Day 2/i)).toBeNull();
  });

  it("renders the empty-state copy when no results exist yet", async () => {
    const { BashoStandingsEvolution } = await import(
      "@/components/basho/BashoStandingsEvolution"
    );
    const basho = {
      day: 1,
      matches: [] as MatchSchedule[],
      standings: new Map(),
    };

    render(<BashoStandingsEvolution basho={basho} rikishiMap={new Map()} />);

    expect(screen.queryByText(/available after Day 2/i)).toBeTruthy();
  });
});
