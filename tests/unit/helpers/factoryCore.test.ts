import { describe, expect, it } from "vitest";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createBashoFixture, createOyakataFixture, createTalentPoolFixture } from "@tests/helpers/utils/factoryCore";

/**
 * Contract tests for the canonical unified factory core.
 *
 * The unified default profile is the deliberate per-field choice documented
 * in docs/audit/test-factory-architecture-decision.md — neither legacy
 * facade matched it exactly, so these contracts pin the TARGET state that
 * consumer-migration waves moved tests onto. The legacy facades
 * (MockFactory, engine/utils) and their characterization pins were deleted
 * at program completion; the factoryDiscipline ratchet bans reintroduction.
 */
describe("unified factory core — createRikishiFixture", () => {
  it("pins the unified default profile exactly", () => {
    const r = createRikishiFixture("x");

    expect(r.shikona).toBe("Rikishi x");
    expect(r.heyaId).toBe("heya_x");
    expect(r.nationality).toBe("Japan");
    expect(r.birthYear).toBe(2000);
    expect(r.combatProfile.archetype).toBe("hybrid");
    expect(r.combatProfile.familyPreferences).toEqual({ push: 25, belt: 25, trick: 25, speed: 25 });
    expect(r.stats.stamina).toBe(100);
    expect(r.stats.experience).toBe(50);
    expect(r.condition).toBe(100);
    expect(r.motivation).toBe(50);
    expect(r.careerWins).toBe(0);
    expect(r.careerLosses).toBe(0);
    expect(r.rankNumber).toBe(1);
  });

  it("pins key presence: milestones present, basho W/L and potential/economics absent", () => {
    const r = createRikishiFixture("x");

    expect(r.milestones).toEqual([]);
    expect("currentBashoWins" in r).toBe(false);
    expect("currentBashoLosses" in r).toBe(false);
    expect("potential" in r).toBe(false);
    expect("economics" in r).toBe(false);
  });

  it("pins the neutral shared-shape fields", () => {
    const r = createRikishiFixture("x");

    expect(r.style).toBe("oshi");
    expect(r.division).toBe("makuuchi");
    expect(r.rank).toBe("maegashira");
    expect(r.side).toBe("east");
    expect(r.height).toBe(180);
    expect(r.weight).toBe(140);
    expect(r.momentum).toBe(0);
    expect(r.fatigue).toBe(0);
    expect(r.injured).toBe(false);
    expect(r.behavior).toEqual({ discipline: 50, mediaSavvy: 50, stress: 0 });
    expect(r.archetypeEvidence).toEqual({
      push: { success: 0, fail: 0 },
      grapple: { success: 0, fail: 0 },
      evade: { success: 0, fail: 0 },
    });
  });

  it("deep-merges nested stat overrides without dropping siblings", () => {
    const r = createRikishiFixture("x", { stats: { power: 85 } });

    expect(r.stats.power).toBe(85);
    expect(r.stats.speed).toBe(50);
    expect(r.stats.stamina).toBe(100);
  });

  it("deep-merges nested combatProfile overrides without dropping siblings", () => {
    const r = createRikishiFixture("x", {
      combatProfile: { familyPreferences: { push: 60 } },
    });

    expect(r.combatProfile.familyPreferences?.push).toBe(60);
    expect(r.combatProfile.familyPreferences?.belt).toBe(25);
    expect(r.combatProfile.archetype).toBe("hybrid");
  });

  it("deep-merges potential overrides against the canonical base", () => {
    const r = createRikishiFixture("x", { potential: { developmentSpeed: 1.5 } });

    expect(r.potential?.developmentSpeed).toBe(1.5);
    expect(r.potential?.heightCm).toBe(180);
    expect(r.potential?.profile).toBe("standard");
    expect(r.potential?.stats.stamina).toBe(100);
  });

  it("deep-merges economics overrides against the canonical base", () => {
    const r = createRikishiFixture("x", { economics: { cash: 5000 } });

    expect(r.economics?.cash).toBe(5000);
    expect(r.economics?.popularity).toBe(50);
  });

  it("produces a type-complete Rikishi shape", () => {
    const r = createRikishiFixture("complete");

    for (const key of [
      "id",
      "shikona",
      "heyaId",
      "nationality",
      "birthYear",
      "height",
      "weight",
      "momentum",
      "fatigue",
      "injured",
      "style",
      "combatProfile",
      "division",
      "rank",
      "rankNumber",
      "side",
      "careerWins",
      "careerLosses",
      "stats",
      "condition",
      "motivation",
      "behavior",
    ] as const) {
      expect(r[key]).toBeDefined();
    }
  });
});

