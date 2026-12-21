/**
 * Division-scoped standings — §3 flat-standings defect-class extinction (test-first RED).
 *
 * BashoState.standings is a single flat map across EVERY division, and the
 * divisions fight structurally different tournaments (makuuchi 15 bouts,
 * lower divisions 7). Any min/max/leader scan over the flat table compares
 * incomparable formats: makuuchi win totals dominate every scan, so
 * lower-division contention logic is dead-on-arrival and NPC plan
 * evaluation misfires. These pins use cross-division control tables — a
 * flat standings map deliberately contaminated with makuuchi-dominant
 * entries — proving each consumer scopes by rikishi division.
 *
 * Live-bug coverage:
 *  (a) lower-division yusho-decider drama — today the flat max is
 *      makuuchi-dominated so lower contenders are never within 1 win;
 *      the label never fires. LIVE bug.
 *  (c) planPrimaryMetricOrdinal yokozuna_push basho-leader bonus — a heya
 *      whose rikishi leads juryo is invisible under a makuuchi-dominated
 *      flat max. LIVE bug.
 *  (d) KihakuService yusho-contention wins — same suppression. LIVE bug.
 *  (e) standings-evolution projection — cross-division mixing makes the
 *      chart lines nonsense (7-win lower-division vs 13-win makuuchi).
 *      LIVE cosmetic bug.
 *  (b) makuuchi phaseContenders step-up — inert-in-practice today
 *      (makuuchi leaders always out-win the 7-bout ceiling) but pinned
 *      division-correct as insurance.
 */
import { describe, expect, it } from "vitest";
import { buildLowerDivisionSwiss } from "@/engine/matchmaking/index";
import { KihakuService } from "@/engine/governance/services/KihakuService";
import { planPrimaryMetricOrdinal } from "@/engine/npc/planOutcomes";
import { computeStandingsEvolution } from "@/components/basho/computeStandingsEvolution";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { BashoState, MatchSchedule } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";
import { assertDefined } from "@tests/helpers/assertions";

