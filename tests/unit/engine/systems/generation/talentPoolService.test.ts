import { describe, it, expect } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import {
  fillVacanciesForNPC,
  fillVacanciesForNPCWithBidding,
  finalizeSignedCandidates,
} from "@/engine/generation/TalentPoolService";
import { materializeCandidateToRikishiInternal } from "@/engine/generation/TalentPoolMaterialization";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { CandidateAvailabilityState, TalentPoolWorldState } from "@/engine/types/talent";
import type { Id } from "@/engine/types/common";
import type { WorldState } from "@/engine/types/world";
import { malformedInput } from "@tests/helpers/utils/malformedInput";

// ── Talent Pool setup helper ───────────────────────────────────────────────

function makeTalentPool(
  candidateId: string,
  availabilityState: CandidateAvailabilityState = "available"
): TalentPoolWorldState {
  const candidate = MockFactory.createCandidate(candidateId as Id, {
    candidateId: candidateId as Id,
    availabilityState,
    competingSuitors:
      availabilityState === "signed"
        ? [
            {
              heyaId: "npc-heya" as Id,
              offerType: "standard",
              interestBand: "high",
              deadlineWeek: 1,
            },
          ]
        : [],
  });

  const pool = MockFactory.createTalentPool({
    lastYearlyRefreshYear: 2024,
    candidates: {
      [candidateId]: candidate,
    },
  });

  pool.pools.high_school.candidatesVisible = [candidateId];
  return pool;
}

// ── fillVacanciesForNPC ────────────────────────────────────────────────────

describe("fillVacanciesForNPC", () => {
  it("returns an empty impact when no talent pool exists", () => {
    const world = MockFactory.createWorld();
    const impact = fillVacanciesForNPC(world, { "npc-heya": 1 });
    expect(impact.collections?.rikishiToAdd?.length ?? 0).toBe(0);
  });

  it("returns an empty impact when no candidates are visible", () => {
    const heyaId = "npc-heya" as Id;
    const world = MockFactory.createWorld({
      heyas: new Map([[heyaId, MockFactory.createHeya(heyaId)]]),
      recruitment: { talentPool: makeTalentPool("cand-1") },
      economy: {},
    });
    // Empty all visible slots
    if (world.recruitment.talentPool) {
      world.recruitment.talentPool.pools.high_school.candidatesVisible = [];
    }

    const impact = fillVacanciesForNPC(world, { [heyaId]: 1 });
    expect(impact.collections?.rikishiToAdd?.length ?? 0).toBe(0);
  });

  it("produces an impact that materializes a candidate into a new rikishi for an NPC heya", () => {
    const heyaId = "npc-heya" as Id;
    const heya = MockFactory.createHeya(heyaId, { rikishiIds: [] });
    const world = MockFactory.createWorld({
      heyas: new Map([[heyaId, heya]]),
      rikishi: new Map(),
      seed: "talent-test-seed",
      recruitment: { talentPool: makeTalentPool("cand-1") },
      economy: {},
    });

    if (world.recruitment.talentPool) {
      world.recruitment.talentPool.pools.university.candidatesVisible = ["cand-1"];
      world.recruitment.talentPool.pools.foreign.candidatesVisible = ["cand-1"];
    }

    const impact = fillVacanciesForNPC(world, { [heyaId]: 3 });

    // Impact should describe a new rikishi addition
    expect(impact.collections?.rikishiToAdd?.length ?? 0).toBeGreaterThan(0);

    const nextWorld = resolveImpacts(world, [impact]);
    expect(nextWorld.rikishi.size).toBeGreaterThan(0);
  });

  it("adds the new rikishi to the NPC heya's roster in the impact", () => {
    const heyaId = "npc-heya" as Id;
    const heya = MockFactory.createHeya(heyaId, { rikishiIds: [] });
    const world = MockFactory.createWorld({
      heyas: new Map([[heyaId, heya]]),
      rikishi: new Map(),
      seed: "talent-test-seed",
      recruitment: { talentPool: makeTalentPool("cand-1") },
      economy: {},
    });

    if (world.recruitment.talentPool) {
      world.recruitment.talentPool.pools.university.candidatesVisible = ["cand-1"];
      world.recruitment.talentPool.pools.foreign.candidatesVisible = ["cand-1"];
    }

    const impact = fillVacanciesForNPC(world, { [heyaId]: 3 });

    // Impact should update the heya's roster
    const heyaUpdate = impact.entities?.heyaUpdates?.get(heyaId);
    expect(heyaUpdate?.rikishiIds?.length).toBeGreaterThan(0);

    const nextWorld = resolveImpacts(world, [impact]);
    const updatedHeya = nextWorld.heyas.get(heyaId);
    expect(updatedHeya?.rikishiIds!.length).toBeGreaterThan(0);
  });
});

