/**
 * WS6 — Foreign slot policy (canon §5.1–5.4, §9.3).
 *
 * The slot binds at debut (shindeshi kensa): a rikishi who debuted as a
 * foreign national occupies it until retirement — post-2010 JSA rule.
 * Only rikishi who held Japanese citizenship at debut (dual citizens,
 * foreign-born with a Japanese passport) never consume it.
 * NPC managers weight the slot: aggression from traits+quirk, and
 * sunk-cost reluctance to release a foreign rikishi.
 */
import { describe, it, expect } from "vitest";
import {
  candidateConsumesForeignSlot,
  foreignSlotOccupied,
  foreignSlotBidAggression,
  foreignRetentionMultiplier,
} from "@/engine/npc/ForeignSlotPolicy";
import { createHeyaFixture, createRikishiFixture, createWorldFixture, createOyakataFixture, createCandidate } from "@tests/helpers/utils/factoryCore";
import type { TalentCandidate } from "@/engine/types/talent";
import type { Oyakata } from "@/engine/types/oyakata";

function makeCandidate(overrides: Partial<TalentCandidate>): TalentCandidate {
  return createCandidate("c1", overrides);
}

function makeOyakata(overrides: Partial<Oyakata>): Oyakata {
  return createOyakataFixture("o1", overrides);
}

describe("candidateConsumesForeignSlot", () => {
  it("Japanese candidate does not consume the slot", () => {
    expect(candidateConsumesForeignSlot(makeCandidate({ nationality: "Japan" }))).toBe(false);
  });

  it("foreign-nationality candidate consumes the slot", () => {
    expect(
      candidateConsumesForeignSlot(
        makeCandidate({ nationality: "Mongolia", originRegion: "Mongolia" })
      )
    ).toBe(true);
  });

  it("dual citizen (foreign-born, Japanese citizenship) does NOT consume the slot (§5.3)", () => {
    expect(
      candidateConsumesForeignSlot(
        makeCandidate({
          nationality: "Mongolia",
          originRegion: "Mongolia",
          dualCitizen: true,
        })
      )
    ).toBe(false);
  });
});

describe("foreignSlotOccupied", () => {
  it("a naturalized incumbent still occupies the slot (post-2010 binding)", () => {
    const world = createWorldFixture({ year: 2030 });
    world.heyas.set("h1", createHeyaFixture("h1", { rikishiIds: ["r1"] }));
    world.rikishi.set(
      "r1",
      createRikishiFixture("r1", {
        id: "r1",
        heyaId: "h1",
        nationality: "Mongolia",
        citizenshipStatus: "naturalized",
      })
    );
    expect(foreignSlotOccupied(world, "h1")).toBe(true);
  });

  it("a dual citizen incumbent does not occupy the slot", () => {
    const world = createWorldFixture({ year: 2030 });
    world.heyas.set("h1", createHeyaFixture("h1", { rikishiIds: ["r1"] }));
    world.rikishi.set(
      "r1",
      createRikishiFixture("r1", {
        id: "r1",
        heyaId: "h1",
        nationality: "Mongolia",
        citizenshipStatus: "dual",
      })
    );
    expect(foreignSlotOccupied(world, "h1")).toBe(false);
  });

  it("a foreign incumbent occupies the slot", () => {
    const world = createWorldFixture({ year: 2030 });
    world.heyas.set("h1", createHeyaFixture("h1", { rikishiIds: ["r1"] }));
    world.rikishi.set(
      "r1",
      createRikishiFixture("r1", {
        id: "r1",
        heyaId: "h1",
        nationality: "Mongolia",
        citizenshipStatus: "foreign",
        joinedHeyaDate: "2029",
      })
    );
    expect(foreignSlotOccupied(world, "h1")).toBe(true);
  });
});

describe("foreignSlotBidAggression", () => {
  it("daring, ambitious managers bid harder for foreign talent", () => {
    const bold = foreignSlotBidAggression(
      makeOyakata({
        traits: { starBias: 0.9, patience: 0.5, riskTolerance: 0.9, identityRigidity: 0.2, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
        quirks: [],
      })
    );
    const meek = foreignSlotBidAggression(
      makeOyakata({
        traits: { starBias: 0.2, patience: 0.5, riskTolerance: 0.1, identityRigidity: 0.9, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
        quirks: [],
      })
    );
    expect(bold).toBeGreaterThan(meek);
    expect(bold).toBeGreaterThan(1);
    expect(meek).toBeLessThanOrEqual(1);
  });

  it("the 'Foreign Talent Believer' quirk boosts aggression", () => {
    const base = { riskTolerance: 0.5, patience: 0.5, starBias: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 };
    const believer = foreignSlotBidAggression(
      makeOyakata({ traits: { ...base }, quirks: ["foreign_talent_believer"] })
    );
    const plain = foreignSlotBidAggression(
      makeOyakata({ traits: { ...base }, quirks: [] })
    );
    expect(believer).toBeGreaterThan(plain);
  });
});

describe("foreignRetentionMultiplier — §9.3 sunk-cost reluctance", () => {
  const oya = makeOyakata({
    traits: { starBias: 0.9, patience: 0.5, riskTolerance: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 },
  });

  it("foreign-slot rikishi are retained measurably longer than natives", () => {
    const foreign = createRikishiFixture("rf", {
      id: "rf",
      heyaId: "h1",
      nationality: "Georgia",
      citizenshipStatus: "foreign",
      joinedHeyaDate: "2028",
    });
    const native = createRikishiFixture("rn", {
      id: "rn",
      heyaId: "h1",
      nationality: "Japan",
    });
    expect(foreignRetentionMultiplier(foreign, oya, 2030)).toBeGreaterThan(1);
    expect(foreignRetentionMultiplier(native, oya, 2030)).toBe(1);
  });
});
