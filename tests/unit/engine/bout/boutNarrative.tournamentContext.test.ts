import { describe, it, expect, beforeEach } from "vitest";
import { generateBoutNarrative } from "@/engine/bout/boutNarrative";
import { BardEngine } from "@/engine/bard/BardEngine";
import { createRikishiFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";
import { makeBoutResult, makeBoutWorld } from "@tests/helpers/boutTestHelpers";
import type { BoutResult, BashoName } from "@/engine/types/basho";

function getPreBoutLines(result: BoutResult) {
  return (result.pbpLines ?? []).filter((l) => l.phase === "pre_bout");
}

const BASHO = "hatsu" as BashoName;

describe("generateBoutNarrative — tournament day context (T18)", () => {
  beforeEach(() => {
    BardEngine.resetCache();
  });

  it("T18.4: senshuraku (day 15) → senshuraku line with tag", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      currentBashoWins: 10,
      currentBashoLosses: 4,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 9,
      currentBashoLosses: 5,
    });
    const world = makeBoutWorld(east, west);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 15, "seed-senshuraku", world);
    const senshurakuLines = getPreBoutLines(result).filter((l) => l.tags?.includes("senshuraku"));
    expect(senshurakuLines.length).toBeGreaterThan(0);
  });

  it("T18.9: isYushoRace → yusho_race line", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      currentBashoWins: 12,
      currentBashoLosses: 2,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 12,
      currentBashoLosses: 2,
    });
    const world = makeBoutWorld(east, west);
    const result = makeBoutResult({ isYushoRace: true });
    generateBoutNarrative(result, east, west, BASHO, 13, "seed-yusho-race", world);
    const yushoLines = getPreBoutLines(result).filter((l) => l.tags?.includes("yusho_race"));
    expect(yushoLines.length).toBeGreaterThan(0);
  });

  it("T18.10: day 2-4 → no senshuraku or yusho_race tag (early days)", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      currentBashoWins: 1,
      currentBashoLosses: 1,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 1,
      currentBashoLosses: 1,
    });
    const world = makeBoutWorld(east, west);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 3, "seed-early-day", world);
    const senshurakuLines = getPreBoutLines(result).filter((l) => l.tags?.includes("senshuraku"));
    expect(senshurakuLines.length).toBe(0);
  });

  it("T18.6: day 5+ with standings leader → leaderboard line", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      currentBashoWins: 5,
      currentBashoLosses: 0,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 3,
      currentBashoLosses: 2,
    });
    const standings = new Map([
      ["r-east", { wins: 5, losses: 0 }],
      ["r-west", { wins: 3, losses: 2 }],
    ]);
    const basho = createBashoFixture({ day: 5, standings: standings });
    const world = makeBoutWorld(east, west, { currentBasho: basho });
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 5, "seed-leaderboard", world);
    const lbLines = getPreBoutLines(result).filter((l) => l.tags?.includes("tournament_context"));
    expect(lbLines.length).toBeGreaterThan(0);
  });

  it("T18.7: day 5+ with empty standings → no leaderboard line, no error", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      currentBashoWins: 5,
      currentBashoLosses: 0,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 3,
      currentBashoLosses: 2,
    });
    const basho = createBashoFixture({ day: 5, standings: new Map() });
    const world = makeBoutWorld(east, west, { currentBasho: basho });
    const result = makeBoutResult();
    expect(() => {
      generateBoutNarrative(result, east, west, BASHO, 5, "seed-empty-standings", world);
    }).not.toThrow();
  });

  it("T18.14: deterministic — same seed → same tournament context lines", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      currentBashoWins: 10,
      currentBashoLosses: 4,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 9,
      currentBashoLosses: 5,
    });
    const world = makeBoutWorld(east, west);
    const r1 = makeBoutResult();
    const r2 = makeBoutResult();
    generateBoutNarrative(r1, east, west, BASHO, 15, "seed-tournament-det", world);
    generateBoutNarrative(r2, east, west, BASHO, 15, "seed-tournament-det", world);
    expect(getPreBoutLines(r1).map((l) => l.text)).toEqual(getPreBoutLines(r2).map((l) => l.text));
  });

  it("T18.15: no [MISSING:] tokens in tournament context lines", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      currentBashoWins: 10,
      currentBashoLosses: 4,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 9,
      currentBashoLosses: 5,
    });
    const world = makeBoutWorld(east, west);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 15, "seed-tournament-missing", world);
    for (const line of getPreBoutLines(result)) {
      expect(line.text).not.toContain("[MISSING:");
    }
  });

  it("T18.16: nakabi (day 8) → midpoint-of-tournament line", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      currentBashoWins: 4,
      currentBashoLosses: 3,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 4,
      currentBashoLosses: 3,
    });
    const world = makeBoutWorld(east, west);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 8, "seed-nakabi", world);
    const text = getPreBoutLines(result)
      .map((l) => l.text.toLowerCase())
      .join(" ");
    expect(text).toMatch(/nakabi|midpoint|halfway/);
  });

  it("T18.17: day 7 does not produce the nakabi line", () => {
    const east = createRikishiFixture("r-east", { shikona: "Alpha" });
    const west = createRikishiFixture("r-west", { shikona: "Beta" });
    const world = makeBoutWorld(east, west);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 7, "seed-not-nakabi", world);
    const text = getPreBoutLines(result)
      .map((l) => l.text.toLowerCase())
      .join(" ");
    expect(text).not.toMatch(/nakabi/);
  });

  it("T18.18: two ozeki → ozeki-showdown line", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      rank: "ozeki",
      currentBashoWins: 6,
      currentBashoLosses: 1,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      rank: "ozeki",
      currentBashoWins: 5,
      currentBashoLosses: 2,
    });
    const world = makeBoutWorld(east, west);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 8, "seed-ozeki-showdown", world);
    const text = getPreBoutLines(result)
      .map((l) => l.text.toLowerCase())
      .join(" ");
    expect(text).toMatch(/ozeki/);
    expect(text).toMatch(/showdown|clash|rare|marquee/);
  });

  it("T18.19: bout participant tied for the lead → co-leader callout", () => {
    const east = createRikishiFixture("r-east", {
      shikona: "Alpha",
      currentBashoWins: 6,
      currentBashoLosses: 1,
    });
    const west = createRikishiFixture("r-west", {
      shikona: "Beta",
      currentBashoWins: 4,
      currentBashoLosses: 3,
    });
    const third = createRikishiFixture("r-other", {
      shikona: "Gamma",
      currentBashoWins: 6,
      currentBashoLosses: 1,
    });
    const basho = createBashoFixture({
      day: 8,
      standings: new Map([
        ["r-east", { wins: 6, losses: 1 }],
        ["r-west", { wins: 4, losses: 3 }],
        ["r-other", { wins: 6, losses: 1 }],
      ]),
    });
    const world = makeBoutWorld(east, west, { currentBasho: basho });
    world.rikishi.set(third.id, third);
    const result = makeBoutResult();
    generateBoutNarrative(result, east, west, BASHO, 8, "seed-co-leader", world);
    const text = getPreBoutLines(result)
      .map((l) => l.text.toLowerCase())
      .join(" ");
    expect(text).toMatch(/co-leader|joint leader|shares the lead|top of the leaderboard/);
  });
});
