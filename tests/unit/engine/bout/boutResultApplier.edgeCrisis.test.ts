/**
 * boutResultApplier.edgeCrisis.test.ts
 *
 * D13 WS7 contract — the gameplay-affecting counting semantics of
 * `edgeCrisisSurvived`, which feeds banzuke performance scoring AND
 * KihakuService (+10 per event). The legacy count was side-blind: escapes in
 * the bout log were credited to the winner regardless of WHO was in crisis,
 * so a winner who dominated wire-to-wire could be credited with the losing
 * opponent's scramble. The pinned semantics: only the winner's OWN escapes
 * (log entries where data.side === winner and escaped === true) accumulate.
 */
import { describe, it, expect } from "vitest";
import { applyBoutResult } from "@/engine/bout/boutResultApplier";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { makeMockBasho } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { BoutResult, MatchSchedule, BoutLogEntry } from "@/engine/types/basho";

function makeBoutWorld(log: BoutLogEntry[]): { world: WorldState; match: MatchSchedule; result: BoutResult } {
  const world = makeMockWorld({ year: 2025 });
  const east = mockRikishi("east", { division: "makuuchi", rank: "maegashira" });
  const west = mockRikishi("west", { division: "makuuchi", rank: "maegashira" });
  world.rikishi.set("east", east);
  world.rikishi.set("west", west);
  world.competition.basho = makeMockBasho({
    id: "hatsu-2025",
    bashoName: "hatsu",
    year: 2025,
    day: 3,
    standings: new Map([
      ["east", { wins: 2, losses: 0, absences: 0 }],
      ["west", { wins: 1, losses: 1, absences: 0 }],
    ]),
  });

  const match: MatchSchedule = {
    boutId: "d3-east-west",
    day: 3,
    eastRikishiId: "east",
    westRikishiId: "west",
  };

  const result: BoutResult = {
    boutId: "d3-east-west",
    winner: "east",
    winnerRikishiId: "east",
    loserRikishiId: "west",
    kimarite: "utchari",
    kimariteName: "Utchari",
    stance: "migi-yotsu",
    tachiaiWinner: "west",
    duration: 18.2,
    upset: false,
    isKinboshi: false,
    log,
    kenshoEnvelopes: 0,
    momentumScore: 0,
    inBoutInjury: null,
    isTimeout: false,
  } as BoutResult;

  return { world, match, result };
}

function edgeCrisisEntry(side: "east" | "west", escaped: boolean): BoutLogEntry {
  return {
    phase: "edge_crisis",
    clock: 40,
    data: { side, escaped },
  } as BoutLogEntry;
}

function metricsOf(world: WorldState, id: string) {
  return world.competition.basho?.boutMetrics?.[id];
}

describe("applyBoutResult — edgeCrisisSurvived side-aware counting (D13 contract)", () => {
  it("credits the winner when the WINNER escaped at the rope", () => {
    const { world, match, result } = makeBoutWorld([edgeCrisisEntry("east", true)]);
    const next = resolveImpacts(world, [applyBoutResult(world, match, result)]);
    expect(metricsOf(next, "east")?.edgeCrisisSurvived).toBe(1);
  });

  it("does NOT credit the winner for the LOSER's escape", () => {
    // west escaped at the rope but lost anyway — under the legacy side-blind
    // count the winner absorbed this credit.
    const { world, match, result } = makeBoutWorld([edgeCrisisEntry("west", true)]);
    const next = resolveImpacts(world, [applyBoutResult(world, match, result)]);
    expect(metricsOf(next, "east")?.edgeCrisisSurvived ?? 0).toBe(0);
  });

  it("ignores non-escape crisis entries", () => {
    const { world, match, result } = makeBoutWorld([
      edgeCrisisEntry("east", false),
      edgeCrisisEntry("east", false),
    ]);
    const next = resolveImpacts(world, [applyBoutResult(world, match, result)]);
    expect(metricsOf(next, "east")?.edgeCrisisSurvived ?? 0).toBe(0);
  });

  it("counts multiple winner escapes across a multi-tick crisis", () => {
    const { world, match, result } = makeBoutWorld([
      edgeCrisisEntry("east", true),
      edgeCrisisEntry("east", true),
    ]);
    const next = resolveImpacts(world, [applyBoutResult(world, match, result)]);
    expect(metricsOf(next, "east")?.edgeCrisisSurvived).toBe(2);
  });

  it("credits the opponent's failed conversion side-aware regardless of winner side", () => {
    // west in crisis, escapes — east failed to convert. Winner is east here
    // per fixture... so flip: make west the winner to check both sides.
    const { world, match, result } = makeBoutWorld([edgeCrisisEntry("east", true)]);
    const flipped: BoutResult = {
      ...result,
      winner: "west",
      winnerRikishiId: "west",
      loserRikishiId: "east",
    };
    const next = resolveImpacts(world, [applyBoutResult(world, match, flipped)]);
    // east was in crisis and escaped — but east LOST: east gets no survivor
    // credit (winner-only accumulation is deliberate).
    expect(metricsOf(next, "east")?.edgeCrisisSurvived ?? 0).toBe(0);
    // west won without ever being in crisis: zero.
    expect(metricsOf(next, "west")?.edgeCrisisSurvived ?? 0).toBe(0);
  });
});
