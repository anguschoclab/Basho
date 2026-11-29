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