function makeResult(winnerId: string, loserId: string): import("@/engine/types/basho").BoutResult {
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

/** Makuuchi contamination for the flat table — 10 wins at day 7, unreachable in 7-bout formats. */
const MAKUUCHI_CONTAMINATION: Record<string, { wins: number; losses: number }> = {
  "maku-leader": { wins: 10, losses: 0 },
  "maku-chaser": { wins: 9, losses: 1 },
  "maku-mid": { wins: 5, losses: 5 },
};

describe("(a) lower-division yusho-decider drama fires despite makuuchi-dominated flat table", () => {
  it("two undefeated makushita contenders earn drama_yusho_decider on day 5+ with contamination present", () => {
    const a = mk("mk-a", { rankNumber: 1 });
    const b = mk("mk-b", { rankNumber: 2 });
    const filler: Rikishi[] = [];
    for (let i = 3; i <= 10; i++) filler.push(mk(`mk-f${i}`, { rankNumber: i }));

    const basho = MockFactory.createBasho({ day: 5 });
    setStandings(basho, {
      "mk-a": { wins: 4, losses: 0 },
      "mk-b": { wins: 4, losses: 0 },
      ...Object.fromEntries(filler.map((r) => [r.id, { wins: 2, losses: 2 }])),
      ...MAKUUCHI_CONTAMINATION,
    });

    const pairings = buildLowerDivisionSwiss(basho, [a, b, ...filler], {
      seed: "scoped-standings-lower",
      division: "makushita",
      day: 5,
    });

    const ab = pairings.find(
      (p) => [p.eastId, p.westId].sort().join("-") === "mk-a-mk-b"
    );
    expect(
      assertDefined(ab).reasons.some((r) => r === "drama_yusho_decider"),
      `expected drama_yusho_decider — the makuuchi 10-win entries must not suppress the lower-division race; reasons: ${assertDefined(ab).reasons.join(",")}`
    ).toBe(true);
  });
});

describe("(c) planPrimaryMetricOrdinal yokozuna_push — juryo leader counts under contamination", () => {
  it("a heya whose rikishi leads juryo earns the basho-leader bonus even with makuuchi entries dominating the flat max", () => {
    const world = makeMockWorld();
    const heya = mockHeya("h-juryo");
    world.heyas.set(heya.id, heya);
    const juryoLeader = mockRikishi("jr-lead", {
      division: "juryo",
      rank: "juryo",
      heyaId: heya.id,
    });
    world.rikishi.set(juryoLeader.id, juryoLeader);
    heya.rikishiIds = [juryoLeader.id];

    const makuuchiLeader = mockRikishi("mk-lead", {
      division: "makuuchi",
      rank: "yokozuna",
      heyaId: "h-other",
    });
    world.rikishi.set(makuuchiLeader.id, makuuchiLeader);

    const basho = MockFactory.createBasho({ day: 10 });
    basho.standings.set("jr-lead", { wins: 7, losses: 0 });
    basho.standings.set("mk-lead", { wins: 10, losses: 0 });
    world.competition = { ...world.competition, basho };

    const ordinal = planPrimaryMetricOrdinal(world, heya.id, "yokozuna_push");
    // countYushoWins is 0 — the entire ordinal is the leader bonus.
    expect(
      ordinal,
      "juryo leader must earn the +5 basho-leader bonus — the makuuchi 10-win flat max must not suppress him"
    ).toBe(5);
  });
});

describe("(d) KihakuService yusho-contention wins — division-scoped bar", () => {
  function boutOnDay(
    boutId: string,
    day: number,
    east: string,
    west: string,
    winner: string
  ): MatchSchedule {
    return {
      boutId,
      day,
      eastRikishiId: east,
      westRikishiId: west,
      result: makeResult(winner, winner === east ? west : east),
    } as MatchSchedule;
  }

  it("a juryo rikishi within 1 win of the JURYO leader counts contention wins despite makuuchi contamination", () => {
    // Juryo race: leader 8-1, focal rikishi 7-2 — within one. Makuuchi
    // entries run to 12 wins. The flat scan's best is 12, so today the
    // focal rikishi (7 wins) is never within 1 and counts nothing.
    const standings = new Map<string, { wins: number; losses: number }>([
      ["jr-focal", { wins: 7, losses: 2 }],
      ["jr-leader", { wins: 8, losses: 1 }],
      ["mk-leader", { wins: 12, losses: 0 }],
      ["mk-chaser", { wins: 11, losses: 1 }],
    ]);
    const matches: MatchSchedule[] = [
      boutOnDay("b12", 12, "jr-focal", "jr-x", "jr-focal"),
      boutOnDay("b13", 13, "jr-focal", "jr-y", "jr-focal"),
    ];

    const divisionLookup = new Map([
      ["jr-focal", { division: "juryo" as const }],
      ["jr-leader", { division: "juryo" as const }],
      ["mk-leader", { division: "makuuchi" as const }],
      ["mk-chaser", { division: "makuuchi" as const }],
    ]);
    const count = KihakuService.countYushoContentionWins("jr-focal", matches, standings, divisionLookup);
    expect(
      count,
      "juryo contention must be measured against the juryo leader, not the makuuchi-dominated flat max"
    ).toBe(2);
  });
});

describe("(e) computeStandingsEvolution — makuuchi-scoped lines", () => {
  it("lower-division entries never chart, even at perfect 7-0 over middling makuuchi records", () => {
    const matches: MatchSchedule[] = [
      {
        boutId: "d1-1",
        day: 1,
        eastRikishiId: "mk-yoko",
        westRikishiId: "mk-ozeki",
        result: makeResult("mk-yoko", "mk-ozeki"),
      } as MatchSchedule,
    ];
    const standings = new Map<string, { wins: number; losses: number }>([
      ["mk-yoko", { wins: 5, losses: 2 }],
      ["mk-ozeki", { wins: 4, losses: 3 }],
      ["mk-mae", { wins: 3, losses: 4 }],
      ["lower-perfect", { wins: 7, losses: 0 }],
      ["lower-chaser", { wins: 6, losses: 1 }],
    ]);
    const rikishiMap = new Map([
      ["mk-yoko", { id: "mk-yoko", shikona: "Yoko", rank: "yokozuna", division: "makuuchi" }],
      ["mk-ozeki", { id: "mk-ozeki", shikona: "Ozeki", rank: "ozeki", division: "makuuchi" }],
      ["mk-mae", { id: "mk-mae", shikona: "Mae", rank: "maegashira", division: "makuuchi" }],
      ["lower-perfect", { id: "lower-perfect", shikona: "LowPer", rank: "makushita", division: "makushita" }],
      ["lower-chaser", { id: "lower-chaser", shikona: "LowChase", rank: "makushita", division: "makushita" }],
    ]);

    const { topIds } = computeStandingsEvolution(
      { day: 8, matches, standings },
      rikishiMap
    );
    expect(topIds).not.toContain("lower-perfect");
    expect(topIds).not.toContain("lower-chaser");
    expect(topIds).toContain("mk-yoko");
  });
});

describe("(b) makuuchi phaseContenders — division-correct step-up (insurance pin)", () => {
  it("the lone makuuchi leader still steps up when lower-division entries crowd the flat table", () => {
    // Inert-in-practice today (makuuchi leaders out-win the 7-bout ceiling
    // by day 13), pinned so the scoping fix cannot regress it: the step-up
    // pairing must fire from the MAKUUCHI race alone.
    const pool: Rikishi[] = [];
    for (let i = 1; i <= 12; i++) {
      pool.push(
        mockRikishi(`mk-${i}`, {
          id: `mk-${i}`,
          division: "makuuchi",
          rank: i <= 2 ? "ozeki" : "maegashira",
          rankNumber: i,
        })
      );
    }
    const basho = MockFactory.createBasho({ day: 13 });
    // Lone leader at 11-1; everyone else at 9-3 or worse — the broken-open
    // race the step-up rule exists for.
    setStandings(basho, {
      "mk-5": { wins: 11, losses: 1 },
      ...Object.fromEntries(
        pool.filter((r) => r.id !== "mk-5").map((r) => [r.id, { wins: 9, losses: 3 }])
      ),
      "lower-perfect": { wins: 7, losses: 0 },
      "lower-chaser": { wins: 6, losses: 1 },
    });

    const pairings = buildSwissTorikumiForTest(basho, pool);
    const leader = pairings.find((p) => p.eastId === "mk-5" || p.westId === "mk-5");
    expect(
      leader?.reasons.some((r) => r === "leader_steps_up"),
      `expected leader_steps_up — lower-division entries must not perturb the makuuchi race; reasons: ${leader?.reasons.join(",")}`
    ).toBe(true);
  });
});

// Local import wrapper kept at the bottom so the describe bodies read clean.
import { buildSwissTorikumi } from "@/engine/matchmaking/SwissAlgorithm";
function buildSwissTorikumiForTest(basho: BashoState, pool: Rikishi[]) {
  return buildSwissTorikumi(basho, pool, { seed: "scoped-standings-makuuchi", day: 13 });
}
