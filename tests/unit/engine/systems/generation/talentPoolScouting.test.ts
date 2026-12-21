import { describe, it, expect } from "vitest";
import { listVisibleCandidates } from "@/engine/generation/TalentPoolScouting";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";
import type { TalentCandidate, TalentPoolWorldState, TalentPoolType } from "@/engine/types/talent";

function makeCandidate(id: string, overrides: Partial<TalentCandidate> = {}): TalentCandidate {
  return {
    candidateId: id,
    personId: `person_${id}`,
    name: `Candidate ${id}`,
    birthYear: 2005,
    originRegion: "Mongolia",
    nationality: "Mongolia",
    visibilityBand: "rumored",
    reputationSeed: 50,
    tags: [],
    combatProfile: {
      archetype: "oshi",
      familyPreferences: { push: 10, belt: 0, trick: 0, speed: 0 },
      preferredGrip: "none",
      preferredGripDepth: "standard",
      statModifiers: {},
      counterFamily: "push",
      archetypeBehavior: {
        tachiaiSpeedBonus: 0,
        lateralMovementBonus: 0,
        edgeEscapeBonus: 0,
        beltTorqueBonus: 0,
        pushVelocityBonus: 0,
      },
    },
    availabilityState: "available",
    competingSuitors: [],
    poolType: "high_school",
    archetype: "oshi",
    style: "oshi",
    heightPotentialCm: 180,
    weightPotentialKg: 140,
    talentSeed: 50,
    temperament: { discipline: 50, volatility: 50 },
    ...overrides,
  };
}

function makeTalentPool(
  candidates: Record<string, TalentCandidate>,
  pools: Partial<
    Record<TalentPoolType, { candidatesVisible: string[]; candidatesHidden: string[] }>
  > = {}
): TalentPoolWorldState {
  return {
    version: "1.0.0",
    lastYearlyRefreshYear: 2025,
    candidates,
    pools: {
      high_school: {
        poolId: "hs",
        poolType: "high_school",
        refreshCadence: "monthly",
        populationCap: 20,
        hiddenReserveCap: 50,
        candidatesVisible: pools.high_school?.candidatesVisible ?? [],
        candidatesHidden: pools.high_school?.candidatesHidden ?? [],
        lastRefreshWeek: 1,
        scarcityBand: "normal",
        qualityBand: "normal",
      },
      university: {
        poolId: "uni",
        poolType: "university",
        refreshCadence: "monthly",
        populationCap: 20,
        hiddenReserveCap: 50,
        candidatesVisible: pools.university?.candidatesVisible ?? [],
        candidatesHidden: pools.university?.candidatesHidden ?? [],
        lastRefreshWeek: 1,
        scarcityBand: "normal",
        qualityBand: "normal",
      },
      foreign: {
        poolId: "foreign",
        poolType: "foreign",
        refreshCadence: "monthly",
        populationCap: 20,
        hiddenReserveCap: 50,
        candidatesVisible: pools.foreign?.candidatesVisible ?? [],
        candidatesHidden: pools.foreign?.candidatesHidden ?? [],
        lastRefreshWeek: 1,
        scarcityBand: "normal",
        qualityBand: "normal",
      },
    },
  };
}

describe("listVisibleCandidates", () => {
  it("returns empty array when talentPool is missing", () => {
    const world = makeMockWorld();
    expect(listVisibleCandidates(world, "high_school")).toEqual([]);
  });

  it("returns empty array when pool is missing", () => {
    const world = makeMockWorld({ recruitment: { talentPool: makeTalentPool({}) } });
    // Pool exists but has no visible candidates
    expect(listVisibleCandidates(world, "high_school")).toEqual([]);
  });

  it("returns all visible candidates for non-foreign pools", () => {
    const c1 = makeCandidate("c1");
    const c2 = makeCandidate("c2");
    const world = makeMockWorld({
      recruitment: {
        talentPool: makeTalentPool(
          { c1, c2 },
          { high_school: { candidatesVisible: ["c1", "c2"], candidatesHidden: [] } }
        ),
      },
      economy: {},
    });

    const result = listVisibleCandidates(world, "high_school");
    expect(result).toHaveLength(2);
    expect(result.map((c) => c.candidateId)).toEqual(["c1", "c2"]);
  });

  it("filters foreign candidates by regional presence >= 40", () => {
    const c1 = makeCandidate("c1", { originRegion: "Mongolia", poolType: "foreign" });
    const c2 = makeCandidate("c2", { originRegion: "Georgia", poolType: "foreign" });
    const heya = makeMockHeya("h1", {
      regionalPresence: { Mongolia: 10, Georgia: 85 },
    });
    const world = makeMockWorld({
      recruitment: {
        talentPool: makeTalentPool(
          { c1, c2 },
          { foreign: { candidatesVisible: ["c1", "c2"], candidatesHidden: [] } }
        ),
      },
      economy: {},
      playerHeyaId: "h1",
      heyas: new Map([["h1", heya]]),
    });

    const result = listVisibleCandidates(world, "foreign");
    expect(result).toHaveLength(1);
    expect(result[0].candidateId).toBe("c2");
  });

  it("returns all foreign candidates when no player heya", () => {
    const c1 = makeCandidate("c1", { originRegion: "Mongolia", poolType: "foreign" });
    const c2 = makeCandidate("c2", { originRegion: "Georgia", poolType: "foreign" });
    const world = makeMockWorld({
      recruitment: {
        talentPool: makeTalentPool(
          { c1, c2 },
          { foreign: { candidatesVisible: ["c1", "c2"], candidatesHidden: [] } }
        ),
      },
      economy: {},
    });

    const result = listVisibleCandidates(world, "foreign");
    expect(result).toHaveLength(2);
  });

  it("does not include undefined candidates from visible list", () => {
    const c1 = makeCandidate("c1");
    const world = makeMockWorld({
      recruitment: {
        talentPool: makeTalentPool(
          { c1 },
          { high_school: { candidatesVisible: ["c1", "ghost"], candidatesHidden: [] } }
        ),
      },
      economy: {},
    });

    const result = listVisibleCandidates(world, "high_school");
    expect(result).toHaveLength(1);
    expect(result[0].candidateId).toBe("c1");
  });
});
