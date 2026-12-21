import { describe, it, expect, vi, beforeEach } from "vitest";
import { bashoSlice } from "@/state/game/bashoSlice";
import type { GameState, GameAction } from "@/state/game/gameTypes";
import type { MatchSchedule, BashoState, BashoName } from "@/engine/types/basho";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import { makeBoutResult } from "@tests/helpers/boutTestHelpers";
import { mockGameState } from "@tests/helpers/utils/mockGameContext";

vi.mock("@/state/game/gameHelpers", () => ({
  autosaveWithSignal: vi.fn(),
}));

function makeMatch(
  boutId: string,
  day: number,
  eastId: string = "east",
  westId: string = "west"
): MatchSchedule {
  return { boutId, day, eastRikishiId: eastId, westRikishiId: westId };
}

function makeState(matches: MatchSchedule[], day: number = 1): GameState {
  const basho: BashoState = {
    id: "test-basho",
    year: 2026,
    bashoNumber: 1,
    bashoName: "hatsu" as BashoName,
    day,
    matches,
    standings: new Map([
      ["east", { wins: 0, losses: 0 }],
      ["west", { wins: 0, losses: 0 }],
    ]),
    isActive: true,
    kinboshiThisBasho: {},
  };
  const eastRikishi = mockRikishi("east", {
    division: "makuuchi",
    rank: "maegashira",
    rankNumber: 1,
    side: "east",
    heyaId: "test-heya",
    careerWins: 0,
    careerLosses: 0,
    currentBashoWins: 0,
    currentBashoLosses: 0,
    stats: {
      power: 60,
      speed: 60,
      technique: 60,
      weight: 140,
      stamina: 60,
      mental: 60,
      adaptability: 60,
      balance: 60,
      aggression: 60,
      experience: 10,
      achievements: {
        kinboshiEarned: 0,
        ginboshiEarned: 0,
        kinboshiConceded: 0,
        ginboshiConceded: 0,
        specialPrizes: { shukunSho: 0, kantoSho: 0, ginoSho: 0 },
        mochikyukinPoints: 0,
      },
    },
  });
  const westRikishi = mockRikishi("west", {
    division: "makuuchi",
    rank: "maegashira",
    rankNumber: 2,
    side: "west",
    heyaId: "test-heya",
    careerWins: 0,
    careerLosses: 0,
    currentBashoWins: 0,
    currentBashoLosses: 0,
    stats: {
      power: 60,
      speed: 60,
      technique: 60,
      weight: 140,
      stamina: 60,
      mental: 60,
      adaptability: 60,
      balance: 60,
      aggression: 60,
      experience: 10,
      achievements: {
        kinboshiEarned: 0,
        ginboshiEarned: 0,
        kinboshiConceded: 0,
        ginboshiConceded: 0,
        specialPrizes: { shukunSho: 0, kantoSho: 0, ginoSho: 0 },
        mochikyukinPoints: 0,
      },
    },
  });
  const heya = mockHeya("test-heya", { rikishiIds: ["east", "west"] });
  const world = MockFactory.createWorld({
    currentBasho: basho,
    cyclePhase: "active_basho",
    rikishi: new Map([
      ["east", eastRikishi],
      ["west", westRikishi],
    ]),
    heyas: new Map([["test-heya", heya]]),
    economy: { sponsorPool: { sponsors: new Map(), koenkais: new Map() } },
    rivalriesState: { pairs: {}, version: "1.0.0" },
  });
  return mockGameState({
    world,
    phase: "day_preview",
    currentBoutIndex: 0,
    boutTactics: {},
  });
}

