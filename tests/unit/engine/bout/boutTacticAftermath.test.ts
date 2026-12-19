import { describe, it, expect } from "vitest";
import { computeTacticAftermath } from "@/engine/bout/boutTacticAftermath";
import type { Rikishi } from "@/engine/types/rikishi";
import type { BoutResult } from "@/engine/types/basho";
import type { BoutContext } from "@/engine/bout/boutPhysics";
import type { BoutTactic, KimariteId } from "@/engine/types/combat";
import { mockRikishi, mockBoutResult } from "@tests/unit/engine/utils";

function makeRikishi(id: string, fatigue = 0, momentum = 50): Rikishi {
  return mockRikishi(id, {
    fatigue,
    momentum,
    stats: {
      aggression: 50,
      mental: 50,
      power: 50,
      speed: 50,
      technique: 50,
      balance: 50,
      stamina: 50,
    },
  });
}

function makeResult(winner: "east" | "west" = "east", kimarite: KimariteId = "yorikiri"): BoutResult {
  // stance corrected: bare "migi" was never a valid Stance
  return mockBoutResult({
    boutId: "test",
    winner,
    winnerRikishiId: winner === "east" ? "east" : "west",
    loserRikishiId: winner === "east" ? "west" : "east",
    kimarite,
    kimariteName: kimarite,
    stance: "push-dominant",
    tachiaiWinner: winner,
    duration: 5,
    excitementScore: 50,
    upset: false,
    isKinboshi: false,
    log: [],
    kenshoEnvelopes: 0,
    momentumScore: 0,
    inBoutInjury: null,
    isTimeout: false,
  });
}

function makeBout(
  playerSide: "east" | "west" | undefined = "east",
  playerTactic?: BoutTactic
): BoutContext {
  return {
    id: "test-bout",
    day: 5,
    rikishiEastId: "east",
    rikishiWestId: "west",
    playerSide,
    playerTactic,
  };
}

describe("boutTacticAftermath", () => {
  it("returns empty updates when no tactics and no fusensho", () => {
    const east = makeRikishi("east");
    const west = makeRikishi("west");
    const bout = makeBout("east");
    const result = makeResult("east");
    const { eastUpdate, westUpdate, injuryMultiplier } = computeTacticAftermath(
      bout,
      result,
      east,
      west
    );
    expect(eastUpdate).toEqual({});
    expect(westUpdate).toEqual({});
    expect(injuryMultiplier).toBe(1.0);
  });

  it("applies fatigue cost for player tactic on the player side", () => {
    const east = makeRikishi("east", 10, 50);
    const west = makeRikishi("west");
    const bout = makeBout("east", "ALL_OUT");
    const result = makeResult("east");
    const { eastUpdate, westUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate.fatigue).toBeDefined();
    expect(eastUpdate.fatigue).toBeGreaterThan(10);
    expect(westUpdate).toEqual({});
  });

  it("applies momentum delta on win", () => {
    const east = makeRikishi("east", 0, 50);
    const west = makeRikishi("west");
    const bout = makeBout("east", "ALL_OUT");
    const result = makeResult("east");
    const { eastUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate.momentum).toBeDefined();
    expect(eastUpdate.momentum).not.toBe(50);
  });

  it("applies momentum delta on loss", () => {
    const east = makeRikishi("east", 0, 50);
    const west = makeRikishi("west");
    const bout = makeBout("east", "ALL_OUT");
    const result = makeResult("west");
    const { eastUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate.momentum).toBeDefined();
  });

  it("sets injury multiplier when a tactician loses", () => {
    const east = makeRikishi("east", 0, 50);
    const west = makeRikishi("west");
    const bout = makeBout("east", "ALL_OUT");
    const result = makeResult("west");
    const { injuryMultiplier } = computeTacticAftermath(bout, result, east, west);
    expect(injuryMultiplier).toBeGreaterThanOrEqual(1.0);
  });

  it("skips tactic effects on fusensho", () => {
    const east = makeRikishi("east", 10, 50);
    const west = makeRikishi("west");
    const bout = makeBout("east", "ALL_OUT");
    const result = makeResult("east", "fusensho");
    const { eastUpdate, injuryMultiplier } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate).toEqual({});
    expect(injuryMultiplier).toBe(1.0);
  });

  it("applies NPC-side tactic effects via cpuTacticOverride (legacy)", () => {
    const east = makeRikishi("east", 0, 50);
    const west = makeRikishi("west", 0, 50);
    const bout = { ...makeBout("east"), cpuTacticOverride: "ALL_OUT" as BoutTactic };
    const result = makeResult("east");
    const { westUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(westUpdate.fatigue).toBeDefined();
  });

  it("applies tactic effects to BOTH sides of an NPC-vs-NPC bout", () => {
    const east = makeRikishi("east", 0, 50);
    const west = makeRikishi("west", 0, 50);
    const bout = makeBout(undefined);
    const result = makeResult("east");
    const { eastUpdate, westUpdate } = computeTacticAftermath(bout, result, east, west, {
      east: "ALL_OUT",
      west: "YOTSU_BELT",
    });
    expect(eastUpdate.fatigue).toBeGreaterThan(0);
    expect(westUpdate.fatigue).toBeGreaterThan(0);
  });

  it("applies henka momentum penalty on win", () => {
    const east = makeRikishi("east", 0, 50);
    const west = makeRikishi("west");
    const bout = makeBout("east", "HENKA");
    const result = makeResult("east");
    const { eastUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate.momentum).toBeDefined();
    expect(eastUpdate.momentum).toBeLessThan(50);
  });

  it("applies henka momentum penalty to a winning NPC henka side", () => {
    const east = makeRikishi("east", 0, 50);
    const west = makeRikishi("west", 0, 50);
    const bout = makeBout(undefined);
    const result = makeResult("west");
    const { westUpdate } = computeTacticAftermath(bout, result, east, west, {
      west: "HENKA",
    });
    expect(westUpdate.momentum).toBeDefined();
    expect(westUpdate.momentum).toBeLessThan(50);
  });

  it("penalizes a SPONTANEOUS henka win even without the HENKA tactic", () => {
    const east = makeRikishi("east", 0, 50);
    const west = makeRikishi("west", 0, 50);
    const bout = makeBout(undefined);
    const result = makeResult("east");
    result.log = [
      { phase: "tachiai", clock: 0, data: { event: "henka_success", attackerSide: "east" } },
    ];
    const { eastUpdate, westUpdate } = computeTacticAftermath(bout, result, east, west, {
      east: "STANDARD",
      west: "STANDARD",
    });
    expect(eastUpdate.momentum).toBeDefined();
    expect(eastUpdate.momentum).toBeLessThan(50);
    expect(westUpdate.momentum ?? 50).toBeGreaterThanOrEqual(50); // loser untouched by stigma
  });

  it("clamps fatigue to max", () => {
    const east = makeRikishi("east", 95, 50);
    const west = makeRikishi("west");
    const bout = makeBout("east", "ALL_OUT");
    const result = makeResult("east");
    const { eastUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate.fatigue).toBeLessThanOrEqual(100);
  });
});
