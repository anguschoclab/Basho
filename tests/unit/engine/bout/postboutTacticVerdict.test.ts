import { describe, it, expect } from "vitest";
import { narratePostBout } from "@/engine/bout/narrative/postbout";
import { buildPipeline } from "@/engine/bout/narrative/pipeline";
import type { PbpPipeline } from "@/engine/bout/narrative/pipeline";
import { SeededRNG } from "@/engine/core/rng";
import { mockBoutResult } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";
import type { BoutResult } from "@/engine/types/basho";
import type { BoutTactic } from "@/engine/types/combat";

/**
 * T2-G3: the post-bout tactic-verdict beat — when the player's corner called a
 * non-STANDARD tactic the narrative must say whether it paid off or backfired;
 * STANDARD tactics, absent tactic data, and non-player bouts stay silent.
 */
function pipeline(opts: {
  playerSide?: "east" | "west" | "none";
  playerTactic?: BoutTactic;
  winner: "east" | "west";
}): { p: PbpPipeline } {
  const east = mockRikishi("r-east", {
    heyaId: opts.playerSide === "east" ? "h-player" : "h-npc",
  });
  const west = mockRikishi("r-west", {
    heyaId: opts.playerSide === "west" ? "h-player" : "h-npc",
  });
  const result = mockBoutResult({
    winner: opts.winner,
    kimarite: "yorikiri",
    kimariteName: "yorikiri",
    tactics:
      opts.playerSide && opts.playerTactic
        ? opts.playerSide === "east"
          ? { east: opts.playerTactic }
          : { west: opts.playerTactic }
        : undefined,
  });

  const world = makeMockWorld({ playerHeyaId: "h-player" });
  const p = buildPipeline(result, east, west, undefined, 5, "t2-verdict", world);
  return { p };
}

describe("beatPostBoutTacticVerdict", () => {
  it("player's winning non-STANDARD call → 'paid off' verdict", () => {
    const { p } = pipeline({
      playerSide: "east",
      playerTactic: "ALL_OUT",
      winner: "east",
    });
    narratePostBout(p);
    expect(
      p.lines.some(
        (l) =>
          l.text.includes("paid off") ||
          l.text.includes("worked perfectly") ||
          l.text.includes("paid dividends") ||
          l.text.includes("secured the win") ||
          l.text.includes("proved decisive")
      )
    ).toBe(true);
    expect(p.lines.some((l) => l.text.includes("all-out assault"))).toBe(true);
  });

  it("player's losing non-STANDARD call → 'backfired' verdict", () => {
    const { p } = pipeline({
      playerSide: "west",
      playerTactic: "HENKA",
      winner: "east",
    });
    narratePostBout(p);
    expect(
      p.lines.some(
        (l) =>
          l.text.includes("backfired") ||
          l.text.includes("fell flat") ||
          l.text.includes("ineffective against") ||
          l.text.includes("failed to produce") ||
          l.text.includes("did not pan out")
      )
    ).toBe(true);
    expect(p.lines.some((l) => l.text.includes("sidestep gambit"))).toBe(true);
  });

  it("STANDARD tactic → no verdict line", () => {
    const { p } = pipeline({
      playerSide: "east",
      playerTactic: "STANDARD",
      winner: "east",
    });
    narratePostBout(p);
    expect(p.lines.some((l) => l.text.includes("paid off") || l.text.includes("backfired"))).toBe(false);
  });

  it("non-player bout → no verdict line", () => {
    const { p } = pipeline({
      playerSide: "none",
      playerTactic: "HENKA",
      winner: "east",
    });
    narratePostBout(p);
    expect(p.lines.some((l) => l.text.includes("paid off") || l.text.includes("backfired"))).toBe(false);
  });

  it("missing tactics data → no verdict line", () => {
    const { p } = pipeline({ playerSide: "east", winner: "east" });
    narratePostBout(p);
    expect(p.lines.some((l) => l.text.includes("paid off") || l.text.includes("backfired"))).toBe(false);
  });
});