describe("bashoSlice - indexing and bout result handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
  });

  it("Test 5.1: SIMULATE_ALL_BOUTS sets match.result on all bouts for today", () => {
    const matches = [makeMatch("b1", 1), makeMatch("b2", 1), makeMatch("b3", 1)];
    const state = makeState(matches);

    // Use real simulateBoutForToday (no mock)
    vi.doUnmock("@/engine/world");
    const action: GameAction = { type: "SIMULATE_ALL_BOUTS" };
    const newState = bashoSlice(state, action);
    const basho = newState.world!.competition.basho!;
    const resolved = basho.matches.filter((m) => m.result);
    expect(resolved.length).toBe(3);
  });

  it("Test 5.2: SIMULATE_ALL_BOUTS does not skip bouts due to index mismatch", () => {
    const matches = [
      makeMatch("b1", 1),
      makeMatch("b2", 1),
      makeMatch("b3", 1),
      makeMatch("b4", 1),
    ];
    const state = makeState(matches);

    const action: GameAction = { type: "SIMULATE_ALL_BOUTS" };
    const newState = bashoSlice(state, action);
    const basho = newState.world!.competition.basho!;
    const resolved = basho.matches.filter((m) => m.result);
    expect(resolved.length).toBe(4);
  });

  it("Test 5.3: SIMULATE_BOUT sets match.result on the correct bout", () => {
    const matches = [makeMatch("b1", 1), makeMatch("b2", 1)];
    const state = makeState(matches);

    const action: GameAction = { type: "SIMULATE_BOUT", boutIndex: 0 };
    const newState = bashoSlice(state, action);
    const basho = newState.world!.competition.basho!;
    const b1 = basho.matches.find((m) => m.boutId === "b1");
    expect(typeof b1?.result).toBe("object");
  });

  it("Test 5.4: SIMULATE_BOUT with boutId targets the correct bout", () => {
    const matches = [makeMatch("b1", 1), makeMatch("b2", 1)];
    const state = makeState(matches);

    const action: GameAction = { type: "SIMULATE_BOUT", boutIndex: 0, boutId: "b2" };
    const newState = bashoSlice(state, action);
    const basho = newState.world!.competition.basho!;
    const b2 = basho.matches.find((m) => m.boutId === "b2");
    expect(typeof b2?.result).toBe("object");
  });

  it("Test 5.6: SIMULATE_ALL_BOUTS sets phase to day_results", () => {
    const matches = [makeMatch("b1", 1)];
    const state = makeState(matches);

    const action: GameAction = { type: "SIMULATE_ALL_BOUTS" };
    const newState = bashoSlice(state, action);
    expect(newState.phase).toBe("day_results");
  });

  it("Test 5.7: SIMULATE_ALL_BOUTS sets lastBoutResult to the last bout result", () => {
    const matches = [makeMatch("b1", 1), makeMatch("b2", 1)];
    const state = makeState(matches);

    const action: GameAction = { type: "SIMULATE_ALL_BOUTS" };
    const newState = bashoSlice(state, action);
    expect(newState.lastBoutResult).not.toBeNull();
  });

  it("Test 5.8: SIMULATE_BOUT increments currentBoutIndex", () => {
    const matches = [makeMatch("b1", 1)];
    const state = makeState(matches);

    const action: GameAction = { type: "SIMULATE_BOUT", boutIndex: 0 };
    const newState = bashoSlice(state, action);
    expect(newState.currentBoutIndex).toBe(1);
  });

  // V21-06 (P2) — index-domain mixing: the no-boutId path indexes the
  // UNPLAYED-only `todays` list, but callers feed it a display-domain index
  // (bashoDigest.matches — all of today's bouts, played or not). After any
  // bout resolves, the domains diverge: keyboard 'N' then skips ahead or
  // dead-keys. The only unambiguous "next" is the first unplayed bout.
  it("Test 5.9 (V21-06): SIMULATE_BOUT without boutId resolves the first UNPLAYED bout", () => {
    const played: MatchSchedule = {
      ...makeMatch("b1", 1),
      result: makeBoutResult({ boutId: "b1", winner: "east", winnerRikishiId: "east" }),
    };
    const matches = [played, makeMatch("b2", 1), makeMatch("b3", 1)];
    const state = makeState(matches);

    // Display-domain index of the first unplayed bout is 1; buggy code reads
    // todays[1] === b3 and skips b2 entirely.
    const action: GameAction = { type: "SIMULATE_BOUT", boutIndex: 1 };
    const newState = bashoSlice(state, action);
    const basho = newState.world!.competition.basho!;
    expect(typeof basho.matches.find((m) => m.boutId === "b2")?.result).toBe("object");
    expect(basho.matches.find((m) => m.boutId === "b3")?.result).toBeUndefined();
  });

  it("Test 5.10 (V21-06): keyboard 'N' after an out-of-order sim still hits the first unplayed bout", () => {
    const matches = [makeMatch("b1", 1), makeMatch("b2", 1), makeMatch("b3", 1)];
    const state = makeState(matches);

    // Click path resolves b2 out of order.
    const clicked = bashoSlice(state, {
      type: "SIMULATE_BOUT",
      boutIndex: 1,
      boutId: "b2",
    } as GameAction);
    // Keyboard 'N' then forwards whatever currentBoutIndex says — under the
    // buggy code it's boutIndex+1=2 → todays[2] is out of bounds → dead key;
    // under unplayed-domain it resolves todays[2] === undefined either way.
    const next = bashoSlice(clicked, {
      type: "SIMULATE_BOUT",
      boutIndex: clicked.currentBoutIndex,
    } as GameAction);
    const basho = next.world!.competition.basho!;
    // b1 is now the first unplayed bout and must be the one resolved.
    expect(typeof basho.matches.find((m) => m.boutId === "b1")?.result).toBe("object");
    expect(basho.matches.find((m) => m.boutId === "b3")?.result).toBeUndefined();
  });
});
