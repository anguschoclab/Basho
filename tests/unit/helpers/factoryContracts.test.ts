import { createRikishiFixture, createHeyaFixture, createWorldFixture, createOyakataFixture, createSponsor, createSponsorRelationship, createKoenkai, createSponsorPool, createAcademyStaff, createMatchSchedule, createStaff, createCandidate, mockBashoResult, mockBoutResult, mockCareerSnapshot, mockEngineEvent, mockKeshoMawashi } from "@tests/helpers/utils/factoryCore";
import { describe, expect, it } from "vitest";
import { makeUIRikishi } from "@tests/helpers/utils/makeUIRikishi";
import { SeededRNG } from "@/engine/core/rng";
import { assertDefined } from "@tests/helpers/assertions";

describe("canonical factory type-shape contracts", () => {
  it("createSponsor produces the complete Sponsor shape", () => {
    const sponsor = createSponsor("sp1");

    for (const key of [
      "displayName",
      "category",
      "tier",
      "originRegionId",
      "industryTag",
      "toneTag",
      "loyalty",
      "scandalTolerance",
      "visibilityPreference",
      "active",
      "satisfaction",
      "createdAtTick",
      "lastSeenTick",
      "relationships",
    ] as const) {
      expect(sponsor, `missing Sponsor.${key}`).toHaveProperty(key);
    }
  });

  it("createSponsorRelationship produces the complete relationship shape", () => {
    const relationship = createSponsorRelationship("rel-1", {
      sponsorId: "sp-1",
      targetType: "heya",
      targetId: "h-1",
      role: "koenkai_member",
      strength: 3,
    });

    expect(relationship.relId).toBe("rel-1");
    expect(relationship.sponsorId).toBe("sp-1");
    expect(relationship.targetType).toBe("heya");
    expect(relationship.targetId).toBe("h-1");
    expect(relationship.role).toBe("koenkai_member");
    expect(relationship.strength).toBe(3);
    expect(relationship.startedAtTick).toBeGreaterThanOrEqual(0);
  });

  it("createKoenkai produces the complete Koenkai shape", () => {
    const koenkai = createKoenkai("k-1", { heyaId: "h-1" });

    expect(koenkai.koenkaiId).toBe("k-1");
    expect(koenkai.heyaId).toBe("h-1");
    expect(koenkai.strengthBand).toBeTruthy();
    expect(koenkai.members).toEqual([]);
    expect(koenkai.createdAtTick).toBeGreaterThanOrEqual(0);
    expect(koenkai.lastChangedTick).toBeGreaterThanOrEqual(0);
  });

  it("createSponsorPool preserves sponsor and koenkai maps by identity", () => {
    const sponsor = createSponsor("sp-1");
    const koenkai = createKoenkai("k-1", { heyaId: "h-1" });
    const sponsors = new Map([[sponsor.sponsorId, sponsor]]);
    const koenkais = new Map([[koenkai.koenkaiId, koenkai]]);

    const pool = createSponsorPool({ sponsors, koenkais });

    expect(pool.sponsors).toBe(sponsors);
    expect(pool.koenkais).toBe(koenkais);
    expect(pool.sponsors.get("sp-1")).toBe(sponsor);
    expect(pool.koenkais.get("k-1")).toBe(koenkai);
  });

  it("createAcademyStaff produces a complete academy-staff shape", () => {
    const staff = createAcademyStaff("astaff-1", { role: "head_coach", quality: 50 });

    expect(staff.id).toBe("astaff-1");
    expect(staff.role).toBe("head_coach");
    expect(staff.quality).toBe(50);
    expect(staff.hiredAtYear).toBeTypeOf("number");
    expect(staff.name).toBeTruthy();
  });

  it("createMatchSchedule produces a complete scheduled bout shape", () => {
    const match = createMatchSchedule(5, "r-east", "r-west");

    expect(match.boutId).toBe("bout-d5-r-east-r-west");
    expect(match.day).toBe(5);
    expect(match.eastRikishiId).toBe("r-east");
    expect(match.westRikishiId).toBe("r-west");
    expect(match.result).toBeNull();
  });

  it("createStaff produces the complete persistent Staff shape without invented fields", () => {
    const staff = createStaff("s1");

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
    const candidate = createCandidate("c1");

    expect(candidate.poolType).toBeTruthy();
    expect(["high_school", "university", "foreign"]).toContain(candidate.poolType);
  });

  it("engine mockRikishi completes partial potential overrides without dropping sibling defaults", () => {
    const rikishi = createRikishiFixture("r-potential", {
      potential: { weightKg: 160 },
    });

    expect(rikishi.potential?.weightKg).toBe(160);
    expect(rikishi.potential?.heightCm).toBeGreaterThan(0);
    expect(rikishi.potential?.developmentSpeed).toBeGreaterThan(0);
    expect(rikishi.potential?.ceilingFraction).toBeGreaterThan(0);
    expect(rikishi.potential?.profile).toBeTruthy();
    expect(rikishi.potential?.stats.power).toBeGreaterThan(0);
    expect(rikishi.potential?.stats.achievements?.specialPrizes).toEqual({
      shukunSho: 0,
      kantoSho: 0,
      ginoSho: 0,
    });
  });

  it("engine mockEngineEvent produces a schema-valid event and deep-merges data overrides", () => {
    const event = mockEngineEvent({
      type: "BASHO_STATUS",
      category: "discipline",
      data: { status: "gomenfuda_posted", heyaId: "heya-1" },
    });

    expect(event.id).toBeTruthy();
    expect(event.type).toBe("BASHO_STATUS");
    expect(event.year).toBeGreaterThan(0);
    expect(event.week).toBeGreaterThan(0);
    expect(event.phase).toBe("weekly");
    expect(event.category).toBe("discipline");
    expect(event.importance).toBe("minor");
    expect(event.scope).toBe("heya");
    expect(event.title).toBeTruthy();
    expect(event.summary).toBeTruthy();
    expect(event.data.status).toBe("gomenfuda_posted");
    expect(event.data.heyaId).toBe("heya-1");
  });

  it("engine mockBoutResult produces a schema-valid bout result and honors winner-side overrides", () => {
    const bout = mockBoutResult({ winner: "west" });

    expect(bout.winner).toBe("west");
    expect(bout.winnerRikishiId).toBe("west-1");
    expect(bout.loserRikishiId).toBe("east-1");
    expect(bout.stance).toBe("no-grip");
    expect(bout.tachiaiWinner).toBe("west");
    expect(bout.duration).toBeGreaterThan(0);
    expect(bout.kenshoEnvelopes).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(bout.log)).toBe(true);
  });

  it("engine mockBashoResult produces a schema-valid result and deep-merges prize overrides", () => {
    const result = mockBashoResult({
      year: 2024,
      bashoNumber: 2,
      bashoName: "haru",
      yusho: "r-champion",
      prizes: { yushoAmount: 10_000_000 },
    });

    expect(result.id).toBeTruthy();
    expect(result.year).toBe(2024);
    expect(result.bashoNumber).toBe(2);
    expect(result.bashoName).toBe("haru");
    expect(result.yusho).toBe("r-champion");
    expect(result.junYusho).toEqual([]);
    expect(result.prizes).toEqual({ yushoAmount: 10_000_000, specialPrizes: 0 });
  });

  it("engine mockCareerSnapshot produces a schema-valid snapshot and deep-merges prize overrides", () => {
    const snapshot = mockCareerSnapshot({
      division: "jonidan",
      wins: 2,
      losses: 5,
      specialPrizes: { shukunsho: true },
    });

    expect(snapshot.id).toBeTruthy();
    expect(snapshot.bashoId).toBeTruthy();
    expect(snapshot.rank).toBe("jonidan");
    expect(snapshot.division).toBe("jonidan");
    expect(snapshot.rankNumber).toBeGreaterThan(0);
    expect(snapshot.side).toBe("east");
    expect(snapshot.absences).toBe(0);
    expect(snapshot.isYusho).toBe(false);
    expect(snapshot.specialPrizes).toEqual({ shukunsho: true, kantosho: false, ginosho: false });
    expect(snapshot.weight).toBeGreaterThan(0);
    expect(snapshot.momentum).toBe(0);
  });

  it("engine mockRikishi completes partial economics overrides without dropping sibling defaults", () => {
    const rikishi = createRikishiFixture("r-economics", {
      economics: { cash: 123, retirementFund: 456 },
    });

    expect(rikishi.economics?.cash).toBe(123);
    expect(rikishi.economics?.retirementFund).toBe(456);
    expect(rikishi.economics?.careerKenshoWon).toBe(0);
    expect(rikishi.economics?.totalEarnings).toBe(0);
    expect(rikishi.economics?.popularity).toBeGreaterThanOrEqual(0);
  });

  it("engine mockRikishi does not carry a pre-segmentation root archetype", () => {
    const rikishi = createRikishiFixture("r1");

    expect(rikishi).not.toHaveProperty("archetype");
    expect([
      "oshi",
      "yotsu",
      "trickster",
      "speedster",
      "hybrid",
      "giant",
      "tsuppari",
      "defensive",
    ]).toContain(rikishi.combatProfile.archetype);
  });

  it("engine makeMockHeya uses a valid koenkai band and complete risk indicators", () => {
    const heya = createHeyaFixture("h1");

    expect(["none", "weak", "moderate", "strong", "powerful"]).toContain(heya.koenkaiBand);
    expect(heya.riskIndicators).toEqual(
      expect.objectContaining({ financial: false, governance: false, rivalry: false })
    );
  });

  it("engine makeMockWorld uses the segmented narrative events shape", () => {
    const world = createWorldFixture();

    expect(world).not.toHaveProperty("events");
    expect(world.narrative.events).toEqual(
      expect.objectContaining({ version: "1.0.0", log: [], dedupe: {} })
    );
  });

  it("engine mockOyakata produces the persistent Oyakata shape and deep-merges traits", () => {
    const oyakata = createOyakataFixture("oy-nested", {
      traits: { starBias: 0.8, riskTolerance: 0.5, patience: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, identityRigidity: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5, welfareSensitivity: 0.5 },
    });

    expect(oyakata.id).toBe("oy-nested");
    expect(oyakata.heyaId).toBeTruthy();
    expect(oyakata.name).toBeTruthy();
    expect(oyakata.shikona).toBeTruthy();
    expect(oyakata.traits.starBias).toBe(0.8);
    expect(oyakata.traits.patience).toBe(0.5);
    expect(oyakata.traits.welfareSensitivity).toBe(0.5);
  });

  it("mockKeshoMawashi produces required identity fields and a schema-valid creation stamp", () => {
    const mawashi = mockKeshoMawashi({ rikishiId: "r1" });

    expect(mawashi.id).toBeTruthy();
    expect(mawashi.heyaBrandId).toBeTruthy();
    expect(mawashi.createdAt).toEqual({ year: expect.any(Number), basho: expect.any(String) });
    expect(mawashi.createdAt).not.toHaveProperty("tier");
  });
});

describe("canonical factory shape-completeness and fidelity contracts (2D)", () => {
  it("makeUIRikishi carries no undefined required keys across the DTO surface", () => {
    const ui = makeUIRikishi();
    const undefinedKeys = Object.entries(ui)
      .filter(([, value]) => value === undefined)
      .map(([key]) => key);
    expect(undefinedKeys).toEqual([]);
    expect(ui.division).toBe("makuuchi");
    expect(ui.nationality).toBe("Japan");
  });

  it("makeUIRikishi honors overrides without dropping sibling DTO keys", () => {
    const ui = makeUIRikishi({ shikona: "Hakuho" });
    expect(ui.shikona).toBe("Hakuho");
    expect(ui.heyaName).toBe("TestHeya");
  });

});
