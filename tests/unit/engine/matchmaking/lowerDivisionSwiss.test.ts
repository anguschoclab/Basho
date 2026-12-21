import { describe, it, expect } from "vitest";
import { buildLowerDivisionSwiss } from "@/engine/matchmaking/index";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import type { BashoState } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";
import type { RivalriesState } from "@/constants/engine/rivalry";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function setStandings(
  basho: BashoState,
  records: Record<string, { wins: number; losses: number }>
) {
  for (const [id, record] of Object.entries(records)) {
    basho.standings.set(id, record);
  }
}

function mk(id: string, overrides: Partial<Rikishi> = {}): Rikishi {
  return mockRikishi(id, {
    id,
    division: "makushita",
    rank: "makushita",
    ...overrides,
  });
}

const OPTS = { seed: "test-lower-swiss", division: "makushita" as const };

// ---------------------------------------------------------------------------
// Pool filtering
// ---------------------------------------------------------------------------

describe("buildLowerDivisionSwiss — pool filtering", () => {
  it("excludes kyujo, retired, and other-division rikishi (injured still compete)", () => {
    const active1 = mk("mk-1", { rankNumber: 1 });
    const active2 = mk("mk-2", { rankNumber: 2 });
    const kyujo = mk("mk-3", { isKyujo: true });
    const injured = mk("mk-4", { injured: true });
    const retired = mk("mk-5", { isRetired: true });
    const makuuchi = mockRikishi("mk-6", { id: "mk-6", division: "makuuchi" });

    const basho = MockFactory.createBasho({ day: 1 });
    const pairings = buildLowerDivisionSwiss(
      basho,
      [active1, active2, kyujo, injured, retired, makuuchi],
      OPTS
    );

    // W-A: injured-but-not-kyujo rikishi keep fighting — the pool holds
    // active1 + active2 + injured (3) → one pairing + one unpaired bye.
    // kyujo/retired/makuuchi are excluded from the pool entirely.
    expect(pairings).toHaveLength(1);
    expect([pairings[0].eastId, pairings[0].westId].sort()).toEqual(["mk-1", "mk-4"]);
  });

  it("an injured rikishi who withdraws (isKyujo) leaves the pool", () => {
    const active1 = mk("mk-1", { rankNumber: 1 });
    const active2 = mk("mk-2", { rankNumber: 2 });
    const withdrawn = mk("mk-3", { injured: true, isKyujo: true });

    const basho = MockFactory.createBasho({ day: 1 });
    const pairings = buildLowerDivisionSwiss(basho, [active1, active2, withdrawn], OPTS);

    expect(pairings).toHaveLength(1);
    expect([pairings[0].eastId, pairings[0].westId].sort()).toEqual(["mk-1", "mk-2"]);
  });
});

// ---------------------------------------------------------------------------
// Phase dispatch
// ---------------------------------------------------------------------------

describe("buildLowerDivisionSwiss — phase dispatch", () => {
  it("tags rank-proximity pairings on day 1", () => {
    const r1 = mk("mk-1", { rankNumber: 1 });
    const r2 = mk("mk-2", { rankNumber: 2 });

    const basho = MockFactory.createBasho({ day: 1 });
    const pairings = buildLowerDivisionSwiss(basho, [r1, r2], OPTS);

    expect(pairings).toHaveLength(1);
    expect(pairings[0].reasons).toContain("rank_proximity");
  });

  it("pairs same-record rikishi within win buckets on day 4", () => {
    const a1 = mk("a1", { rankNumber: 1 });
    const a2 = mk("a2", { rankNumber: 2 });
    const b1 = mk("b1", { rankNumber: 3 });
    const b2 = mk("b2", { rankNumber: 4 });

    const basho = MockFactory.createBasho({ day: 4 });
    setStandings(basho, {
      a1: { wins: 2, losses: 1 },
      a2: { wins: 2, losses: 1 },
      b1: { wins: 1, losses: 2 },
      b2: { wins: 1, losses: 2 },
    });

    const pairings = buildLowerDivisionSwiss(basho, [a1, a2, b1, b2], OPTS);
    const keys = pairings.map((p) => [p.eastId, p.westId].sort().join("-"));

    expect(keys).toContain("a1-a2");
    expect(keys).toContain("b1-b2");
  });
});

// ---------------------------------------------------------------------------
// Drama labels (applyLowerDivisionDramaLabels)
// ---------------------------------------------------------------------------

