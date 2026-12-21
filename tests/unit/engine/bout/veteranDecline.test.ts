import { describe, it, expect } from "vitest";
import { generateBoutNarrative } from "@/engine/bout/boutNarrative";
import { makeMockBasho } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { BoutResult, BashoName } from "@/engine/types/basho";
import type { WorldState } from "@/engine/types/world";
import type { Rikishi } from "@/engine/types/rikishi";
import type { PbpLine } from "@/engine/bout/boutNarrative";

function makeBoutResult(winner: "east" | "west"): BoutResult {
  return {
    boutId: "test-bout-vet",
    day: 10,
    winner,
    winnerRikishiId: winner === "east" ? "east-1" : "west-1",
    loserRikishiId: winner === "east" ? "west-1" : "east-1",
    kimarite: "yorikiri",
    kimariteName: "yorikiri",
    stance: "no-grip",
    tachiaiWinner: winner,
    duration: 12,
    upset: false,
    isKinboshi: false,
    isYushoRace: false,
    kenshoEnvelopes: 0,
    momentumScore: 0,
    inBoutInjury: null,
    isTimeout: false,
    log: [],
  };
}

function makeWorld(): WorldState {
  return makeMockWorld({
    seed: "test-vet-decline",
    year: 2025,
    week: 1,
    dayIndexGlobal: 1,
    cyclePhase: "active_basho",
    currentBasho: makeMockBasho({ year: 2025, day: 10, isActive: true }),
  });
}

function runNarrative(
  winnerDecline: Rikishi["declinePhase"],
  loserDecline: Rikishi["declinePhase"],
  winner: "east" | "west"
): PbpLine[] {
  const east = mockRikishi("east-1", {
    shikona: "EastMan",
    currentBashoWins: 5,
    currentBashoLosses: 5,
    declinePhase: winner === "east" ? winnerDecline : loserDecline,
  });
  const west = mockRikishi("west-1", {
    shikona: "WestMan",
    currentBashoWins: 5,
    currentBashoLosses: 5,
    declinePhase: winner === "west" ? winnerDecline : loserDecline,
  });

  const result = makeBoutResult(winner);
  const world = makeWorld();

  generateBoutNarrative(result, east, west, "hatsu" as BashoName, 10, "test-vet-decline", world);

  return result.pbpLines ?? [];
}

describe("Veteran Decline Narrative (B9)", () => {
  it("post-bout: adds father_time narrative when loser is in early-decline", () => {
    const lines = runNarrative(undefined, "early-decline", "east");
    const postBoutLines = lines.filter((e) => e.phase === "post_bout");
    const hasDeclineLine = postBoutLines.some(
      (e) =>
        e.tags?.includes("veteran") ||
        e.text.includes("Father time") ||
        e.text.includes("clock") ||
        e.text.includes("years")
    );
    expect(hasDeclineLine).toBe(true);
  });

  it("post-bout: adds father_time narrative when loser is in late-decline", () => {
    const lines = runNarrative(undefined, "late-decline", "east");
    const postBoutLines = lines.filter((e) => e.phase === "post_bout");
    const hasDeclineLine = postBoutLines.some(
      (e) =>
        e.tags?.includes("veteran") ||
        e.text.includes("Father time") ||
        e.text.includes("clock") ||
        e.text.includes("years")
    );
    expect(hasDeclineLine).toBe(true);
  });

  it("post-bout: adds father_time narrative when loser is in twilight", () => {
    const lines = runNarrative(undefined, "twilight", "east");
    const postBoutLines = lines.filter((e) => e.phase === "post_bout");
    const hasDeclineLine = postBoutLines.some(
      (e) =>
        e.tags?.includes("veteran") ||
        e.text.includes("Father time") ||
        e.text.includes("clock") ||
        e.text.includes("years")
    );
    expect(hasDeclineLine).toBe(true);
  });

  it("post-bout: adds defying_age narrative when winner is in late-decline", () => {
    const lines = runNarrative("late-decline", undefined, "east");
    const postBoutLines = lines.filter((e) => e.phase === "post_bout");
    const hasDefyingAge = postBoutLines.some(
      (e) =>
        e.tags?.includes("veteran") ||
        e.text.includes("Defying") ||
        e.text.includes("turns back") ||
        e.text.includes("silences")
    );
    expect(hasDefyingAge).toBe(true);
  });

  it("post-bout: adds defying_age narrative when winner is in twilight", () => {
    const lines = runNarrative("twilight", undefined, "east");
    const postBoutLines = lines.filter((e) => e.phase === "post_bout");
    const hasDefyingAge = postBoutLines.some(
      (e) =>
        e.tags?.includes("veteran") ||
        e.text.includes("Defying") ||
        e.text.includes("turns back") ||
        e.text.includes("silences")
    );
    expect(hasDefyingAge).toBe(true);
  });

  it("post-bout: does not add decline narrative when neither rikishi is in decline", () => {
    const lines = runNarrative("peak", "peak", "east");
    const postBoutLines = lines.filter((e) => e.phase === "post_bout");
    const hasDeclineLine = postBoutLines.some(
      (e) => e.text.includes("Father time") || e.text.includes("Defying age")
    );
    expect(hasDeclineLine).toBe(false);
  });

  it("post-bout: adds early_decline specific narrative when loser is in early-decline", () => {
    const lines = runNarrative(undefined, "early-decline", "east");
    const postBoutLines = lines.filter((e) => e.phase === "post_bout");
    // Should have some veteran-tagged line
    const hasVeteranTag = postBoutLines.some((e) => e.tags?.includes("veteran"));
    expect(hasVeteranTag).toBe(true);
  });
});