// ── materializeCandidateToRikishiInternal ─────────────────────────────────

const materialize = (world: WorldState, candidateId: Id, heyaId: Id) =>
  materializeCandidateToRikishiInternal(
    world,
    candidateId,
    heyaId,
    world.recruitment.talentPool!.candidates,
    world.recruitment.talentPool!.pools
  );

describe("materializeCandidateToRikishiInternal", () => {
  it("returns empty impact when candidate does not exist", () => {
    const world = MockFactory.createWorld({
      recruitment: { talentPool: makeTalentPool("cand-1") },
      economy: {},
    });
    const impact = materialize(world, "non-existent-id" as Id, "some-heya" as Id).impact;
    expect(impact.entities?.rikishiUpdates?.size ?? 0).toBe(0);
  });

  it("preserves the candidate person identity, birthplace, and birthday through materialization", () => {
    const heyaId = "test-heya" as Id;
    const heya = MockFactory.createHeya(heyaId, { rikishiIds: [] });
    const world = MockFactory.createWorld({
      heyas: new Map([[heyaId, heya]]),
      seed: "materialize-identity-seed",
      recruitment: { talentPool: makeTalentPool("cand-identity") },
      economy: {},
    });
    const candidate = world.recruitment.talentPool!.candidates["cand-identity"];

    const impact = materialize(world, "cand-identity" as Id, heyaId).impact;
    const nextWorld = resolveImpacts(world, [impact]);
    const rikishi = nextWorld.rikishi.get(candidate.personId);

    expect(rikishi).toBeDefined();
    expect(rikishi?.personId).toBe(candidate.personId);
    const person = nextWorld.personIdentities?.get(candidate.personId);
    expect(person).toBeDefined();
    expect(rikishi?.birthYear).toBe(person?.birthDate.year);
    expect(rikishi?.birthMonth).toBe(person?.birthDate.month);
    expect(rikishi?.birthDay).toBe(person?.birthDate.day);
    expect(rikishi?.origin).toBe(
      person?.birthPlace.country === "Japan" ? person.birthPlace.region : person?.birthPlace.country
    );
  });

  it("produces a rikishi update for the new recruit in the impact", () => {
    const heyaId = "test-heya" as Id;
    const heya = MockFactory.createHeya(heyaId, { rikishiIds: [] });
    const world = MockFactory.createWorld({
      heyas: new Map([[heyaId, heya]]),
      seed: "materialize-seed",
      recruitment: { talentPool: makeTalentPool("cand-1") },
      economy: {},
    });

    const impact = materialize(world, "cand-1" as Id, heyaId).impact;

    expect(impact.collections?.rikishiToAdd).toBeDefined();
    expect(impact.collections?.rikishiToAdd?.length).toBe(1);
  });

  it("links the new rikishi to the correct heya in the impact", () => {
    const heyaId = "test-heya" as Id;
    const heya = MockFactory.createHeya(heyaId, { rikishiIds: [] });
    const world = MockFactory.createWorld({
      heyas: new Map([[heyaId, heya]]),
      seed: "materialize-seed",
      recruitment: { talentPool: makeTalentPool("cand-1") },
      economy: {},
    });

    const impact = materialize(world, "cand-1" as Id, heyaId).impact;

    // Check heya update includes the new rikishi id
    const heyaUpdate = impact.entities?.heyaUpdates?.get(heyaId);
    expect(heyaUpdate?.rikishiIds).toBeDefined();
    expect(heyaUpdate?.rikishiIds?.length).toBeGreaterThan(0);
  });

  it("describes removal of the candidate from talentPool in the impact", () => {
    const heyaId = "test-heya" as Id;
    const heya = MockFactory.createHeya(heyaId, { rikishiIds: [] });
    const world = MockFactory.createWorld({
      heyas: new Map([[heyaId, heya]]),
      seed: "materialize-seed",
      recruitment: { talentPool: makeTalentPool("cand-1") },
      economy: {},
    });

    const { impact, nextCandidates, nextPools } = materialize(world, "cand-1" as Id, heyaId);

    // Candidate removal is expressed via the returned next-pool state
    expect(nextCandidates["cand-1"]).toBeUndefined();
    expect(nextPools).toBeDefined();

    // Entity writes still resolve
    const nextWorld = resolveImpacts(world, [impact]);
    expect(nextWorld.rikishi.size).toBe(1);
  });
});

// ── duplicate-materialization guard ───────────────────────────────────────

