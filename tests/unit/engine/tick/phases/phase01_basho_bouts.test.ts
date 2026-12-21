import { describe, it, expect } from "vitest";
import { phase01_basho_bouts } from "@/engine/tick/phases/phase01_basho_bouts";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { MatchSchedule, BashoState, BashoName } from "@/engine/types/basho";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createRikishiFixture as mockRikishi, createHeyaFixture as mockHeya } from "@tests/helpers/utils/factoryCore";
import { assertDefined } from "@tests/helpers/assertions";

function makeRikishi(id: string, overrides: Partial<Rikishi> = {}): Rikishi {
  return mockRikishi(id, {
    division: "makuuchi",
    rank: "maegashira",
    rankNumber: 1,
    side: "east",
    careerWins: 10,
    careerLosses: 5,
    currentBashoWins: 0,
    currentBashoLosses: 0,
    heyaId: "test-heya",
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
    },
    ...overrides,
  });
}

function makeWorldForPhase(
  matches: MatchSchedule[],
  bashoOverrides?: Partial<BashoState>,
  rikishiOverrides?: Record<string, Partial<Rikishi>>
): WorldState {
  const east = makeRikishi("east", rikishiOverrides?.east);
  const west = makeRikishi("west", { side: "west", ...rikishiOverrides?.west });
  const basho: BashoState = {
    id: "test-basho",
    year: 2026,
    bashoNumber: 1,
    bashoName: "hatsu" as BashoName,
    day: 1,
    matches,
    standings: new Map([
      ["east", { wins: 0, losses: 0 }],
      ["west", { wins: 0, losses: 0 }],
    ]),
    isActive: true,
    ...bashoOverrides,
  };
  return MockFactory.createWorld({
    rikishi: new Map([
      ["east", east],
      ["west", west],
    ]),
    heyas: new Map([
      ["test-heya", mockHeya("test-heya", { rikishiIds: ["east", "west"] })],
    ]),
    currentBasho: basho,
    cyclePhase: "active_basho",
    economy: {
      sponsorPool: {
        sponsors: new Map(),
        koenkais: new Map(),
      },
    },
    rivalriesState: { pairs: {}, version: "1.0.0" },
  });
}

function makeMatch(
  boutId: string,
  day: number,
  eastId: string = "east",
  westId: string = "west"
): MatchSchedule {
  return { boutId, day, eastRikishiId: eastId, westRikishiId: westId };
}