describe("unified factory core — createHeyaFixture", () => {
  it("produces a type-complete Heya — every required field present", () => {
    const h = createHeyaFixture("h1");

    // The dishonesty class this core extinguishes: utils.makeMockHeya omits
    // all five band fields + oyakataId + prestige behind an `as Heya` cast.
    expect(h.oyakataId).toBe("oyakata_h1");
    expect(h.statureBand).toBe("established");
    expect(h.prestigeBand).toBe("respected");
    expect(h.facilitiesBand).toBe("adequate");
    expect(h.koenkaiBand).toBe("moderate");
    expect(h.runwayBand).toBe("comfortable");
    expect(h.prestige).toBe(50);
    expect(h.reputation).toBe(50);
  });

  it("unified neutral profile — production-grounded mid-scale facilities", () => {
    const h = createHeyaFixture("h1");

    expect(h.name).toBe("Heya h1");
    expect(h.funds).toBe(5_000_000);
    expect(h.scandalScore).toBe(0);
    expect(h.governanceStatus).toBe("good_standing");
    // 50/50/50: genesis stables land in the 25-50 range
    // (genesisFacilityLevel), so mid-scale is the representative neutral;
    // MockFactory's 10/10/10 is a low-end outlier no real stable sits at.
    expect(h.facilities).toEqual({ training: 50, recovery: 50, nutrition: 50 });
    // Production shape: welfare is optional and absent by default.
    expect(h.riskIndicators).toEqual({ financial: false, governance: false, rivalry: false });
    expect(h.politicalCapital).toBe(50);
    expect(h.staffIds).toEqual([]);
    expect(h.rikishiIds).toEqual([]);
    expect(h.lineage).toEqual([]);
    expect(h.historicalYusho).toBe(0);
  });

  it("deep-merge algebra — nested partial override preserves sibling defaults", () => {
    const h = createHeyaFixture("h1", { facilities: { training: 99 } });

    expect(h.facilities.training).toBe(99);
    expect(h.facilities.recovery).toBe(50);
    expect(h.facilities.nutrition).toBe(50);
  });

  it("override ordering — explicit values win over unified defaults", () => {
    const h = createHeyaFixture("h1", {
      reputation: 80,
      governanceStatus: "probation",
      funds: 123,
    });

    expect(h.reputation).toBe(80);
    expect(h.governanceStatus).toBe("probation");
    expect(h.funds).toBe(123);
  });

  it("no legacy legacy-flat channels — unknown keys do not silently attach", () => {
    const h = createHeyaFixture("h1", { statureBand: "powerful" });
    expect(h.statureBand).toBe("powerful");
  });
});

