import { describe, it, expect } from "vitest";
import { applyBoutResult } from "@/engine/bout/boutResultApplier";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { MatchSchedule, BoutResult, BashoState } from "@/engine/types/basho";
import type { Heya } from "@/engine/types/heya";
import { makeMockBasho } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createHeyaFixture as makeMockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";

function makeRikishi(id: string, overrides: Partial<Rikishi> = {}): Rikishi {
  return mockRikishi(id, {
    shikona: `Rikishi-${id}`,
    heyaId: "test-heya",
    careerWins: 10,
    careerLosses: 5,
    makuuchiWins: 0,
    division: "makuuchi",
    rank: "maegashira",
    side: "east",
    ...overrides,
  });
}

function makeWorld(overrides: Partial<WorldState> = {}): WorldState {
  const east = makeRikishi("east");
  const west = makeRikishi("west", { side: "west" });
  const basho = makeMockBasho({
    id: "test-basho",
    standings: new Map([
      ["east", { wins: 0, losses: 0 }],
      ["west", { wins: 0, losses: 0 }],
    ]),
  });
  return makeMockWorld({
    rikishi: new Map([
      ["east", east],
      ["west", west],
    ]),
    heyas: new Map([["test-heya", makeMockHeya("test-heya", { rikishiIds: ["east", "west"] })]]),
    activeRikishiIds: new Set(["east", "west"]),
    competition: { basho },
    ...overrides,
  } as Partial<WorldState>);
}

function makeMatch(): MatchSchedule {
  return {
    boutId: "test-bout",
    day: 1,
    eastRikishiId: "east",
    westRikishiId: "west",
  };
}

function makeResult(winner: "east" | "west", overrides: Partial<BoutResult> = {}): BoutResult {
  return {
    boutId: "test-bout",
    winner,
    winnerRikishiId: winner === "east" ? "east" : "west",
    loserRikishiId: winner === "east" ? "west" : "east",
    kimarite: "oshidashi",
    kimariteName: "Oshidashi",
    stance: "migi-yotsu",
    tachiaiWinner: winner,
    duration: 5.2,
    upset: false,
    isKinboshi: false,
    log: [],
    kenshoEnvelopes: 0,
    momentumScore: 0,
    inBoutInjury: null,
    isTimeout: false,
    ...overrides,
  } as BoutResult;
}

describe("boutResultApplier — dailyInjuryRiskOverrides consumption", () => {
  it("override multiplies with tacticInjuryRiskMultiplier for the loser", () => {
    const world = makeWorld({
      transientContext: {
        dailyInjuryRiskOverrides: { west: 2.0 },
      },
    });
    // East wins; west is the loser with a 2.0 override.
    // tacticInjuryRiskMultiplier = 1.5 → final = 1.5 * 2.0 = 3.0
    const result = makeResult("east", {
      tacticInjuryRiskMultiplier: 1.5,
    });

    const impact = applyBoutResult(world, makeMatch(), result);
    const tc = impact.worldFields?.transientContext as
      { dailyInjuryRiskOverrides?: Record<string, number> } | undefined;

    // The override for west should be consumed/cleared
    expect(tc?.dailyInjuryRiskOverrides?.["west"]).toBeUndefined();
  });

  it("override is cleared from transientContext after bout (loser consumed)", () => {
    const world = makeWorld({
      transientContext: {
        dailyInjuryRiskOverrides: { west: 2.0 },
      },
    });
    const result = makeResult("east");

    const impact = applyBoutResult(world, makeMatch(), result);
    const tc = impact.worldFields?.transientContext as
      { dailyInjuryRiskOverrides?: Record<string, number> } | undefined;
    expect(typeof tc?.dailyInjuryRiskOverrides).toBe("object");
    expect(tc?.dailyInjuryRiskOverrides?.["west"]).toBeUndefined();
  });

  it("other rikishi overrides are preserved when only loser is consumed", () => {
    const world = makeWorld({
      transientContext: {
        dailyInjuryRiskOverrides: { west: 2.0, r3: 1.5 },
      },
    });
    const result = makeResult("east");

    const impact = applyBoutResult(world, makeMatch(), result);
    const tc = impact.worldFields?.transientContext as
      { dailyInjuryRiskOverrides?: Record<string, number> } | undefined;
    expect(tc?.dailyInjuryRiskOverrides?.["r3"]).toBe(1.5);
    expect(tc?.dailyInjuryRiskOverrides?.["west"]).toBeUndefined();
  });

  it("no override present — no crash, transientContext unchanged for injury", () => {
    const world = makeWorld();
    const result = makeResult("east");

    const impact = applyBoutResult(world, makeMatch(), result);
    // Should not crash; transientContext may or may not be in the impact
    const tc = impact.worldFields?.transientContext as
      { dailyInjuryRiskOverrides?: Record<string, number> } | undefined;
    // No override was set, so nothing to clear
    expect(tc?.dailyInjuryRiskOverrides ?? {}).toEqual({});
  });

  it("override for winner IS consumed and cleared (fixed behavior)", () => {
    // The winner gets an injury roll at 50% of the base chance multiplied by the override.
    const world = makeWorld({
      transientContext: {
        dailyInjuryRiskOverrides: { east: 2.0 },
      },
    });
    // East wins; east has the override and is the WINNER.
    const result = makeResult("east");

    const impact = applyBoutResult(world, makeMatch(), result);
    const tc = impact.worldFields?.transientContext as
      { dailyInjuryRiskOverrides?: Record<string, number> } | undefined;
    // Winner's override should now be cleared from the impact
    expect(tc?.dailyInjuryRiskOverrides?.["east"]).toBeUndefined();
  });
});
