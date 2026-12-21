/**
 * V17-D03 — the advisor's "foreign standout available" recommendation must
 * use the canonical foreign-slot count (`getForeignCountsByHeya`), which
 * includes signed-but-not-yet-materialized candidates. A roster-only count
 * recommends pursuing a foreign star while the player's slot is already
 * consumed by a pending signing.
 */
import { describe, it, expect } from "vitest";
import { generateRecommendations } from "@/engine/npc/advisor/AdvisorService";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createHeyaFixture as mockHeya, createWorldFixture as makeMockWorld } from "@tests/helpers/utils/factoryCore";
import type { TalentCandidate, TalentPoolWorldState } from "@/engine/types/talent";

function makeCandidate(overrides: Partial<TalentCandidate>): TalentCandidate {
  return MockFactory.createCandidate("c-x", {
    personId: "p-x",
    name: "Foreign Star",
    birthYear: 2005,
    originRegion: "Mongolia",
    nationality: "Mongolian",
    dualCitizen: false,
    tags: [],
    availabilityState: "available",
    competingSuitors: [],
    isEmergentProdigy: true,
    ...overrides,
  });
}

function emptyPool(poolType: "high_school" | "university" | "foreign"): import("@/engine/types/talent").TalentPoolState {
  return {
    poolId: `${poolType}-pool`,
    poolType,
    refreshCadence: "yearly",
    populationCap: 0,
    hiddenReserveCap: 0,
    candidatesVisible: [],
    candidatesHidden: [],
    lastRefreshWeek: 0,
    scarcityBand: "normal",
    qualityBand: "normal",
  };
}

function makePool(candidates: TalentCandidate[]): TalentPoolWorldState {
  return {
    version: "1.0.0",
    lastYearlyRefreshYear: 0,
    candidates: Object.fromEntries(candidates.map((c) => [c.candidateId, c])),
    pools: {
      high_school: emptyPool("high_school"),
      university: emptyPool("university"),
      foreign: {
        ...emptyPool("foreign"),
        candidatesVisible: candidates.map((c) => c.candidateId),
      },
    },
    playerScouting: {},
    departedIds: [],
  };
}

describe("advisor foreign-slot check uses canonical count (V17-D03)", () => {
  it("does not recommend a foreign star when a signed-pending foreigner occupies the slot", () => {
    const heya = mockHeya("h1", { rikishiIds: [] });
    const world = makeMockWorld({
      heyas: new Map([["h1", heya]]),
      playerHeyaId: "h1",
      rikishi: new Map(),
    });
    world.recruitment.talentPool = makePool([
      // Already signed by the player — occupies the foreign slot even
      // though no roster rikishi is foreign yet.
      makeCandidate({
        candidateId: "c-signed",
        personId: "p-signed",
        availabilityState: "signed",
        competingSuitors: [
          { heyaId: "h1", interestBand: "high", offerType: "standard", deadlineWeek: 12 },
        ],
        isEmergentProdigy: false,
      }),
      // A visible standout that would trigger the rec if the slot were open.
      makeCandidate({ candidateId: "c-star", personId: "p-star" }),
    ]);

    const recs = generateRecommendations(world, "h1");
    expect(recs.some((r) => r.id === "contested-foreign-recruit")).toBe(false);
  });

  it("recommends a foreign star when the slot is truly open", () => {
    const heya = mockHeya("h1", { rikishiIds: [] });
    const world = makeMockWorld({
      heyas: new Map([["h1", heya]]),
      playerHeyaId: "h1",
      rikishi: new Map(),
    });
    world.recruitment.talentPool = makePool([
      makeCandidate({ candidateId: "c-star", personId: "p-star" }),
    ]);

    const recs = generateRecommendations(world, "h1");
    expect(recs.some((r) => r.id === "contested-foreign-recruit")).toBe(true);
  });
});