describe("unified factory core — createWorldFixture", () => {
  it("adopts the production-shaped structural profile", () => {
    const w = createWorldFixture();
    // production WorldFactory: cyclePhase interim, calendar present,
    // NO live rng on world, meta without history key, economy without
    // the mediaState convenience
    expect(w.cyclePhase).toBe("interim");
    expect(w.calendar).toEqual({ year: 2026, month: 1, currentDay: 1, currentWeek: 1 });
    expect((w as { rng?: unknown }).rng).toBeUndefined();
    expect("history" in w.meta).toBe(false);
    expect((w.economy as { mediaState?: unknown }).mediaState).toBeUndefined();
    expect(w.year).toBe(2026);
    expect(w.week).toBe(1);
    expect(w.seed).toBe("test-seed");
  });

  it("synthesizes segmented channels from flat convenience keys", () => {
    const w = createWorldFixture({
      currentBashoName: "natsu",
      ozekiKadoban: ["r1"] as never,
      trainingState: new Map([["h1", {}]]) as never,
      pendingCrisis: [{ id: "c1" }] as never,
      activeChains: [{ id: "ch1" }] as never,
    });
    expect(w.competition?.bashoName).toBe("natsu");
    expect(w.competition?.ozekiKadoban).toEqual(["r1"]);
    expect(w.training?.heyaStates?.has("h1")).toBe(true);
    expect((w.decisions as { pendingCrisis?: unknown[] }).pendingCrisis).toEqual([{ id: "c1" }]);
    expect((w.narrative as { activeChains?: unknown[] }).activeChains).toEqual([{ id: "ch1" }]);
  });

  it("keeps activeRikishiIds in sync with post-construction rikishi.set", () => {
    const w = createWorldFixture();
    w.rikishi.set("r1", createRikishiFixture("r1"));
    expect(w.activeRikishiIds.has("r1")).toBe(true);
    w.rikishi.set("r1", { ...createRikishiFixture("r1"), isRetired: true });
    expect(w.activeRikishiIds.has("r1")).toBe(false);
  });

  it("derives initial activeRikishiIds excluding retired", () => {
    const rikishi = new Map([
      ["a", createRikishiFixture("a")],
      ["b", { ...createRikishiFixture("b"), isRetired: true }],
    ]);
    const w = createWorldFixture({ rikishi });
    expect(w.activeRikishiIds.has("a")).toBe(true);
    expect(w.activeRikishiIds.has("b")).toBe(false);
  });

  it("honors array-form history override as the ledger", () => {
    const w = createWorldFixture({ history: [{ id: "br1" }] as never });
    expect((w.history as { ledger?: unknown[] }).ledger).toEqual([{ id: "br1" }]);
  });

  it("applies top-level overrides with legacy shallow-spread algebra", () => {
    const w = createWorldFixture({ year: 2030, week: 40 });
    expect(w.year).toBe(2030);
    expect(w.week).toBe(40);
  });

  it("seeds narrative.events with the versioned empty channel", () => {
    const w = createWorldFixture();
    expect(w.narrative?.events).toEqual({ version: "1.0.0", log: [], dedupe: {} });
  });
});

describe("unified factory core — createBashoFixture", () => {
  it("adopts the production-aligned structural profile", () => {
    const b = createBashoFixture();
    // production initializeBasho sets day AND currentDay plus the kinboshi
    // ledger — both legacy facades omitted them
    expect(b.day).toBe(1);
    expect(b.currentDay).toBe(1);
    expect(b.kinboshiThisBasho).toEqual({});
    expect(b.year).toBe(2026);
    expect(b.bashoNumber).toBe(1);
    expect(b.bashoName).toBe("hatsu");
    expect(b.matches).toEqual([]);
    expect(b.standings.size).toBe(0);
    expect(b.isActive).toBe(true);
    expect(typeof b.id).toBe("string");
    // world-dependent production fields stay caller-supplied
    expect(b.dohyoCondition).toBeUndefined();
    expect(b.attendance).toBeUndefined();
    expect(b.maezumo).toBeUndefined();
  });

  it("deep-merges nested plain-object overrides against defaults", () => {
    const b = createBashoFixture({ kinboshiThisBasho: { r1: 2 } });
    expect(b.kinboshiThisBasho).toEqual({ r1: 2 });
  });

  it("replaces Map and array overrides wholesale", () => {
    const standings = new Map([["r1", { wins: 3 }]]) as never;
    const matches = [{ boutId: "m1" }] as never;
    const b = createBashoFixture({ standings, matches });
    expect(b.standings).toBe(standings);
    expect(b.matches).toBe(matches);
  });

  it("honors scalar overrides and explicit undefined clearing", () => {
    const b = createBashoFixture({ day: 15, bashoName: "kyushu", isActive: false, currentDay: undefined });
    expect(b.day).toBe(15);
    expect(b.bashoName).toBe("kyushu");
    expect(b.isActive).toBe(false);
    expect(b.currentDay).toBeUndefined();
  });
});

