import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { makeMockHeya, makeMockWorld, mockKeshoMawashi, mockRikishi } from "@tests/unit/engine/utils";

describe("canonical factory type-shape contracts", () => {
  it("createStaff produces the complete persistent Staff shape without invented fields", () => {
    const staff = MockFactory.createStaff("s1");

    expect(staff).not.toHaveProperty("active");
    for (const key of [
      "age",
      "careerPhase",
      "reputationBand",
      "loyaltyBand",
      "morale",
      "scandalExposure",
      "yearsAtBeya",
      "priorAffiliations",
      "successorEligible",
    ] as const) {
      expect(staff, `missing Staff.${key}`).toHaveProperty(key);
    }
  });

  it("createCandidate records the pipeline that produced the candidate", () => {
    const candidate = MockFactory.createCandidate("c1");

    expect(candidate.poolType).toBeTruthy();
    expect(["high_school", "university", "foreign"]).toContain(candidate.poolType);
  });

  it("engine mockRikishi does not carry a pre-segmentation root archetype", () => {
    const rikishi = mockRikishi("r1");

    expect(rikishi).not.toHaveProperty("archetype");
    expect(rikishi.combatProfile.archetype).toBeTruthy();
  });

  it("engine makeMockHeya uses a valid koenkai band and complete risk indicators", () => {
    const heya = makeMockHeya("h1");

    expect(["none", "weak", "moderate", "strong", "powerful"]).toContain(heya.koenkaiBand);
    expect(heya.riskIndicators).toEqual(
      expect.objectContaining({ financial: false, governance: false, rivalry: false }),
    );
  });

  it("engine makeMockWorld uses the segmented narrative events shape", () => {
    const world = makeMockWorld();

    expect(world).not.toHaveProperty("events");
    expect(world.narrative.events).toBeDefined();
  });

  it("mockKeshoMawashi produces required identity fields and a schema-valid creation stamp", () => {
    const mawashi = mockKeshoMawashi({ rikishiId: "r1" });

    expect(mawashi.id).toBeTruthy();
    expect(mawashi.heyaBrandId).toBeTruthy();
    expect(mawashi.createdAt).toEqual({ year: expect.any(Number), basho: expect.any(String) });
    expect(mawashi.createdAt).not.toHaveProperty("tier");
  });
});