describe("buildLowerDivisionSwiss — drama labels", () => {
  it("labels a day-13 3-3 bout as kachi_koshi_priority + drama_make_or_break", () => {
    const r1 = mk("mk-1", { rankNumber: 1 });
    const r2 = mk("mk-2", { rankNumber: 2 });

    const basho = MockFactory.createBasho({ day: 13 });
    setStandings(basho, {
      "mk-1": { wins: 3, losses: 3 },
      "mk-2": { wins: 3, losses: 3 },
    });

    const pairings = buildLowerDivisionSwiss(basho, [r1, r2], OPTS);

    expect(pairings).toHaveLength(1);
    expect(pairings[0].reasons).toContain("kachi_koshi_priority");
    expect(pairings[0].reasons).toContain("drama_make_or_break");
  });

  it("labels a day-5 contender matchup as drama_yusho_decider", () => {
    const r1 = mk("mk-1", { rankNumber: 1 });
    const r2 = mk("mk-2", { rankNumber: 2 });

    const basho = MockFactory.createBasho({ day: 5 });
    setStandings(basho, {
      "mk-1": { wins: 4, losses: 0 },
      "mk-2": { wins: 4, losses: 0 },
    });

    const pairings = buildLowerDivisionSwiss(basho, [r1, r2], OPTS);

    expect(pairings).toHaveLength(1);
    expect(pairings[0].reasons).toContain("drama_yusho_decider");
  });

  it("appends no drama_ label when no drama context applies", () => {
    const r1 = mk("mk-1", { rankNumber: 10 });
    const r2 = mk("mk-2", { rankNumber: 11 });

    const basho = MockFactory.createBasho({ day: 1 });
    const pairings = buildLowerDivisionSwiss(basho, [r1, r2], OPTS);

    expect(pairings).toHaveLength(1);
    expect(pairings[0].reasons.some((r) => r.startsWith("drama_"))).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Rivalry heat — opt-in via rivalriesState (juryo crossover passes it; the
// true lower-division caller deliberately does not — see swissShared.tryPair)
// ---------------------------------------------------------------------------

describe("buildLowerDivisionSwiss — rivalry heat option", () => {
  function hotPair(aId: string, bId: string, heat = 60): RivalriesState {
    const key = aId < bId ? `${aId}|${bId}` : `${bId}|${aId}`;
    const [a, b] = aId < bId ? [aId, bId] : [bId, aId];
    return {
      version: "1.0.0",
      pairs: {
        [key]: {
          key,
          aId: a,
          bId: b,
          heat,
          meetings: 10,
          lastMetWeek: 5,
          aWins: 5,
          bWins: 5,
          closeness: 50,
          spite: 30,
          tone: "grudge",
          triggers: {},
          sameHeya: false,
        },
      },
    };
  }

  it("flags a pairing as rivalry_heat when the pair's heat clears the threshold", () => {
    const r1 = mk("mk-1", { rankNumber: 1 });
    const r2 = mk("mk-2", { rankNumber: 2 });

    const basho = MockFactory.createBasho({ day: 1 });
    const pairings = buildLowerDivisionSwiss(basho, [r1, r2], {
      ...OPTS,
      rivalriesState: hotPair("mk-1", "mk-2"),
    });

    expect(pairings).toHaveLength(1);
    expect(pairings[0].reasons).toContain("rivalry_heat");
  });

  it("does NOT apply the bonus without rivalriesState — the default lower-division call", () => {
    const r1 = mk("mk-1", { rankNumber: 1 });
    const r2 = mk("mk-2", { rankNumber: 2 });

    const basho = MockFactory.createBasho({ day: 1 });
    const pairings = buildLowerDivisionSwiss(basho, [r1, r2], OPTS);

    expect(pairings).toHaveLength(1);
    expect(pairings[0].reasons).not.toContain("rivalry_heat");
  });

  it("ignores pairs below the tension threshold even when rivalriesState is passed", () => {
    const r1 = mk("mk-1", { rankNumber: 1 });
    const r2 = mk("mk-2", { rankNumber: 2 });

    const basho = MockFactory.createBasho({ day: 1 });
    const pairings = buildLowerDivisionSwiss(basho, [r1, r2], {
      ...OPTS,
      rivalriesState: hotPair("mk-1", "mk-2", 20),
    });

    expect(pairings).toHaveLength(1);
    expect(pairings[0].reasons).not.toContain("rivalry_heat");
  });
});
