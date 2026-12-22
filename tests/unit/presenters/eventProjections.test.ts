import { describe, it, expect, vi } from "vitest";
import {
  projectBashoResults,
  projectPressConferenceData,
} from "@/presenters/projections/eventProjections";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createBashoFixture, mockBashoResult, mockCareerSnapshot } from "@tests/helpers/utils/factoryCore";
import type { BashoResult, MatchSchedule, BoutResult } from "@/engine/types/basho";

vi.mock("@/presenters/rikishi/index", () => ({
  projectRikishi: vi.fn((r: { id: string; shikona: string; heyaId?: string }) => ({
    id: r.id,
    shikona: r.shikona,
    heyaId: r.heyaId,
    perceivedStats: { strength: "Dominant" },
  })),
}));

function makeMatch(
  eastId: string,
  westId: string,
  result: Partial<BoutResult> = {}
): MatchSchedule {
  return {
    boutId: `bout-${eastId}-${westId}`,
    day: 1,
    eastRikishiId: eastId,
    westRikishiId: westId,
    result: {
      boutId: `bout-${eastId}-${westId}`,
      winner: "east",
      winnerRikishiId: eastId,
      loserRikishiId: westId,
      kimarite: "yorikiri",
      kimariteName: "yorikiri",
      stance: "migi-yotsu",
      tachiaiWinner: "east",
      duration: 10,
      upset: false,
      kenshoEnvelopes: 0,
      momentumScore: 0,
      inBoutInjury: null,
      isTimeout: false,
      log: [],
      ...result,
    },
  };
}