describe("phase01_basho_bouts", () => {
  it("Test 6.1: simulates all unplayed bouts for the current day", () => {
    const matches = [makeMatch("b1", 1), makeMatch("b2", 1)];
    const world = makeWorldForPhase(matches);
    const impact = phase01_basho_bouts(world);
    const result = resolveImpacts(world, [impact]);
    const basho = result.competition.basho!;
    const resolved = basho.matches.filter((m) => m.result);
    expect(resolved.length).toBe(2);
  });

  it("Test 6.2: does not re-simulate already resolved bouts", () => {
    const matches = [makeMatch("b1", 1), makeMatch("b2", 1)];
    // Mark b1 as already resolved
    matches[0].result = {
      boutId: "b1",
      winner: "east",
      winnerRikishiId: "east",
      loserRikishiId: "west",
      kimarite: "oshidashi",
      kimariteName: "Oshidashi",
      stance: "migi-yotsu",
      tachiaiWinner: "east",
      duration: 5.2,
      upset: false,
      isKinboshi: false,
      log: [],
      kenshoEnvelopes: 0,
      momentumScore: 0,
      inBoutInjury: null,
      isTimeout: false,
    };
    const world = makeWorldForPhase(matches);
    const impact = phase01_basho_bouts(world);
    const result = resolveImpacts(world, [impact]);
    const basho = result.competition.basho!;
    const resolved = basho.matches.filter((m) => m.result);
    expect(resolved.length).toBe(2);
    // b1 should still have its original result
    const b1 = basho.matches.find((m) => m.boutId === "b1");
    expect(b1?.result?.kimarite).toBe("oshidashi");
  });

  it("Test 6.3: advances the basho day after all bouts are resolved", () => {
    const matches = [makeMatch("b1", 1)];
    const world = makeWorldForPhase(matches);
    const impact = phase01_basho_bouts(world);
    const result = resolveImpacts(world, [impact]);
    expect(result.competition.basho!.day).toBe(2);
  });

  it("Test 6.4: does nothing when cyclePhase is not active_basho", () => {
    const matches = [makeMatch("b1", 1)];
    const world = makeWorldForPhase(matches);
    world.cyclePhase = "pre_basho";
    const impact = phase01_basho_bouts(world);
    const result = resolveImpacts(world, [impact]);
    // No bouts should be resolved, day should not advance
    expect(result.competition.basho?.day).toBe(1);
  });

  it("Test 6.5: does nothing when no currentBasho", () => {
    const world = MockFactory.createWorld({ currentBasho: undefined, cyclePhase: "active_basho" });
    const impact = phase01_basho_bouts(world);
    const result = resolveImpacts(world, [impact]);
    expect(result.competition.basho).toBeUndefined();
  });

  it("Test 6.6: does nothing when no unplayed bouts for today", () => {
    const matches = [makeMatch("b1", 1)];
    matches[0].result = {
      boutId: "b1",
      winner: "east",
      winnerRikishiId: "east",
      loserRikishiId: "west",
      kimarite: "oshidashi",
      kimariteName: "Oshidashi",
      stance: "migi-yotsu",
      tachiaiWinner: "east",
      duration: 5.2,
      upset: false,
      isKinboshi: false,
      log: [],
      kenshoEnvelopes: 0,
      momentumScore: 0,
      inBoutInjury: null,
      isTimeout: false,
    };
    const world = makeWorldForPhase(matches);
    const impact = phase01_basho_bouts(world);
    const result = resolveImpacts(world, [impact]);
    // Day should still advance since all bouts are resolved
    expect(result.competition.basho!.day).toBe(2);
  });

  it("Test 6.7: sets match.result on all simulated matches", () => {
    const matches = [makeMatch("b1", 1), makeMatch("b2", 1), makeMatch("b3", 1)];
    const world = makeWorldForPhase(matches);
    const impact = phase01_basho_bouts(world);
    const result = resolveImpacts(world, [impact]);
    const basho = result.competition.basho!;
    for (const match of basho.matches) {
      expect(typeof match.result?.winnerRikishiId).toBe("string");
    }
  });

  it("Test 6.8: updates currentBashoWins/currentBashoLosses for all bouts", () => {
    const matches = [makeMatch("b1", 1), makeMatch("b2", 1)];
    const world = makeWorldForPhase(matches);
    const impact = phase01_basho_bouts(world);
    const result = resolveImpacts(world, [impact]);
    const east = result.rikishi.get("east")!;
    const west = result.rikishi.get("west")!;
    // Each rikishi should have 1 win and 1 loss (they fight each other twice)
    // or 2 wins / 2 losses depending on outcomes
    const totalWins = (east.currentBashoWins ?? 0) + (west.currentBashoWins ?? 0);
    const totalLosses = (east.currentBashoLosses ?? 0) + (west.currentBashoLosses ?? 0);
    expect(totalWins).toBe(2);
    expect(totalLosses).toBe(2);
  });

  it("propagates rikishi minted mid-tick (maezumo fill) into activeRikishiIds", () => {
    // Day 2 → advance to day 3: jonokuchi schedules on odd days, and a 1-man
    // roster has no lower-division donor — the cascade mints a maezumo fill.
    // The mint lands inside advanceBashoDay's resolved world; without the
    // activeRikishiIds passthrough the map entry re-exports but the index
    // add is silently dropped (map-present, index-absent violation).
    const matches = [makeMatch("b1", 2)];
    const world = makeWorldForPhase(matches, { day: 2 });
    const jk = makeRikishi("jk1", { division: "jonokuchi", rank: "jonokuchi", side: "west" });
    world.rikishi.set("jk1", jk);
    world.heyas.get("test-heya")!.rikishiIds = ["east", "west", "jk1"];

    const result = resolveImpacts(world, [phase01_basho_bouts(world)]);

    const maezumo = Array.from(result.rikishi.values()).find((r) => r.isMaezumo);
    expect(result.activeRikishiIds.has(assertDefined(maezumo).id)).toBe(true);
  });

  it("AA1: resolves the sanshō committee impact into the sim world (logged exactly once)", () => {
    // Day 15 — east is a 7-7 sub-ōzeki with a cashable prize profile
    // (4 distinct kimarite → Ginō-shō). The committee's announcement must
    // be INSIDE world.narrative.events while today's bouts resolve (the stakes beats
    // read it there) and appear exactly once in the final log — not merged
    // into the phase delta (which would not reach the sim) and not double-
    // logged via merge + passthrough.
    const kimarites = ["yorikiri", "oshidashi", "uwatenage", "sukuinage"] as const;
    const resolvedWins: MatchSchedule[] = kimarites.map((k, i) => ({
      boutId: `b-w${i}`,
      day: i + 1,
      eastRikishiId: "east",
      westRikishiId: `jobber-${i}`,
      result: {
        boutId: `b-w${i}`,
        day: i + 1,
        winner: "east",
        winnerRikishiId: "east",
        loserRikishiId: `jobber-${i}`,
        kimarite: k,
        isDraw: false,
      } as MatchSchedule["result"],
    }));
    const moreWins: MatchSchedule[] = [5, 6, 7].map((d) => ({
      boutId: `b-w${d}`,
      day: d,
      eastRikishiId: "east",
      westRikishiId: `jobber-${d}`,
      result: {
        boutId: `b-w${d}`,
        day: d,
        winner: "east",
        winnerRikishiId: "east",
        loserRikishiId: `jobber-${d}`,
        kimarite: "yorikiri",
        isDraw: false,
      } as MatchSchedule["result"],
    }));
    const matches = [...resolvedWins, ...moreWins, makeMatch("b-d15", 15)];
    const world = makeWorldForPhase(matches, { day: 15 });

    const result = resolveImpacts(world, [phase01_basho_bouts(world)]);
    const sanshoEvents = (result.narrative.events?.log ?? []).filter(
      (e) => e.data?.status === "sansho_conditional" && e.data?.rikishiId === "east"
    );
    expect(sanshoEvents).toHaveLength(1);
    expect(sanshoEvents[0].data?.condition).toBe("needs_win");
    expect(typeof sanshoEvents[0].data?.prize).toBe("string");

    // The announcement reached world.narrative.events BEFORE the day's bouts resolved —
    // the stakes beat read it during narrative generation.
    const day15 = result.competition.basho!.matches.find((m) => m.boutId === "b-d15");
    const stakesLines = (day15?.result?.pbpLines ?? []).filter((l) =>
      l.tags?.includes("sansho_stakes")
    );
    expect(stakesLines.length).toBeGreaterThan(0);
  });
});

describe("V22-47 — matchmakingOverride expires after Day 1 through the tick path", () => {
  it("clears an unconsumed day-1 favor when the basho advances past day 1", () => {
    const matches = [makeMatch("b1", 1)];
    const world = makeWorldForPhase(matches);
    world.competition.matchmakingOverride = { type: "avoid_rival", requesterId: "test-heya" };

    const result = resolveImpacts(world, [phase01_basho_bouts(world)]);

    expect(result.competition.basho!.day).toBe(2);
    // The favor is Day-1-scoped and one-shot: anything not consumed by the
    // day-1 torikumi must expire with day 1, not leak into a later basho.
    // Inside the phase the clear resolves into advanceBashoDay's working
    // copy — without the PASSTHROUGH_FIELDS re-export it never lands.
    expect(result.competition.matchmakingOverride).toBeUndefined();
  });
});