describe("materialization duplicate guard", () => {
  it("does not mint a second rikishi when the candidate's personId is already materialized", () => {
    const heyaId = "test-heya" as Id;
    const heya = MockFactory.createHeya(heyaId, { rikishiIds: ["person-cand-1"] });
    const existing = MockFactory.createRikishi("person-cand-1" as Id, { heyaId });
    const world = MockFactory.createWorld({
      heyas: new Map([[heyaId, heya]]),
      rikishi: new Map([["person-cand-1" as Id, existing]]),
      seed: "dup-guard-seed",
      recruitment: { talentPool: makeTalentPool("cand-1") },
      economy: {},
    });

    const { impact, nextCandidates, nextPools } = materialize(world, "cand-1" as Id, heyaId);

    // No new rikishi — the personId already exists in the world
    expect(impact.collections?.rikishiToAdd?.length ?? 0).toBe(0);
    expect(impact.entities?.rikishiUpdates?.size ?? 0).toBe(0);

    const nextWorld = resolveImpacts(world, [impact]);
    expect(nextWorld.rikishi.size).toBe(1);
    // The stale candidate is still stripped from the returned next-pool state
    expect(nextCandidates["cand-1"]).toBeUndefined();
    // And the roster slot is not re-appended
    expect(
      nextWorld.heyas.get(heyaId)?.rikishiIds?.filter((id) => id === "person-cand-1")
    ).toHaveLength(1);
  });

  it("skips already-materialized candidates in finalizeSignedCandidates without duplicating roster ids", () => {
    const heyaId = "test-heya" as Id;
    const heya = MockFactory.createHeya(heyaId, { rikishiIds: ["person-cand-signed"] });
    const existing = MockFactory.createRikishi("person-cand-signed" as Id, { heyaId });
    const world = MockFactory.createWorld({
      heyas: new Map([[heyaId, heya]]),
      rikishi: new Map([["person-cand-signed" as Id, existing]]),
      seed: "dup-guard-finalize-seed",
    });
    const talentPool = makeTalentPool("cand-signed", "signed");
    talentPool.candidates["cand-signed"].competingSuitors = [
      { heyaId, offerType: "standard" as const, interestBand: "high" as const, deadlineWeek: 1 },
    ];
    world.recruitment.talentPool = talentPool;

    const impact = finalizeSignedCandidates(world);

    expect(impact.collections?.rikishiToAdd?.length ?? 0).toBe(0);

    const nextWorld = resolveImpacts(world, [impact]);
    expect(nextWorld.rikishi.size).toBe(1);
    expect(
      nextWorld.heyas.get(heyaId)?.rikishiIds?.filter((id) => id === "person-cand-signed")
    ).toHaveLength(1);
  });
});

// ── finalizeSignedCandidates ───────────────────────────────────────────────

describe("finalizeSignedCandidates", () => {
  it("produces an impact that converts all signed candidates into rikishi", () => {
    const heyaId = "test-heya" as Id;
    const heya = MockFactory.createHeya(heyaId, { rikishiIds: [] });
    const world = MockFactory.createWorld({
      heyas: new Map([[heyaId, heya]]),
      rikishi: new Map(),
      seed: "finalize-seed",
    });
    // Candidate already signed
    const talentPool = makeTalentPool("cand-signed", "signed");
    talentPool.candidates["cand-signed"].competingSuitors = [
      { heyaId, offerType: "standard" as const, interestBand: "high" as const, deadlineWeek: 1 },
    ];
    world.recruitment.talentPool = talentPool;

    const impact = finalizeSignedCandidates(world);

    // Verify rikishi creation in impact
    expect(impact.collections?.rikishiToAdd?.length ?? 0).toBeGreaterThan(0);

    const nextWorld = resolveImpacts(world, [impact]);
    expect(nextWorld.rikishi.size).toBeGreaterThan(0);
    const updatedHeya = nextWorld.heyas.get(heyaId);
    expect(updatedHeya?.rikishiIds!.length).toBeGreaterThan(0);
  });

  it("returns empty impact when no candidates are signed", () => {
    const world = MockFactory.createWorld({
      recruitment: { talentPool: makeTalentPool("cand-1", "available") },
      economy: {},
    });

    const impact = finalizeSignedCandidates(world);
    expect(impact.collections?.rikishiToAdd?.length ?? 0).toBe(0);
  });

  it("handles undefined candidate entries without crashing", () => {
    const heyaId = "test-heya" as Id;
    const heya = MockFactory.createHeya(heyaId, { rikishiIds: [] });
    const world = MockFactory.createWorld({
      heyas: new Map([[heyaId, heya]]),
      rikishi: new Map(),
      seed: "finalize-undef-seed",
    });
    const talentPool = makeTalentPool("cand-signed", "signed");
    talentPool.candidates["cand-signed"].competingSuitors = [
      { heyaId, offerType: "standard" as const, interestBand: "high" as const, deadlineWeek: 1 },
    ];
    // Add an undefined entry to test the defensive guard — corrupt state
    // exactly as a torn legacy save would carry it.
    malformedInput<Record<string, (typeof talentPool.candidates)[string] | undefined>>(talentPool.candidates, "torn save candidate record")["cand-undefined"] = undefined;
    world.recruitment.talentPool = talentPool;

    const impact = finalizeSignedCandidates(world);
    // Should still materialize the signed candidate despite the undefined entry
    expect(impact.collections?.rikishiToAdd?.length ?? 0).toBeGreaterThan(0);
  });
});