describe("projectBashoResults", () => {
  it("returns champion data when yusho winner exists", () => {
    const r1 = createRikishiFixture("r1", { shikona: "Champion", heyaId: "h1" });
    const world = createWorldFixture({ rikishi: new Map([["r1", r1]]) });
    world.heyas.set("h1", createHeyaFixture("h1", { name: "Stable One" }));

    const basho = mockBashoResult({ yusho: "r1" });
    const result = projectBashoResults(world, basho);

    expect(result.champion).not.toBeNull();
    expect(result.champion?.rikishi?.id).toBe("r1");
    expect(result.champion?.heyaName).toBe("Stable One");
  });

  it("returns null champion when yusho is 'none'", () => {
    const world = createWorldFixture({});
    const basho = mockBashoResult({ yusho: "none" });
    const result = projectBashoResults(world, basho);
    expect(result.champion).toBeNull();
  });

  it("champion carries the persisted career-snapshot record, not zeroed live fields", () => {
    // Regression: the ceremony read live currentBashoWins/Losses, which are
    // zeroed at banzuke publication — in the interactive path that happens
    // synchronously inside END_BASHO, so the recap displayed a fabricated
    // 0-0 for the yusho winner. The honest source is the persisted career
    // snapshot written in the same publish pass.
    const r1 = createRikishiFixture("r1", {
      shikona: "Champion",
      heyaId: "h1",
      currentBashoWins: 0,
      currentBashoLosses: 0,
      careerHistory: [
        mockCareerSnapshot({
          id: "snap-1",
          bashoId: "hatsu-2025",
          year: 2025,
          month: 1,
          bashoName: "hatsu",
          wins: 13,
          losses: 2,
        }),
      ],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r1]]) });
    world.heyas.set("h1", createHeyaFixture("h1", { name: "Stable One" }));

    const basho = mockBashoResult({ yusho: "r1" });
    const result = projectBashoResults(world, basho);

    expect(result.champion?.record).toEqual({ wins: 13, losses: 2 });
  });

  it("champion record falls back to live fields before the publish pass", () => {
    // Tick-path post_basho window: the snapshot isn't written until banzuke
    // publication, but live fields are still truthful there.
    const r1 = createRikishiFixture("r1", {
      shikona: "Champion",
      heyaId: "h1",
      currentBashoWins: 12,
      currentBashoLosses: 3,
      careerHistory: [],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r1]]) });
    world.heyas.set("h1", createHeyaFixture("h1", { name: "Stable One" }));

    const basho = mockBashoResult({ yusho: "r1" });
    const result = projectBashoResults(world, basho);

    expect(result.champion?.record).toEqual({ wins: 12, losses: 3 });
  });

  it("champion record is undefined rather than a fabricated 0-0", () => {
    // Post-publish with no matching snapshot: live fields are zeroed and
    // meaningless — the ceremony must render nothing rather than a lie.
    const r1 = createRikishiFixture("r1", {
      shikona: "Champion",
      heyaId: "h1",
      currentBashoWins: 0,
      currentBashoLosses: 0,
      careerHistory: [],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r1]]) });
    world.heyas.set("h1", createHeyaFixture("h1", { name: "Stable One" }));

    const basho = mockBashoResult({ yusho: "r1" });
    const result = projectBashoResults(world, basho);

    expect(result.champion?.record).toBeUndefined();
  });

  it("ignores snapshots from a different basho", () => {
    const r1 = createRikishiFixture("r1", {
      shikona: "Champion",
      heyaId: "h1",
      currentBashoWins: 0,
      currentBashoLosses: 0,
      careerHistory: [
        mockCareerSnapshot({
          id: "snap-old",
          bashoId: "kyushu-2024",
          year: 2024,
          month: 11,
          bashoName: "kyushu",
          wins: 14,
          losses: 1,
        }),
      ],
    });
    const world = createWorldFixture({ rikishi: new Map([["r1", r1]]) });
    world.heyas.set("h1", createHeyaFixture("h1", { name: "Stable One" }));

    const basho = mockBashoResult({ yusho: "r1" });
    const result = projectBashoResults(world, basho);

    expect(result.champion?.record).toBeUndefined();
  });

  it("returns junYusho list with valid rikishi", () => {
    const r1 = createRikishiFixture("r1", { shikona: "Runner1", heyaId: "h1" });
    const r2 = createRikishiFixture("r2", { shikona: "Runner2", heyaId: "h1" });
    const world = createWorldFixture({
      rikishi: new Map([
        ["r1", r1],
        ["r2", r2],
      ]),
    });
    world.heyas.set("h1", createHeyaFixture("h1", { name: "Stable One" }));

    const basho = mockBashoResult({ junYusho: ["r1", "r2"] });
    const result = projectBashoResults(world, basho);

    expect(result.junYusho).toHaveLength(2);
    expect(result.junYusho[0].rikishi.id).toBe("r1");
    expect(result.junYusho[1].rikishi.id).toBe("r2");
  });

  it("filters out null junYusho entries for missing rikishi", () => {
    const r1 = createRikishiFixture("r1", { shikona: "Runner1", heyaId: "h1" });
    const world = createWorldFixture({ rikishi: new Map([["r1", r1]]) });
    world.heyas.set("h1", createHeyaFixture("h1", { name: "Stable One" }));

    const basho = mockBashoResult({ junYusho: ["r1", "missing"] });
    const result = projectBashoResults(world, basho);

    expect(result.junYusho).toHaveLength(1);
    expect(result.junYusho[0].rikishi.id).toBe("r1");
  });

  it("returns empty junYusho list when input is empty", () => {
    const world = createWorldFixture({ rikishi: new Map() });
    const basho = mockBashoResult({ junYusho: [] });
    const result = projectBashoResults(world, basho);
    expect(result.junYusho).toEqual([]);
  });

  it("returns empty junYusho list when all entries are missing", () => {
    const world = createWorldFixture({ rikishi: new Map() });
    const basho = mockBashoResult({ junYusho: ["ghost1", "ghost2"] });
    const result = projectBashoResults(world, basho);
    expect(result.junYusho).toEqual([]);
  });

  it("preserves junYusho order when valid entries are interspersed with missing ids", () => {
    const r1 = createRikishiFixture("r1", { shikona: "Runner1", heyaId: "h1" });
    const r2 = createRikishiFixture("r2", { shikona: "Runner2", heyaId: "h1" });
    const world = createWorldFixture({
      rikishi: new Map([
        ["r1", r1],
        ["r2", r2],
      ]),
    });
    world.heyas.set("h1", createHeyaFixture("h1", { name: "Stable One" }));

    const basho = mockBashoResult({ junYusho: ["missing", "r1", "missing", "r2"] });
    const result = projectBashoResults(world, basho);

    expect(result.junYusho).toHaveLength(2);
    expect(result.junYusho[0].rikishi.id).toBe("r1");
    expect(result.junYusho[1].rikishi.id).toBe("r2");
  });

  it("returns kinboshi entries from matches with isKinboshi", () => {
    const maegashira = createRikishiFixture("m1", { shikona: "Giant Killer", heyaId: "h1" });
    const yokozuna = createRikishiFixture("y1", { shikona: "Yokozuna", heyaId: "h2" });
    const world = createWorldFixture({
      rikishi: new Map([
        ["m1", maegashira],
        ["y1", yokozuna],
      ]),
    });
    world.heyas.set("h1", createHeyaFixture("h1", { name: "Stable A" }));
    world.heyas.set("h2", createHeyaFixture("h2", { name: "Stable B" }));

    const match = makeMatch("m1", "y1", {
      isKinboshi: true,
      winnerRikishiId: "m1",
      loserRikishiId: "y1",
    });
    world.competition.basho = createBashoFixture({ matches: [match] });

    const basho = mockBashoResult();
    const result = projectBashoResults(world, basho);

    expect(result.kinboshi).toHaveLength(1);
    expect(result.kinboshi[0].winner.id).toBe("m1");
    expect(result.kinboshi[0].loser.id).toBe("y1");
  });

  it("falls back to persisted keyBouts after currentBasho is cleared", () => {
    // Regression pin: the recap projects after END_BASHO has cleared
    // currentBasho, so kinboshi must come from the BashoResult document.
    const maegashira = createRikishiFixture("m1", { shikona: "Giant Killer", heyaId: "h1" });
    const yokozuna = createRikishiFixture("y1", { shikona: "Yokozuna", heyaId: "h2" });
    const world = createWorldFixture({
      rikishi: new Map([
        ["m1", maegashira],
        ["y1", yokozuna],
      ]),
    });
    world.competition.basho = undefined;

    const match = makeMatch("m1", "y1", {
      isKinboshi: true,
      winnerRikishiId: "m1",
      loserRikishiId: "y1",
    });
    const basho = mockBashoResult({
      keyBouts: [
        {
          label: "kinboshi",
          bout: match.result!,
          day: match.day,
          eastRikishiId: match.eastRikishiId,
          westRikishiId: match.westRikishiId,
        },
      ],
    });

    const result = projectBashoResults(world, basho);
    expect(result.kinboshi).toHaveLength(1);
    expect(result.kinboshi[0].winner.id).toBe("m1");
    expect(result.kinboshi[0].loser.id).toBe("y1");
  });

  it("skips non-kinboshi matches", () => {
    const r1 = createRikishiFixture("r1", { heyaId: "h1" });
    const r2 = createRikishiFixture("r2", { heyaId: "h2" });
    const world = createWorldFixture({
      rikishi: new Map([
        ["r1", r1],
        ["r2", r2],
      ]),
    });
    world.heyas.set("h1", createHeyaFixture("h1", { name: "H1" }));
    world.heyas.set("h2", createHeyaFixture("h2", { name: "H2" }));

    const match = makeMatch("r1", "r2", { isKinboshi: false });
    world.competition.basho = createBashoFixture({ matches: [match] });

    const basho = mockBashoResult();
    const result = projectBashoResults(world, basho);

    expect(result.kinboshi).toHaveLength(0);
  });

  it("returns prize winner projections when IDs exist", () => {
    const r1 = createRikishiFixture("r1", { shikona: "Technician", heyaId: "h1" });
    const r2 = createRikishiFixture("r2", { shikona: "Fighter", heyaId: "h1" });
    const r3 = createRikishiFixture("r3", { shikona: "Spirit", heyaId: "h1" });
    const world = createWorldFixture({
      rikishi: new Map([
        ["r1", r1],
        ["r2", r2],
        ["r3", r3],
      ]),
    });

    const basho = mockBashoResult({ ginoSho: ["r1"], shukunsho: ["r2"], kantosho: ["r3"] });
    const result = projectBashoResults(world, basho);

    expect(result.ginoSho?.[0]?.id).toBe("r1");
    expect(result.shukunSho?.[0]?.id).toBe("r2");
    expect(result.kantoSho?.[0]?.id).toBe("r3");
  });

  it("returns null prize winners when IDs are missing", () => {
    const world = createWorldFixture({});
    const basho = mockBashoResult();
    const result = projectBashoResults(world, basho);

    expect(result.ginoSho).toEqual([]);
    expect(result.shukunSho).toEqual([]);
    expect(result.kantoSho).toEqual([]);
  });

  it("caches projectRikishi — same rikishi in multiple kinboshi gets same projection object", () => {
    const maegashira = createRikishiFixture("m1", { shikona: "Giant Killer", heyaId: "h1" });
    const yokozuna1 = createRikishiFixture("y1", { shikona: "Yokozuna1", heyaId: "h2" });
    const yokozuna2 = createRikishiFixture("y2", { shikona: "Yokozuna2", heyaId: "h3" });
    const world = createWorldFixture({
      rikishi: new Map([
        ["m1", maegashira],
        ["y1", yokozuna1],
        ["y2", yokozuna2],
      ]),
    });
    world.heyas.set("h1", createHeyaFixture("h1", { name: "Stable A" }));
    world.heyas.set("h2", createHeyaFixture("h2", { name: "Stable B" }));
    world.heyas.set("h3", createHeyaFixture("h3", { name: "Stable C" }));

    const match1 = makeMatch("m1", "y1", {
      isKinboshi: true,
      winnerRikishiId: "m1",
      loserRikishiId: "y1",
    });
    const match2 = makeMatch("m1", "y2", {
      isKinboshi: true,
      winnerRikishiId: "m1",
      loserRikishiId: "y2",
    });
    world.competition.basho = createBashoFixture({ matches: [match1, match2] });

    const basho = mockBashoResult({ yusho: "m1" });
    const result = projectBashoResults(world, basho);

    expect(result.kinboshi).toHaveLength(2);
    const winnerProjection1 = result.kinboshi[0].winner;
    const winnerProjection2 = result.kinboshi[1].winner;
    expect(winnerProjection1.id).toBe("m1");
    expect(winnerProjection2.id).toBe("m1");
    expect(winnerProjection1).toBe(winnerProjection2);
    expect(result.champion?.rikishi).toBe(winnerProjection1);
  });

  it("handles missing rikishi in kinboshi gracefully", () => {
    const world = createWorldFixture({ rikishi: new Map() });
    const match = makeMatch("missing1", "missing2", {
      isKinboshi: true,
      winnerRikishiId: "missing1",
      loserRikishiId: "missing2",
    });
    world.competition.basho = createBashoFixture({ matches: [match] });

    const basho = mockBashoResult();
    const result = projectBashoResults(world, basho);

    expect(result.kinboshi).toHaveLength(0);
  });

  it("detects player champion", () => {
    const r1 = createRikishiFixture("r1", { shikona: "Champion", heyaId: "player-heya" });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r1]]),
      playerHeyaId: "player-heya",
    });
    world.heyas.set("player-heya", createHeyaFixture("player-heya", { name: "Player Stable" }));

    const basho = mockBashoResult({ yusho: "r1" });
    const result = projectBashoResults(world, basho);

    expect(result.isPlayerChampion).toBe(true);
  });
});

describe("projectPressConferenceData — duplicate rikishiIds (target behavior: deduped)", () => {
  it("does not double-count wins/losses when player heya has duplicate rikishiIds", () => {
    const r1 = createRikishiFixture("r1", {
      heyaId: "h1",
      currentBashoWins: 5,
      currentBashoLosses: 3,
    });
    const heya = createHeyaFixture("h1", { rikishiIds: ["r1", "r1"] });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r1]]),
      heyas: new Map([["h1", heya]]),
      playerHeyaId: "h1",
    });

    const result = projectPressConferenceData(world);
    expect(result).not.toBeNull();
    // Deduped: 5 wins, 3 losses (not 10/6).
    expect(result!.rosterStats.totalWins).toBe(5);
    expect(result!.rosterStats.totalLosses).toBe(3);
  });
});
