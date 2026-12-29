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
  it("L8 lens unification — foreignSlotAggression drives; risk/star are inert", () => {
    // The pre-L8 formula keyed off riskTolerance+starBias and never read the
    // canonical trait. Pin the inversion: at identical foreignSlotAggression,
    // risk/star variation changes nothing; foreignSlotAggression variation
    // changes everything.
    const shared = { patience: 0.5, identityRigidity: 0.2, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 };
    const daringLowFsa = foreignSlotBidAggression(
      makeOyakata({
        traits: { ...shared, starBias: 0.9, riskTolerance: 0.9, foreignSlotAggression: 0.3 },
        quirks: [],
      })
    );
    const meekHighFsa = foreignSlotBidAggression(
      makeOyakata({
        traits: { ...shared, starBias: 0.2, riskTolerance: 0.1, foreignSlotAggression: 0.8 },
        quirks: [],
      })
    );
    // the daring/meek inversion: high risk+star with low pursuit posture
    // never opens a pipeline; low risk+star with high posture pursues fully.
    expect(daringLowFsa).toBe(0);
    expect(meekHighFsa).toBeCloseTo(1.0, 5);
    // risk/star alone is exactly inert — same fsa, opposite risk/star poles.
    const poleA = foreignSlotBidAggression(
      makeOyakata({ traits: { ...shared, starBias: 0.9, riskTolerance: 0.9, foreignSlotAggression: 0.55 }, quirks: [] })
    );
    const poleB = foreignSlotBidAggression(
      makeOyakata({ traits: { ...shared, starBias: 0.1, riskTolerance: 0.1, foreignSlotAggression: 0.55 }, quirks: [] })
    );
    expect(poleA).toBeCloseTo(poleB, 10);
  });

  it("L8 selectivity curve — exact posture mapping", () => {
    const traits = { riskTolerance: 0.5, patience: 0.5, starBias: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 };
    const at = (fsa: number, pipelineOpen = false) =>
      foreignSlotBidAggression(makeOyakata({ traits: { ...traits, foreignSlotAggression: fsa }, quirks: [] }), { pipelineOpen });
    // clamp01((posture − 0.45) / 0.3): zero at/below 0.45, full at ≥ 0.75 —
    // the recalibrated floor realizes the documented C1a anchor semantics
    // (at 0.35 the measured willing-bidder share was 76% of the league).
    expect(at(0.45)).toBe(0);
    expect(at(0.2)).toBe(0);
    expect(at(0.6)).toBeCloseTo(0.5, 5);
    expect(at(0.75)).toBeCloseTo(1.0, 5);
    expect(at(0.9)).toBeCloseTo(1.0, 5);
    // dual-citizen fluency adds 0.2×dualCitizenPreference when the channel is
    // live: 0.45 + 0.1 = 0.55 posture → (0.55−0.45)/0.3 ≈ 0.333.
    expect(at(0.45, true)).toBeCloseTo((0.45 + 0.2 * 0.5 - 0.45) / 0.3, 5);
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