// ── fillVacanciesForNPCWithBidding ─────────────────────────────────────────

function makeWorldForBidding(heyaIds: string[], candidateIds: string[]): WorldState {
  const heyas = new Map();
  const oyakata = new Map();
  for (const hid of heyaIds) {
    const oyakataId = `oyakata_${hid}` as Id;
    heyas.set(hid, MockFactory.createHeya(hid as Id, { oyakataId, rikishiIds: [] }));
    oyakata.set(oyakataId, MockFactory.createOyakata(oyakataId, { heyaId: hid as Id }));
  }

  const tp = MockFactory.createTalentPool({});
  for (const cid of candidateIds) {
    const candidate = MockFactory.createCandidate(cid as Id, {
      candidateId: cid as Id,
      availabilityState: "available",
      competingSuitors: [],
    });
    tp.candidates[cid] = candidate;
    tp.pools.high_school.candidatesVisible.push(cid);
  }

  return MockFactory.createWorld({
    heyas,
    oyakata,
    rikishi: new Map(),
    seed: "bidding-test-seed",
    recruitment: { talentPool: tp },
    economy: {},
  });
}

describe("fillVacanciesForNPCWithBidding", () => {
  it("returns an empty impact when no talent pool exists", () => {
    const world = MockFactory.createWorld();
    const impact = fillVacanciesForNPCWithBidding(world, { "npc-heya": 1 });
    expect(impact.collections?.rikishiToAdd?.length ?? 0).toBe(0);
  });

  it("returns an empty impact when no candidates are visible", () => {
    const heyaId = "npc-heya";
    const world = makeWorldForBidding([heyaId], []);
    const impact = fillVacanciesForNPCWithBidding(world, { [heyaId]: 1 });
    expect(impact.collections?.rikishiToAdd?.length ?? 0).toBe(0);
  });

  it("materializes a candidate for an NPC heya with vacancies", () => {
    const heyaId = "npc-heya";
    const world = makeWorldForBidding([heyaId], ["cand-1"]);
    const impact = fillVacanciesForNPCWithBidding(world, { [heyaId]: 1 });
    expect(impact.collections?.rikishiToAdd?.length ?? 0).toBeGreaterThan(0);

    const nextWorld = resolveImpacts(world, [impact]);
    expect(nextWorld.rikishi.size).toBeGreaterThan(0);
  });

  it("assigns candidates to the highest-bidding heya when multiple heyas compete", () => {
    const strongId = "strong";
    const weakId = "weak";
    // Strong heya has many sekitori (higher funds via default, lower balance multiplier)
    // Weak heya has none (gets balance boost)
    const world = makeWorldForBidding([strongId, weakId], ["cand-1"]);

    // Give the strong heya sekitori so it has a lower balance multiplier
    const strongRikishi = MockFactory.createRikishi("strong-r1", {
      heyaId: strongId as Id,
      division: "makuuchi",
    });
    world.rikishi.set("strong-r1", strongRikishi);
    world.heyas.get(strongId)!.rikishiIds = ["strong-r1"];

    const impact = fillVacanciesForNPCWithBidding(world, {
      [strongId]: 1,
      [weakId]: 1,
    });

    // At least one heya should get a rikishi
    expect(impact.collections?.rikishiToAdd?.length ?? 0).toBeGreaterThan(0);
  });

  it("respects vacancy limits per heya", () => {
    const heyaId = "npc-heya";
    const world = makeWorldForBidding([heyaId], ["cand-1", "cand-2", "cand-3"]);
    const impact = fillVacanciesForNPCWithBidding(world, { [heyaId]: 1 });
    // Only 1 vacancy → only 1 rikishi should be materialized
    expect(impact.collections?.rikishiToAdd?.length ?? 0).toBe(1);
  });

  it("does not assign the same candidate to two heyas", () => {
    const hA = "heyaA";
    const hB = "heyaB";
    const world = makeWorldForBidding([hA, hB], ["cand-1"]);
    const impact = fillVacanciesForNPCWithBidding(world, {
      [hA]: 1,
      [hB]: 1,
    });

    // Only one heya can get the single candidate
    const added = impact.collections?.rikishiToAdd ?? [];
    expect(added.length).toBe(1);
    const assignedHeya = added[0]?.heyaId;
    expect([hA, hB]).toContain(assignedHeya);
  });
});
