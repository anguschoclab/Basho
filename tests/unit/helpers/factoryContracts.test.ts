import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { makeUIRikishi } from "@tests/helpers/utils/makeUIRikishi";
import { SeededRNG } from "@/engine/core/rng";
import { assertDefined } from "@tests/helpers/assertions";
import {
  makeMockHeya,
  makeMockWorld,
  mockBashoResult,
  mockBoutResult,
  mockCareerSnapshot,
  mockEngineEvent,
  mockKeshoMawashi,
  mockOyakata,
  mockRikishi,
} from "@tests/unit/engine/utils";

describe("canonical factory type-shape contracts", () => {
  it("createRikishi accepts nested stat overrides without dropping sibling defaults", () => {
    const rikishi = MockFactory.createRikishi("r-nested", {
      stats: { power: 85 },
    });

    expect(rikishi.stats.power).toBe(85);
    expect(rikishi.stats.speed).toBe(50);
    expect(rikishi.stats.achievements?.specialPrizes).toEqual({
      shukunSho: 0,
      kantoSho: 0,
      ginoSho: 0,
    });
  });

  it("createHeya accepts nested facility overrides without dropping sibling defaults", () => {
    const heya = MockFactory.createHeya("h-nested", {
      facilities: { training: 99 },
    });

    expect(heya.facilities.training).toBe(99);
    expect(heya.facilities.recovery).toBe(10);
    expect(heya.facilities.nutrition).toBe(10);
  });

  it("createSponsor produces the complete Sponsor shape", () => {
    const sponsor = MockFactory.createSponsor("sp1");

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
    const relationship = MockFactory.createSponsorRelationship("rel-1", {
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
    const koenkai = MockFactory.createKoenkai("k-1", { heyaId: "h-1" });

    expect(koenkai.koenkaiId).toBe("k-1");
    expect(koenkai.heyaId).toBe("h-1");
    expect(koenkai.strengthBand).toBeTruthy();
    expect(koenkai.members).toEqual([]);
    expect(koenkai.createdAtTick).toBeGreaterThanOrEqual(0);
    expect(koenkai.lastChangedTick).toBeGreaterThanOrEqual(0);
  });

  it("createSponsorPool preserves sponsor and koenkai maps by identity", () => {
    const sponsor = MockFactory.createSponsor("sp-1");
    const koenkai = MockFactory.createKoenkai("k-1", { heyaId: "h-1" });
    const sponsors = new Map([[sponsor.sponsorId, sponsor]]);
    const koenkais = new Map([[koenkai.koenkaiId, koenkai]]);

    const pool = MockFactory.createSponsorPool({ sponsors, koenkais });

    expect(pool.sponsors).toBe(sponsors);
    expect(pool.koenkais).toBe(koenkais);
    expect(pool.sponsors.get("sp-1")).toBe(sponsor);
    expect(pool.koenkais.get("k-1")).toBe(koenkai);
  });

  it("createAcademyStaff produces a complete academy-staff shape", () => {
    const staff = MockFactory.createAcademyStaff("astaff-1", { role: "head_coach", quality: 50 });

    expect(staff.id).toBe("astaff-1");
    expect(staff.role).toBe("head_coach");
    expect(staff.quality).toBe(50);
    expect(staff.hiredAtYear).toBeTypeOf("number");
    expect(staff.name).toBeTruthy();
  });

  it("createMatchSchedule produces a complete scheduled bout shape", () => {
    const match = MockFactory.createMatchSchedule(5, "r-east", "r-west");

    expect(match.boutId).toBe("bout-d5-r-east-r-west");
    expect(match.day).toBe(5);
    expect(match.eastRikishiId).toBe("r-east");
    expect(match.westRikishiId).toBe("r-west");
    expect(match.result).toBeNull();
  });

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

  it("engine mockRikishi keeps flat stat overrides out of the root and deep-merges stats", () => {
    const rikishi = mockRikishi("r-deep", {
      power: 90,
      stats: {
        mental: 80,
        achievements: { kinboshiEarned: 2 },
      },
    });

    expect(rikishi.stats.power).toBe(90);
    expect(rikishi.stats.mental).toBe(80);
    expect(rikishi.stats.speed).toBe(50);
    expect(rikishi.stats.achievements?.kinboshiEarned).toBe(2);
    expect(rikishi.stats.achievements?.specialPrizes).toEqual({
      shukunSho: 0,
      kantoSho: 0,
      ginoSho: 0,
    });
    expect(rikishi).not.toHaveProperty("power");
  });

  it("MockFactory createRikishi completes partial potential overrides without dropping sibling defaults", () => {
    const rikishi = MockFactory.createRikishi("r-potential-complete", {
      potential: { stats: { power: 80 } },
    });

    expect(rikishi.potential?.stats.power).toBe(80);
    expect(rikishi.potential?.stats.speed).toBeGreaterThan(0);
    expect(rikishi.potential?.heightCm).toBeGreaterThan(0);
    expect(rikishi.potential?.weightKg).toBeGreaterThan(0);
    expect(rikishi.potential?.developmentSpeed).toBeGreaterThan(0);
    expect(rikishi.potential?.ceilingFraction).toBeGreaterThan(0);
    expect(rikishi.potential?.profile).toBeTruthy();
  });

  it("engine mockRikishi completes partial potential overrides without dropping sibling defaults", () => {
    const rikishi = mockRikishi("r-potential", {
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
    const rikishi = mockRikishi("r-economics", {
      economics: { cash: 123, retirementFund: 456 },
    });

    expect(rikishi.economics?.cash).toBe(123);
    expect(rikishi.economics?.retirementFund).toBe(456);
    expect(rikishi.economics?.careerKenshoWon).toBe(0);
    expect(rikishi.economics?.totalEarnings).toBe(0);
    expect(rikishi.economics?.popularity).toBeGreaterThanOrEqual(0);
  });

  it("engine mockRikishi does not carry a pre-segmentation root archetype", () => {
    const rikishi = mockRikishi("r1");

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
    const heya = makeMockHeya("h1");

    expect(["none", "weak", "moderate", "strong", "powerful"]).toContain(heya.koenkaiBand);
    expect(heya.riskIndicators).toEqual(
      expect.objectContaining({ financial: false, governance: false, rivalry: false })
    );
  });

  it("engine makeMockWorld uses the segmented narrative events shape", () => {
    const world = makeMockWorld();

    expect(world).not.toHaveProperty("events");
    expect(world.narrative.events).toEqual(
      expect.objectContaining({ version: "1.0.0", log: [], dedupe: {} })
    );
  });

  it("engine mockOyakata produces the persistent Oyakata shape and deep-merges traits", () => {
    const oyakata = mockOyakata("oy-nested", {
      traits: { ambition: 80 },
    });

    expect(oyakata.id).toBe("oy-nested");
    expect(oyakata.heyaId).toBeTruthy();
    expect(oyakata.name).toBeTruthy();
    expect(oyakata.shikona).toBeTruthy();
    expect(oyakata.traits.ambition).toBe(80);
    expect(oyakata.traits.patience).toBe(50);
    expect(oyakata.traits.compassion).toBe(50);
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
  it("createWorld produces the complete core WorldState surface", () => {
    const world = MockFactory.createWorld({});

    expect(typeof world.id).toBe("string");
    expect(typeof world.seed).toBe("string");
    expect(typeof world.year).toBe("number");
    expect(typeof world.dayIndexGlobal).toBe("number");
    expect(typeof world.cyclePhase).toBe("string");
    expect(world.rikishi).toBeInstanceOf(Map);
    expect(world.heyas).toBeInstanceOf(Map);
    // Segmented world shape: training/competition/narrative segments carry
    // what flat fixture assumptions would misplace at the root.
    expect(world.training).toBeDefined();
    expect(world.training.heyaStates).toBeInstanceOf(Map);
    expect(world.competition).toBeDefined();
    expect(world.narrative).toBeDefined();
    expect(world.narrative.events).toMatchObject({ version: "1.0.0" });
    expect(Array.isArray(world.narrative.events.log)).toBe(true);
    expect(world.calendar).toMatchObject({ month: 1, currentWeek: 1, currentDay: 1 });
  });

  it("createBasho produces a complete BashoState with production-legal bashoName", () => {
    const basho = MockFactory.createBasho();
    const legalNames = ["hatsu", "haru", "natsu", "nagoya", "aki", "kyushu"];

    expect(legalNames).toContain(basho.bashoName);
    expect(basho.day).toBeGreaterThanOrEqual(1);
    expect(basho.day).toBeLessThanOrEqual(15);
    expect(Array.isArray(basho.matches)).toBe(true);
    expect(basho.standings).toBeInstanceOf(Map);
  });

  it("makeMockBasho matches the createBasho completeness contract", () => {
    const basho = MockFactory.createBasho();
    for (const key of ["id", "bashoName", "day", "matches", "standings"] as const) {
      expect(basho[key], `createBasho must carry ${key}`).not.toBeUndefined();
    }
  });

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

  it("makeMockWorld rng surface is a real SeededRNG with deterministic replay", () => {
    const first = makeMockWorld({ seed: "contract-seed" });
    const second = makeMockWorld({ seed: "contract-seed" });

    const rng1 = assertDefined(first.rng, "makeMockWorld rng");
    expect(rng1).toBeInstanceOf(SeededRNG);
    // Same seed — identical first draws; different seed must diverge.
    const a = new SeededRNG("contract-seed").next();
    expect(rng1.next()).toBe(a);
    expect(assertDefined(second.rng, "second world rng").next()).toBe(a);
    const other = makeMockWorld({ seed: "different-seed" });
    expect(assertDefined(other.rng, "other world rng").next()).not.toBe(a);
  });

  it("canonical rikishi factories only emit production-legal enum values", () => {
    const legalDivisions = ["makuuchi", "juryo", "makushita", "sandanme", "jonidan", "jonokuchi"];
    const legalSides = ["east", "west"];

    for (const r of [MockFactory.createRikishi({}), mockRikishi("enum-probe")]) {
      expect(legalDivisions).toContain(r.division);
      expect(legalSides).toContain(r.side);
      expect(typeof r.rank).toBe("string");
      expect(r.rank.length).toBeGreaterThan(0);
    }
  });

  it("canonical rikishi factories emit the stored nationality form", () => {
    // "JP" is not the production-stored form — factories must not invent it.
    expect(MockFactory.createRikishi({}).nationality).toBe("Japan");
  });
});