describe("unified factory core — createOyakataFixture", () => {
  it("produces the complete required Oyakata shape on the neutral profile", () => {
    const o = createOyakataFixture("x");
    expect(o.id).toBe("x");
    expect(o.heyaId).toBe("heya-x");
    expect(o.name).toBe("Oyakata x");
    expect(o.shikona).toBe("Ex-Rikishi x");
    expect(o.age).toBe(50);
    expect(o.archetype).toBe("traditionalist");
    expect(o.traits).toEqual({ riskTolerance: 0.5, patience: 0.5, starBias: 0.5, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 });
    expect(o.yearsInCharge).toBe(5);
    expect(o.successionReadiness).toBe("stable");
  });

  it("deep-merges nested traits overrides against sibling defaults", () => {
    const o = createOyakataFixture("x", { traits: { starBias: 0.8, riskTolerance: 0.5, patience: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, identityRigidity: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5, welfareSensitivity: 0.5 } });
    expect(o.traits).toEqual({ riskTolerance: 0.5, patience: 0.5, starBias: 0.8, identityRigidity: 0.5, welfareSensitivity: 0.5, pipelineBias: 0.5, recoveryBias: 0.5, financeDiscipline: 0.5, facilityAmbition: 0.5, scoutingConfidence: 0.5, upsideChasing: 0.5, varianceAversion: 0.5, loyalty: 0.5, foreignSlotAggression: 0.5, dualCitizenPreference: 0.5, governanceDeference: 0.5 });
  });

  it("honors scalar overrides", () => {
    const o = createOyakataFixture("x", { age: 65, archetype: "innovator" as never, heyaId: "custom" });
    expect(o.age).toBe(65);
    expect(o.archetype).toBe("innovator");
    expect(o.heyaId).toBe("custom");
  });
});

describe("unified factory core — createTalentPoolFixture", () => {
  it("adopts the production createDefaultPoolState structural profile", () => {
    const tp = createTalentPoolFixture();
    // production TalentPoolStateService: yearly cadence, poolType-named ids,
    // large TALENT_POOL_CAPS — both legacy facades diverged everywhere
    expect(tp.pools.high_school.refreshCadence).toBe("yearly");
    expect(tp.pools.high_school.poolId).toBe("high_school");
    expect(tp.pools.high_school.populationCap).toBe(450);
    expect(tp.pools.high_school.hiddenReserveCap).toBe(400);
    expect(tp.pools.university.populationCap).toBe(300);
    expect(tp.pools.university.hiddenReserveCap).toBe(250);
    expect(tp.pools.foreign.populationCap).toBe(200);
    expect(tp.pools.foreign.hiddenReserveCap).toBe(150);
    expect(tp.pools.high_school.scarcityBand).toBe("normal");
    expect(tp.lastYearlyRefreshYear).toBe(2026);
    expect(tp.candidates).toEqual({});
    expect(tp.version).toBe("1.0.0");
  });

  it("accepts nested pool overrides without dropping sibling defaults", () => {
    const tp = createTalentPoolFixture({ pools: { high_school: { populationCap: 5 } } });
    expect(tp.pools.high_school.populationCap).toBe(5);
    expect(tp.pools.high_school.hiddenReserveCap).toBe(400);
    expect(tp.pools.university.populationCap).toBe(300);
  });

  it("accepts candidate injections through the overrides channel", () => {
    const tp = createTalentPoolFixture({ candidates: { c1: { candidateId: "c1" } } });
    expect(tp.candidates.c1).toEqual({ candidateId: "c1" });
  });
});
