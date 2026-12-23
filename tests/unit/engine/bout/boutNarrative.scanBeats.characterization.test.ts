/**
 * Characterization tests for the scan-heavy narrative beats.
 *
 * Written BEFORE the BoutDayContext rewiring and backward-scan conversions
 * (test-first gate of the perf campaign). Each scenario crafts the trigger
 * conditions for one beat, asserts the beat actually fires (so the snapshot
 * is not vacuous), and pins the full pbpLines output. The snapshots are
 * generated against the CURRENT implementation and must pass byte-identical
 * after the refactor — that is the behavior-preservation oracle.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { generateBoutNarrative } from "@/engine/bout/boutNarrative";
import { BardEngine } from "@/engine/bard/BardEngine";
import { createRikishiFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";
import { makeBoutResult, makeBoutWorld } from "@tests/helpers/boutTestHelpers";
import type { BashoName, BoutResult } from "@/engine/types/basho";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { MatchResultLog } from "@/engine/types/records";
import type { PbpTag } from "@/engine/bout/narrative/pbpTypes";

const BASHO = "hatsu" as BashoName;
const BASHO_ID = "hatsu-2026";

beforeEach(() => BardEngine.resetCache());

function narrate(
  east: Rikishi,
  west: Rikishi,
  world: WorldState,
  day: number,
  result: BoutResult = makeBoutResult(),
  seed = "scanbeat-seed"
): BoutResult {
  generateBoutNarrative(result, east, west, BASHO, day, seed, world);
  return result;
}

const tagged = (r: BoutResult, tag: PbpTag) =>
  (r.pbpLines ?? []).filter((l) => l.tags?.includes(tag)).map((l) => l.text);

function hist(bashoId: string, day: number, win: boolean): MatchResultLog {
  return { opponentId: `opp-${day}`, win, kimarite: "yorikiri", bashoId, day, year: 2026 };
}

function baseBasho(day: number) {
  return createBashoFixture({
    // id must equal BASHO_ID — the beats derive bashoId as
    // `basho.id ?? bashoName-year` and history entries key on it.
    id: BASHO_ID,
    day,
    bashoName: BASHO,
    standings: new Map(),
  });
}

describe("demotion_watch characterization", () => {
  it("bottom-ranked maegashira with make-koshi clinched", () => {
    const floor17 = createRikishiFixture("floor17", {
      division: "makuuchi",
      rank: "maegashira",
      rankNumber: 17,
    });
    const filler = createRikishiFixture("filler", {
      division: "makuuchi",
      rank: "maegashira",
      rankNumber: 3,
    });
    const east = createRikishiFixture("r-east", {
      division: "makuuchi",
      rank: "maegashira",
      rankNumber: 16,
      currentBashoWins: 4,
      currentBashoLosses: 8,
    });
    const west = createRikishiFixture("r-west", {
      division: "makuuchi",
      rank: "maegashira",
      rankNumber: 5,
      currentBashoWins: 6,
      currentBashoLosses: 5,
    });
    const world = makeBoutWorld(east, west, { currentBasho: baseBasho(12) });
    world.rikishi.set(floor17.id, floor17);
    world.rikishi.set(filler.id, filler);
    const result = narrate(east, west, world, 12);
    expect(tagged(result, "demotion_watch").length).toBeGreaterThan(0);
    expect(result.pbpLines).toMatchSnapshot();
  });
});

describe("stars_align characterization", () => {
  it("day 1 with all sanyaku healthy", () => {
    const yokozuna = createRikishiFixture("yoko", {
      division: "makuuchi",
      rank: "yokozuna",
      injured: false,
      isKyujo: false,
    });
    const east = createRikishiFixture("r-east", { division: "makuuchi", rank: "maegashira" });
    const west = createRikishiFixture("r-west", { division: "makuuchi", rank: "maegashira" });
    const world = makeBoutWorld(east, west, { currentBasho: baseBasho(1) });
    world.rikishi.set(yokozuna.id, yokozuna);
    const result = narrate(east, west, world, 1);
    expect(tagged(result, "stars_align").length).toBeGreaterThan(0);
    expect(result.pbpLines).toMatchSnapshot();
  });
});

describe("week_two_surge characterization", () => {
  it("0-3 start then second-week wins", () => {
    const history: MatchResultLog[] = [
      hist(BASHO_ID, 1, false),
      hist(BASHO_ID, 2, false),
      hist(BASHO_ID, 3, false),
      hist(BASHO_ID, 4, true),
      hist(BASHO_ID, 8, true),
      hist(BASHO_ID, 9, true),
      hist(BASHO_ID, 10, true),
      hist(BASHO_ID, 11, true),
    ];
    const east = createRikishiFixture("r-east", {
      division: "makuuchi",
      rank: "maegashira",
      currentBashoWins: 5,
      currentBashoLosses: 6,
      history,
    });
    const west = createRikishiFixture("r-west", {
      division: "makuuchi",
      rank: "maegashira",
      currentBashoWins: 7,
      currentBashoLosses: 4,
    });
    const world = makeBoutWorld(east, west, { currentBasho: baseBasho(12) });
    const result = narrate(east, west, world, 12);
    expect(tagged(result, "week_two_surge").length).toBeGreaterThan(0);
    expect(result.pbpLines).toMatchSnapshot();
  });
});

describe("collapse_shadow characterization", () => {
  it("previous basho closed on a long skid, rebounding now", () => {
    const history: MatchResultLog[] = [
      // previous basho: some wins early, then 5 trailing losses
      hist("kyushu-2025", 1, true),
      hist("kyushu-2025", 2, true),
      hist("kyushu-2025", 10, false),
      hist("kyushu-2025", 11, false),
      hist("kyushu-2025", 12, false),
      hist("kyushu-2025", 13, false),
      hist("kyushu-2025", 14, false),
      // current basho entries (the rebound)
      hist(BASHO_ID, 1, true),
      hist(BASHO_ID, 2, true),
      hist(BASHO_ID, 3, true),
      hist(BASHO_ID, 4, true),
      hist(BASHO_ID, 5, true),
    ];
    const east = createRikishiFixture("r-east", {
      division: "makuuchi",
      rank: "maegashira",
      currentBashoWins: 5,
      currentBashoLosses: 0,
      history,
    });
    const west = createRikishiFixture("r-west", {
      division: "makuuchi",
      rank: "maegashira",
      currentBashoWins: 3,
      currentBashoLosses: 2,
    });
    const world = makeBoutWorld(east, west, { currentBasho: baseBasho(6) });
    const result = narrate(east, west, world, 6);
    expect(tagged(result, "collapse_shadow").length).toBeGreaterThan(0);
    expect(result.pbpLines).toMatchSnapshot();
  });
});

describe("elite_scalp_streak characterization", () => {
  it("elite victim follows an earlier elite scalp this basho", () => {
    const yokozuna = createRikishiFixture("yoko", {
      division: "makuuchi",
      rank: "yokozuna",
    });
    const history: MatchResultLog[] = [
      { opponentId: "yoko", win: true, kimarite: "yorikiri", bashoId: BASHO_ID, day: 3, year: 2026 },
    ];
    const east = createRikishiFixture("r-east", {
      division: "makuuchi",
      rank: "maegashira",
      currentBashoWins: 5,
      currentBashoLosses: 3,
      history,
    });
    const west = createRikishiFixture("r-west", {
      division: "makuuchi",
      rank: "ozeki",
      currentBashoWins: 7,
      currentBashoLosses: 2,
    });
    const world = makeBoutWorld(east, west, { currentBasho: baseBasho(9) });
    world.rikishi.set(yokozuna.id, yokozuna);
    const result = narrate(east, west, world, 9);
    expect(tagged(result, "elite_scalp_streak").length).toBeGreaterThan(0);
    expect(result.pbpLines).toMatchSnapshot();
  });
});
