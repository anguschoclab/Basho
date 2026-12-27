import { describe, it, expect } from "vitest";
import { computeTacticAftermath } from "@/engine/bout/boutTacticAftermath";
import type { Rikishi } from "@/engine/types/rikishi";
import type { BoutResult } from "@/engine/types/basho";
import type { BoutContext } from "@/engine/bout/boutPhysics";
import type { BoutTactic, KimariteId } from "@/engine/types/combat";
import { createRikishiFixture, mockBoutResult } from "@tests/helpers/utils/factoryCore";

function makeRikishi(id: string, fatigue = 0, momentum = 0): Rikishi {
  return createRikishiFixture(id, {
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

function henkaLog(result: BoutResult, side: "east" | "west"): void {
  result.log = [
    { phase: "tachiai", clock: 0, data: { event: "henka_success", attackerSide: side } },
  ];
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
    const east = makeRikishi("east", 10, 0);
    const west = makeRikishi("west");
    const bout = makeBout("east", "ALL_OUT");
    const result = makeResult("east");
    const { eastUpdate, westUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate.fatigue).toBeGreaterThan(10);
    expect(westUpdate).toEqual({});
  });

  it("integrates exact canonical tactical deltas — yotsu winner +0.1", () => {
    const east = makeRikishi("east", 0, 0);
    const west = makeRikishi("west");
    const bout = makeBout("east", "YOTSU_BELT");
    const result = makeResult("east");
    const { eastUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate.momentum).toBeCloseTo(0.1, 9);
  });

  it("integrates missing momentum from neutral — yotsu winner undefined → +0.1, never 50.1", () => {
    const east = makeRikishi("east", 0, 0);
    delete (east as Partial<Rikishi>).momentum;
    const west = makeRikishi("west");
    const bout = makeBout("east", "YOTSU_BELT");
    const result = makeResult("east");
    const { eastUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate.momentum).toBeCloseTo(0.1, 9);
  });

  it("integrates exact canonical tactical deltas — oshi loser −0.2", () => {
    const east = makeRikishi("east", 0, 0);
    const west = makeRikishi("west");
    const bout = makeBout("east", "OSHI_THRUST");
    const result = makeResult("west");
    const { eastUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate.momentum).toBeCloseTo(-0.2, 9);
  });

  it("integrates exact canonical tactical deltas — all-out winner +0.4", () => {
    const east = makeRikishi("east", 0, 0);
    const west = makeRikishi("west");
    const bout = makeBout("east", "ALL_OUT");
    const result = makeResult("east");
    const { eastUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate.momentum).toBeCloseTo(0.4, 9);
  });

  it("integrates exact canonical tactical deltas — all-out loser −0.4", () => {
    const east = makeRikishi("east", 0, 0);
    const west = makeRikishi("west");
    const bout = makeBout("east", "ALL_OUT");
    const result = makeResult("west");
    const { eastUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate.momentum).toBeCloseTo(-0.4, 9);
  });

  it("applies the declared non-decisive HENKA win at exactly −0.3", () => {
    const east = makeRikishi("east", 0, 0);
    const west = makeRikishi("west");
    const bout = makeBout("east", "HENKA");
    const result = makeResult("east");
    const { eastUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate.momentum).toBeCloseTo(-0.3, 9);
  });

  it("applies the HENKA loss at exactly −0.2", () => {
    const east = makeRikishi("east", 0, 0);
    const west = makeRikishi("west");
    const bout = makeBout("east", "HENKA");
    const result = makeResult("west");
    const { eastUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate.momentum).toBeCloseTo(-0.2, 9);
  });

  it("applies the decisive henka stigma at exactly −1.5 for a declared HENKA win", () => {
    const east = makeRikishi("east", 0, 0);
    const west = makeRikishi("west");
    const bout = makeBout("east", "HENKA");
    const result = makeResult("east");
    henkaLog(result, "east");
    const { eastUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate.momentum).toBeCloseTo(-1.5, 9);
  });

  it("applies the decisive stigma at exactly −1.5 to a spontaneous henka win without the tactic", () => {
    const east = makeRikishi("east", 0, 0);
    const west = makeRikishi("west", 0, 0);
    const bout = makeBout(undefined);
    const result = makeResult("east");
    henkaLog(result, "east");
    const { eastUpdate, westUpdate } = computeTacticAftermath(bout, result, east, west, {
      east: "STANDARD",
      west: "STANDARD",
    });
    expect(eastUpdate.momentum).toBeCloseTo(-1.5, 9);
    expect(westUpdate.momentum ?? 0).toBeGreaterThanOrEqual(0); // loser untouched by stigma
  });

  it("applies the decisive stigma to a winning NPC henka side at exactly −1.5", () => {
    const east = makeRikishi("east", 0, 0);
    const west = makeRikishi("west", 0, 0);
    const bout = makeBout(undefined);
    const result = makeResult("west");
    henkaLog(result, "west");
    const { westUpdate } = computeTacticAftermath(bout, result, east, west, {
      west: "HENKA",
    });
    expect(westUpdate.momentum).toBeCloseTo(-1.5, 9);
  });

  it("clamps the integrated momentum at the canonical boundary — 4.8 + 0.4 → 5", () => {
    const east = makeRikishi("east", 0, 4.8);
    const west = makeRikishi("west");
    const bout = makeBout("east", "ALL_OUT");
    const result = makeResult("east");
    const { eastUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate.momentum).toBe(5);
  });

  it("canonicalizes a corrupt legacy base before integrating — never 50.x", () => {
    const east = makeRikishi("east", 0, 50);
    const west = makeRikishi("west");
    const bout = makeBout("east", "YOTSU_BELT");
    const result = makeResult("east");
    const { eastUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate.momentum).toBeLessThanOrEqual(5);
    expect(eastUpdate.momentum).toBeGreaterThanOrEqual(-5);
  });

  it("produces identical momentum deltas on east and west for the same tactic and outcome", () => {
    for (const side of ["east", "west"] as const) {
      const east = makeRikishi("east", 0, 0);
      const west = makeRikishi("west", 0, 0);
      const bout = makeBout(undefined);
      const result = makeResult(side);
      const { eastUpdate, westUpdate } = computeTacticAftermath(bout, result, east, west, {
        east: "ALL_OUT",
        west: "ALL_OUT",
      });
      const winnerUpdate = side === "east" ? eastUpdate : westUpdate;
      const loserUpdate = side === "east" ? westUpdate : eastUpdate;
      expect(winnerUpdate.momentum).toBeCloseTo(0.4, 9);
      expect(loserUpdate.momentum).toBeCloseTo(-0.4, 9);
    }
  });

  it("sets injury multiplier when a tactician loses", () => {
    const east = makeRikishi("east", 0, 0);
    const west = makeRikishi("west");
    const bout = makeBout("east", "ALL_OUT");
    const result = makeResult("west");
    const { injuryMultiplier } = computeTacticAftermath(bout, result, east, west);
    expect(injuryMultiplier).toBeGreaterThanOrEqual(1.0);
  });

  it("skips tactic effects on fusensho — momentum stays a no-op", () => {
    const east = makeRikishi("east", 10, 0);
    const west = makeRikishi("west");
    const bout = makeBout("east", "ALL_OUT");
    const result = makeResult("east", "fusensho");
    const { eastUpdate, injuryMultiplier } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate).toEqual({});
    expect(injuryMultiplier).toBe(1.0);
  });

  it("applies NPC-side tactic effects via cpuTacticOverride (legacy)", () => {
    const east = makeRikishi("east", 0, 0);
    const west = makeRikishi("west", 0, 0);
    const bout = { ...makeBout("east"), cpuTacticOverride: "ALL_OUT" as BoutTactic };
    const result = makeResult("east");
    const { westUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(westUpdate.fatigue).toBeGreaterThan(0);
  });

  it("applies tactic effects to BOTH sides of an NPC-vs-NPC bout", () => {
    const east = makeRikishi("east", 0, 0);
    const west = makeRikishi("west", 0, 0);
    const bout = makeBout(undefined);
    const result = makeResult("east");
    const { eastUpdate, westUpdate } = computeTacticAftermath(bout, result, east, west, {
      east: "ALL_OUT",
      west: "YOTSU_BELT",
    });
    expect(eastUpdate.fatigue).toBeGreaterThan(0);
    expect(westUpdate.fatigue).toBeGreaterThan(0);
  });

  it("clamps fatigue to max", () => {
    const east = makeRikishi("east", 95, 0);
    const west = makeRikishi("west");
    const bout = makeBout("east", "ALL_OUT");
    const result = makeResult("east");
    const { eastUpdate } = computeTacticAftermath(bout, result, east, west);
    expect(eastUpdate.fatigue).toBeLessThanOrEqual(100);
  });
});
