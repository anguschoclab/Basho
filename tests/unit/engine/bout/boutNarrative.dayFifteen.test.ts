/**
 * W AA — Day-15 Kyushu Basho commentary & feature tests.
 * Transcript items: sanshō stakes (AA1), title-decider playoff forcing (AA3),
 * clean-call edge (AA5), yokozuna showdown recall (AA8), playoff interviews.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { generateBoutNarrative } from "@/engine/bout/boutNarrative";
import { BardEngine } from "@/engine/bard/BardEngine";
import { mockRikishi } from "@tests/unit/engine/utils";
import { makeBoutResult, makeBoutWorld } from "@tests/helpers/boutTestHelpers";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import type { BashoName, BoutResult, BashoState } from "@/engine/types/basho";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { EngineEvent } from "@/engine/types/events";

const BASHO = "kyushu" as BashoName;

beforeEach(() => BardEngine.resetCache());

function narrate(
  east: Rikishi,
  west: Rikishi,
  world: WorldState,
  result: BoutResult = makeBoutResult(),
  day = 15,
  seed = "seed-d15"
): BoutResult {
  generateBoutNarrative(result, east, west, BASHO, day, seed, world);
  return result;
}

const tagged = (r: BoutResult, tag: string) =>
  (r.pbpLines ?? []).filter((l) => l.tags?.includes(tag as never)).map((l) => l.text);

function sanshoEvent(rikishiId: string, condition: string, prize?: string): EngineEvent {
  return {
    id: `ev-sansho-${rikishiId}-${condition}`,
    type: "SANSHO_CONDITIONAL" as EngineEvent["type"],
    year: 2026,
    week: 46,
    day: 15,
    phase: "basho" as EngineEvent["phase"],
    category: "banzuke_committee" as EngineEvent["category"],
    importance: "minor",
    scope: "rikishi" as EngineEvent["scope"],
    rikishiId,
    title: "Sansho conditional",
    summary: "test",
    data: {
      status: "sansho_conditional",
      condition,
      ...(prize ? { prize } : {}),
      rikishiId,
      day: 15,
    },
  };
}

function worldWithSansho(east: Rikishi, west: Rikishi, events: EngineEvent[]): WorldState {
  const basho = MockFactory.createBasho({
    day: 15,
    standings: new Map([
      [east.id, { wins: 8, losses: 6 }],
      [west.id, { wins: 8, losses: 6 }],
    ]),
  }) as BashoState;
  return makeBoutWorld(east, west, {
    currentBasho: basho,
    events: { version: "1.0.0", log: events, dedupe: {} },
  });
}

describe("AA1 — day-15 sanshō stakes", () => {
  it("narrates 'prize on the line' for a needs_win holder (names the prize)", () => {
    const east = mockRikishi("e-prize", { rank: "maegashira", division: "makuuchi" });
    const west = mockRikishi("w-plain", { rank: "maegashira", division: "makuuchi" });
    const world = worldWithSansho(east, west, [
      sanshoEvent(east.id, "needs_win", "Gino-sho"),
    ]);
    const r = narrate(east, west, world, makeBoutResult({ winner: "east" }));
    const lines = tagged(r, "sansho_stakes");
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join("\n")).toMatch(/Gino/);
  });

  it("narrates 'prize in the bag' for a secured holder", () => {
    const east = mockRikishi("e-sec", { rank: "sekiwake", division: "makuuchi" });
    const west = mockRikishi("w-plain", { rank: "maegashira", division: "makuuchi" });
    const world = worldWithSansho(east, west, [
      sanshoEvent(east.id, "secured", "Kanto-sho"),
    ]);
    const r = narrate(east, west, world);
    expect(tagged(r, "sansho_stakes").join("\n")).toMatch(/Kanto/);
  });

  it("clinches the prize when a needs_win holder wins", () => {
    const east = mockRikishi("e-clinch", { rank: "maegashira", division: "makuuchi" });
    const west = mockRikishi("w-plain", { rank: "maegashira", division: "makuuchi" });
    const world = worldWithSansho(east, west, [
      sanshoEvent(east.id, "needs_win", "Shukun-sho"),
    ]);
    const r = narrate(east, west, world, makeBoutResult({ winner: "east" }));
    expect(tagged(r, "sansho_stakes").join("\n")).toMatch(/Shukun/);
  });

  it("laments the missed prize when a needs_win holder loses", () => {
    const east = mockRikishi("e-miss", { rank: "maegashira", division: "makuuchi" });
    const west = mockRikishi("w-win", { rank: "maegashira", division: "makuuchi" });
    const world = worldWithSansho(east, west, [
      sanshoEvent(east.id, "needs_win", "Gino-sho"),
    ]);
    const r = narrate(east, west, world, makeBoutResult({ winner: "west" }));
    const lines = tagged(r, "sansho_stakes");
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join("\n")).toMatch(/Gino/);
  });

  it("is silent when nobody holds a conditional", () => {
    const east = mockRikishi("e-none", { rank: "maegashira", division: "makuuchi" });
    const west = mockRikishi("w-none", { rank: "maegashira", division: "makuuchi" });
    const world = worldWithSansho(east, west, []);
    const r = narrate(east, west, world);
    expect(tagged(r, "sansho_stakes")).toHaveLength(0);
  });
});

describe("AA3 — title-decider beat (must win to force playoff)", () => {
  function deciderWorld(east: Rikishi, west: Rikishi, standings: [string, number][]) {
    const basho = MockFactory.createBasho({
      day: 15,
      standings: new Map(standings.map(([id, wins]) => [id, { wins, losses: 14 - wins }])),
    }) as BashoState;
    return makeBoutWorld(east, west, { currentBasho: basho });
  }

  it("narrates 'must win to force playoff' for the one-behind contender", () => {
    const east = mockRikishi("e-contender", { rank: "sekiwake", division: "makuuchi" });
    const west = mockRikishi("w-scrub", { rank: "maegashira", division: "makuuchi" });
    const leader = mockRikishi("leader-1", { rank: "yokozuna", division: "makuuchi" });
    const world = deciderWorld(east, west, [
      [east.id, 13],
      [west.id, 9],
      [leader.id, 14],
    ]);
    world.rikishi.set(leader.id, leader);
    const r = narrate(east, west, world);
    const lines = tagged(r, "yusho_decider");
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join("\n")).toMatch(new RegExp(leader.shikona));
  });

  it("announces playoff_forced when the contender wins", () => {
    const east = mockRikishi("e-contender", { rank: "sekiwake", division: "makuuchi" });
    const west = mockRikishi("w-scrub", { rank: "maegashira", division: "makuuchi" });
    const leader = mockRikishi("leader-1", { rank: "yokozuna", division: "makuuchi" });
    const world = deciderWorld(east, west, [
      [east.id, 13],
      [west.id, 9],
      [leader.id, 14],
    ]);
    world.rikishi.set(leader.id, leader);
    const r = narrate(east, west, world, makeBoutResult({ winner: "east" }));
    const lines = tagged(r, "yusho_decider");
    expect(lines.join("\n")).toMatch(/playoff|playoff/i);
  });

  it("announces title_decided when the contender loses", () => {
    const east = mockRikishi("e-contender", { rank: "sekiwake", division: "makuuchi" });
    const west = mockRikishi("w-scrub", { rank: "maegashira", division: "makuuchi" });
    const leader = mockRikishi("leader-1", { rank: "yokozuna", division: "makuuchi" });
    const world = deciderWorld(east, west, [
      [east.id, 13],
      [west.id, 9],
      [leader.id, 14],
    ]);
    world.rikishi.set(leader.id, leader);
    const r = narrate(east, west, world, makeBoutResult({ winner: "west" }));
    const lines = tagged(r, "yusho_decider");
    expect(lines.join("\n")).toMatch(new RegExp(leader.shikona));
  });

  it("fires the three-way variant when both fighters are one back", () => {
    const east = mockRikishi("e-oneback", { rank: "sekiwake", division: "makuuchi" });
    const west = mockRikishi("w-oneback", { rank: "komusubi", division: "makuuchi" });
    const leader = mockRikishi("leader-1", { rank: "yokozuna", division: "makuuchi" });
    const world = deciderWorld(east, west, [
      [east.id, 13],
      [west.id, 13],
      [leader.id, 14],
    ]);
    world.rikishi.set(leader.id, leader);
    const r = narrate(east, west, world);
    expect(tagged(r, "yusho_decider").length).toBeGreaterThan(0);
  });

  it("does not fire when both are already tied at the top (playoff-scenario lane)", () => {
    const east = mockRikishi("e-tied", { rank: "yokozuna", division: "makuuchi" });
    const west = mockRikishi("w-tied", { rank: "ozeki", division: "makuuchi" });
    const world = deciderWorld(east, west, [
      [east.id, 14],
      [west.id, 14],
    ]);
    const r = narrate(east, west, world);
    expect(tagged(r, "yusho_decider")).toHaveLength(0);
  });

  it("does not fire before senshuraku", () => {
    const east = mockRikishi("e-contender", { rank: "sekiwake", division: "makuuchi" });
    const west = mockRikishi("w-scrub", { rank: "maegashira", division: "makuuchi" });
    const leader = mockRikishi("leader-1", { rank: "yokozuna", division: "makuuchi" });
    const basho = MockFactory.createBasho({
      day: 14,
      standings: new Map([
        [east.id, { wins: 12, losses: 2 }],
        [west.id, { wins: 8, losses: 6 }],
        [leader.id, { wins: 13, losses: 1 }],
      ]),
    }) as BashoState;
    const world = makeBoutWorld(east, west, { currentBasho: basho });
    world.rikishi.set(leader.id, leader);
    const r = narrate(east, west, world, makeBoutResult(), 14);
    expect(tagged(r, "yusho_decider")).toHaveLength(0);
  });
});

describe("AA5 — clean-call edge extension", () => {
  function edgeWorld(east: Rikishi, west: Rikishi) {
    const basho = MockFactory.createBasho({
      day: 15,
      standings: new Map([
        [east.id, { wins: 8, losses: 6 }],
        [west.id, { wins: 8, losses: 6 }],
      ]),
    }) as BashoState;
    return makeBoutWorld(east, west, { currentBasho: basho });
  }

  it("fires 'judges saw no need to confer' on a clean forced-out edge finish", () => {
    const east = mockRikishi("e-push", { rank: "maegashira", division: "makuuchi" });
    const west = mockRikishi("w-edge", { rank: "maegashira", division: "makuuchi" });
    const result = makeBoutResult({
      winner: "east",
      monoii: false,
      log: [
        { phase: "tachiai", data: { tick: 0 } },
        {
          phase: "edge_crisis",
          data: { side: "west", escaped: false, forced: true, controversial: false },
        },
      ],
    });
    const r = narrate(east, west, edgeWorld(east, west), result);
    expect(tagged(r, "close_call").length).toBeGreaterThan(0);
  });

  it("stays silent when the forced-out was controversial (mono-ii territory)", () => {
    const east = mockRikishi("e-push", { rank: "maegashira", division: "makuuchi" });
    const west = mockRikishi("w-edge", { rank: "maegashira", division: "makuuchi" });
    const result = makeBoutResult({
      winner: "east",
      monoii: true,
      log: [
        {
          phase: "edge_crisis",
          data: { side: "west", escaped: false, forced: true, controversial: true },
        },
      ],
    });
    const r = narrate(east, west, edgeWorld(east, west), result);
    expect(tagged(r, "close_call")).toHaveLength(0);
  });

  it("keeps the original hair-down clean-call path working", () => {
    const east = mockRikishi("e-throw", { rank: "maegashira", division: "makuuchi" });
    const west = mockRikishi("w-down", { rank: "maegashira", division: "makuuchi" });
    const result = makeBoutResult({
      winner: "east",
      monoii: false,
      hairDown: true,
      kimarite: "uwatenage",
    });
    const r = narrate(east, west, edgeWorld(east, west), result);
    expect(tagged(r, "close_call").length).toBeGreaterThan(0);
  });
});

describe("AA8 — yokozuna showdown recall", () => {
  function showdownWorld(east: Rikishi, west: Rikishi, day = 15) {
    const basho = MockFactory.createBasho({
      day,
      standings: new Map([
        [east.id, { wins: 13, losses: 1 }],
        [west.id, { wins: 13, losses: 1 }],
      ]),
    }) as BashoState;
    return makeBoutWorld(east, west, { currentBasho: basho });
  }

  it("recalls the last deep-day yokozuna clash from history", () => {
    const prior = mockRikishi("yoko-old", { rank: "yokozuna", division: "makuuchi" });
    const east = mockRikishi("e-yoko", {
      rank: "yokozuna",
      division: "makuuchi",
      history: [
        {
          opponentId: prior.id,
          win: true,
          kimarite: "yorikiri",
          bashoId: "hatsu-2024",
          day: 14,
          year: 2024,
        },
        {
          opponentId: "some-maegashira",
          win: true,
          kimarite: "yorikiri",
          bashoId: "haru-2024",
          day: 13,
          year: 2024,
        },
      ],
    });
    const west = mockRikishi("w-yoko", { rank: "yokozuna", division: "makuuchi" });
    const world = showdownWorld(east, west);
    world.rikishi.set(prior.id, prior);
    const r = narrate(east, west, world);
    const lines = tagged(r, "yokozuna_showdown");
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join("\n")).toMatch(/Hatsu 2024/);
  });

  it("uses the no-recall variant when no prior deep yokozuna clash exists", () => {
    const east = mockRikishi("e-yoko", { rank: "yokozuna", division: "makuuchi", history: [] });
    const west = mockRikishi("w-yoko", { rank: "yokozuna", division: "makuuchi" });
    const r = narrate(east, west, showdownWorld(east, west));
    expect(tagged(r, "yokozuna_showdown").length).toBeGreaterThan(0);
  });

  it("does not fire for non-yokozuna pairings or before day 13", () => {
    const east = mockRikishi("e-yoko", { rank: "yokozuna", division: "makuuchi" });
    const west = mockRikishi("w-ozeki", { rank: "ozeki", division: "makuuchi" });
    expect(tagged(narrate(east, west, showdownWorld(east, west)), "yokozuna_showdown")).toHaveLength(0);

    const west2 = mockRikishi("w-yoko", { rank: "yokozuna", division: "makuuchi" });
    expect(
      tagged(narrate(east, west2, showdownWorld(east, west2, 12), makeBoutResult(), 12), "yokozuna_showdown")
    ).toHaveLength(0);
  });
});
