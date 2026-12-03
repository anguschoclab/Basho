import { describe, it, expect } from "vitest";
import { narratePostBout } from "@/engine/bout/narrative/postbout";
import { narrateAftermath } from "@/engine/bout/narrative/aftermath";
import { narrateStakes } from "@/engine/bout/narrative/stakes";
import type { PbpPipeline } from "@/engine/bout/narrative/pipeline";
import { SeededRNG } from "@/engine/core/rng";
import { mockRikishi, makeMockWorld } from "@tests/unit/engine/utils";
import type { Rikishi } from "@/engine/types/rikishi";
import type { BoutResult } from "@/engine/types/basho";

/**
 * Golden-master characterization of the bout narrative pipeline.
 *
 * Written for the Wave 6 postbout/stakes split decision: these modules are
 * implementation icebergs (63/46 functions behind 2/1 exports) and previously
 * had NO output pinning — any refactor or content edit could silently alter
 * player-facing text. These pins capture exact pushed narrative lines across
 * a diverse scenario matrix, so any behavioral drift — including during a
 * future extraction — fails loudly here.
 *
 * Determinism: every scenario seeds its own SeededRNG; BardEngine.resolve is
 * deterministic given the rng. Snapshots must be byte-stable across runs.
 */

interface ScenarioOpts {
  seed: string;
  winner: "east" | "west";
  playerSide?: "east" | "west" | "none";
  resultOverrides?: Record<string, unknown>;
  winnerWins?: number;
  winnerLosses?: number;
  loserWins?: number;
  loserLosses?: number;
  day?: number;
  eastOverrides?: Record<string, unknown>;
  westOverrides?: Record<string, unknown>;
}

function pipeline(opts: ScenarioOpts): { p: PbpPipeline; pushed: string[] } {
  const east = mockRikishi("r-east", {
    heyaId: opts.playerSide === "east" ? "h-player" : "h-npc",
    ...(opts.eastOverrides ?? {}),
  }) as unknown as Rikishi;
  const west = mockRikishi("r-west", {
    heyaId: opts.playerSide === "west" ? "h-player" : "h-npc",
    ...(opts.westOverrides ?? {}),
  }) as unknown as Rikishi;
  const result = {
    winner: opts.winner,
    kimarite: "yorikiri",
    kimariteName: "yorikiri",
    duration: 14,
    excitementScore: 50,
    momentumScore: 0,
    log: [],
    pbp: [],
    ...(opts.resultOverrides ?? {}),
  } as unknown as BoutResult;

  const world = makeMockWorld({ playerHeyaId: "h-player" });
  const winnerRikishi = opts.winner === "east" ? east : west;
  const loserRikishi = opts.winner === "east" ? west : east;
  const pushed: string[] = [];

  const ww = opts.winnerWins ?? 8;
  const wl = opts.winnerLosses ?? 4;
  const lw = opts.loserWins ?? 5;
  const ll = opts.loserLosses ?? 7;
  const eastWins = opts.winner === "east" ? ww : lw;
  const eastLosses = opts.winner === "east" ? wl : ll;
  const westWins = opts.winner === "west" ? ww : lw;
  const westLosses = opts.winner === "west" ? wl : ll;
  const p = {
    result,
    east,
    west,
    world,
    push: (text: string, phase: string, tags?: string[]) =>
      pushed.push(JSON.stringify({ text, phase, tags: tags ?? [] })),
    rng: new SeededRNG(opts.seed),
    preBoutRng: new SeededRNG(`${opts.seed}-pre`),
    postBoutRng: new SeededRNG(`${opts.seed}-post`),
    winnerRikishi,
    loserRikishi,
    winnerWins: ww,
    winnerLosses: wl,
    loserWins: lw,
    loserLosses: ll,
    eastWins,
    eastLosses,
    westWins,
    westLosses,
    eastAge: 27,
    westAge: 24,
    day: opts.day ?? 12,
    lines: [],
  } as unknown as PbpPipeline;
  return { p, pushed };
}

const SCENARIOS: Record<string, ScenarioOpts> = {
  plainEastWin: { seed: "char-plain", winner: "east" },
  yushoRaceDecider: {
    seed: "char-yusho",
    winner: "west",
    resultOverrides: { isYushoRace: true, excitementScore: 90, momentumScore: 3 },
    winnerWins: 13,
    winnerLosses: 1,
    loserWins: 12,
    loserLosses: 2,
    day: 15,
  },
  kinboshiUpset: {
    seed: "char-kinboshi",
    winner: "west",
    resultOverrides: { isKinboshi: true, excitementScore: 95 },
  },
  drawTorinaoshi: {
    seed: "char-draw",
    winner: "east",
    resultOverrides: { isDraw: true, isTorinaoshi: true },
  },
  monoiiReview: {
    seed: "char-monoii",
    winner: "east",
    resultOverrides: { monoii: true, monoiiKind: "gunbai-sashi" },
  },
  kenshoHeavy: {
    seed: "char-kensho",
    winner: "east",
    resultOverrides: { kenshoEnvelopes: 12, excitementScore: 75 },
  },
  rareKimarite: {
    seed: "char-rare",
    winner: "west",
    resultOverrides: { kimarite: "mitokorozeme", kimariteName: "mitokorozeme" },
  },
  playerTacticWin: {
    seed: "char-tactic",
    winner: "east",
    playerSide: "east",
    resultOverrides: { tactics: { east: "HENKA" } },
  },
  kachiKoshiEdge: {
    seed: "char-kk",
    winner: "east",
    winnerWins: 8,
    winnerLosses: 7,
    day: 15,
  },
  hairDownMarathon: {
    seed: "char-hair",
    winner: "west",
    resultOverrides: { hairDown: true, duration: 90, excitementScore: 88 },
  },
};

describe("narrative pipeline characterization — golden masters", () => {
  for (const [name, opts] of Object.entries(SCENARIOS)) {
    it(`narratePostBout — ${name}`, () => {
      const { p, pushed } = pipeline(opts);
      narratePostBout(p);
      expect(pushed).toMatchSnapshot();
    });

    it(`narrateAftermath — ${name}`, () => {
      const { p, pushed } = pipeline(opts);
      narrateAftermath(p);
      expect(pushed).toMatchSnapshot();
    });

    it(`narrateStakes — ${name}`, () => {
      const { p, pushed } = pipeline(opts);
      narrateStakes(p);
      expect(pushed).toMatchSnapshot();
    });
  }

  it("is byte-deterministic across repeated runs", () => {
    const runOnce = () => {
      const { p, pushed } = pipeline(SCENARIOS.yushoRaceDecider);
      narratePostBout(p);
      narrateAftermath(p);
      narrateStakes(p);
      return pushed.join("\n");
    };
    expect(runOnce()).toBe(runOnce());
  });
});
