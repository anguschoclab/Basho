import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { mockRikishi, makeMockHeya, makeMockWorld, makeMockBasho, mockOyakata, mockTalentPoolState } from "@tests/unit/engine/utils";

/**
 * Characterization pins for the two legacy rikishi facades.
 *
 * These capture EXACT current behavior — including the divergent legacy
 * defaults measured in docs/audit/test-factory-architecture-decision.md —
 * so the central-infrastructure convergence wave can refactor both facades
 * into delegating adapters over the unified core without any behavioral
 * drift. When the legacy facades are eventually deleted at the end of the
 * consumer-migration program, this file is deleted with them.
 */
describe("legacy facade characterization — MockFactory.createRikishi", () => {
  it("pins the exact divergent default profile", () => {
    const r = MockFactory.createRikishi("x");

    // Fields where MockFactory is the unified-profile source.
    expect(r.shikona).toBe("Rikishi x");
    expect(r.heyaId).toBe("heya_x");
    expect(r.nationality).toBe("Japan");
    expect(r.birthYear).toBe(2000);
    expect(r.rankNumber).toBe(1);
    expect(r.careerWins).toBe(0);
    expect(r.careerLosses).toBe(0);
    expect(r.condition).toBe(100);

    // Fields where MockFactory diverges FROM the unified profile (legacy).
    expect(r.combatProfile.archetype).toBe("oshi");
    expect(r.combatProfile.familyPreferences).toEqual({ push: 10, belt: 0, trick: 0, speed: 0 });
    expect(r.stats.stamina).toBe(50);
    expect(r.stats.experience).toBe(10);
    expect(r.motivation).toBe(70);
  });

  it("pins key presence: milestones present, basho W/L absent", () => {
    const r = MockFactory.createRikishi("x");

    expect(r.milestones).toEqual([]);
    expect("currentBashoWins" in r).toBe(false);
    expect("currentBashoLosses" in r).toBe(false);
  });

  it("pins stable shape fields both facades share", () => {
    const r = MockFactory.createRikishi("x");

    expect(r.style).toBe("oshi");
    expect(r.division).toBe("makuuchi");
    expect(r.rank).toBe("maegashira");
    expect(r.side).toBe("east");
    expect(r.height).toBe(180);
    expect(r.weight).toBe(140);
    expect(r.behavior).toEqual({ discipline: 50, mediaSavvy: 50, stress: 0 });
  });

  it("pins nested stat override deep-merge algebra", () => {
    const r = MockFactory.createRikishi("x", { stats: { power: 85 } });

    expect(r.stats.power).toBe(85);
    expect(r.stats.speed).toBe(50);
    expect(r.stats.stamina).toBe(50);
  });

  it("pins potential deep-merge-on-override machinery", () => {
    const r = MockFactory.createRikishi("x", { potential: { developmentSpeed: 1.5 } });

    expect(r.potential?.developmentSpeed).toBe(1.5);
    expect(r.potential?.heightCm).toBe(180);
    expect(r.potential?.profile).toBe("standard");
    expect(r.potential?.stats.stamina).toBe(50);
  });

  it("pins potential absence by default", () => {
    expect("potential" in MockFactory.createRikishi("x")).toBe(false);
  });
});

describe("legacy facade characterization — utils.mockRikishi", () => {
  it("pins the exact divergent default profile", () => {
    const r = mockRikishi("x");

    // Fields where utils is the unified-profile source.
    expect(r.combatProfile.archetype).toBe("hybrid");
    expect(r.combatProfile.familyPreferences).toEqual({ push: 25, belt: 25, trick: 25, speed: 25 });
    expect(r.stats.stamina).toBe(100);
    expect(r.stats.experience).toBe(50);
    expect(r.motivation).toBe(50);

    // Fields where utils diverges FROM the unified profile (legacy).
    expect(r.shikona).toBe("Wrestler-x");
    expect(r.heyaId).toBe("heya-x");
    expect(r.nationality).toBe("JP");
    expect(r.birthYear).toBe(1995);
    expect(r.rankNumber).toBe(5);
    expect(r.careerWins).toBe(20);
    expect(r.careerLosses).toBe(10);
    expect(r.condition).toBe(90);
  });

  it("pins key presence: basho W/L present, milestones absent", () => {
    const r = mockRikishi("x");

    expect(r.currentBashoWins).toBe(3);
    expect(r.currentBashoLosses).toBe(1);
    expect("milestones" in r).toBe(false);
  });

  it("pins the flat stat convenience override channel", () => {
    const r = mockRikishi("x", { power: 85, stamina: 70 });

    expect(r.stats.power).toBe(85);
    expect(r.stats.stamina).toBe(70);
    expect(r.stats.speed).toBe(50);
  });

  it("pins potential.stats isolation from user stat overrides", () => {
    // The potential ceiling embeds the PRE-OVERRIDE base stats in both
    // facades — user stat overrides never reach it. This is current
    // behavior whether or not it is intentional; the central refactor
    // must preserve it exactly.
    const r = mockRikishi("x", { stamina: 70, potential: { developmentSpeed: 1.2 } });

    expect(r.stats.stamina).toBe(70);
    expect(r.potential?.stats.stamina).toBe(100);
    expect(r.potential?.developmentSpeed).toBe(1.2);
  });

  it("pins economics deep-merge-on-override machinery", () => {
    const r = mockRikishi("x", { economics: { cash: 5000 } });

    expect(r.economics?.cash).toBe(5000);
    expect(r.economics?.popularity).toBe(50);
    expect(r.economics?.retirementFund).toBe(0);
  });

  it("pins economics absence by default", () => {
    expect("economics" in mockRikishi("x")).toBe(false);
  });

  it("pins nested stats override merging over the flat channel", () => {
    const r = mockRikishi("x", { stats: { power: 91 }, power: 85 });

    // Flat convenience keys are applied on top of the nested stats object —
    // last-write ordering is part of current behavior.
    expect(r.stats.power).toBe(85);
  });
});

describe("legacy facade characterization — MockFactory.createHeya", () => {
  it("pins exact default field surface", () => {
    const h = MockFactory.createHeya("h1");

    expect(h.name).toBe("Heya h1");
    expect(h.oyakataId).toBe("oyakata_h1");
    expect(h.statureBand).toBe("established");
    expect(h.prestigeBand).toBe("respected");
    expect(h.facilitiesBand).toBe("adequate");
    expect(h.koenkaiBand).toBe("moderate");
    expect(h.runwayBand).toBe("comfortable");
    expect(h.reputation).toBe(50);
    expect(h.prestige).toBe(50);
    expect(h.funds).toBe(5_000_000);
    expect(h.facilities).toEqual({ training: 10, recovery: 10, nutrition: 10 });
    expect(h.riskIndicators).toEqual({ financial: false, governance: false, rivalry: false });
    expect(h.lineage).toEqual([]);
    expect(h.historicalYusho).toBe(0);
    expect("politicalCapital" in h).toBe(false);
    expect("staffIds" in h).toBe(false);
  });

  it("pins deep-merge algebra on nested overrides", () => {
    const h = MockFactory.createHeya("h1", { facilities: { training: 99 } });

    // mergeFixture deep-merges: sibling defaults survive a partial nested override.
    expect(h.facilities.training).toBe(99);
    expect(h.facilities.recovery).toBe(10);
    expect(h.facilities.nutrition).toBe(10);
  });
});

describe("legacy facade characterization — utils.makeMockHeya", () => {
  it("pins exact default field surface including type-incomplete gaps", () => {
    const h = makeMockHeya("h1");

    expect(h.name).toBe("Heya-h1");
    expect(h.funds).toBe(5_000_000);
    expect(h.reputation).toBe(50);
    expect(h.scandalScore).toBe(0);
    expect(h.governanceStatus).toBe("good_standing");
    expect(h.politicalCapital).toBe(50);
    expect(h.koenkaiBand).toBe("moderate");
    expect(h.staffIds).toEqual([]);
    expect(h.facilities).toEqual({ training: 50, recovery: 50, nutrition: 50 });
    expect(h.riskIndicators).toEqual({ financial: false, welfare: false, governance: false, rivalry: false });

    // The type-incomplete dishonesty surface, pinned exactly: five required
    // Heya fields are ABSENT (the `as Heya` cast hides them). Tests reading
    // these through a utils heya see undefined where production never
    // produces it.
    expect(h.oyakataId).toBeUndefined();
    expect(h.statureBand).toBeUndefined();
    expect(h.prestigeBand).toBeUndefined();
    expect(h.facilitiesBand).toBeUndefined();
    expect(h.runwayBand).toBeUndefined();
    expect(h.prestige).toBeUndefined();
  });

  it("pins shallow-spread algebra — nested partial override DESTROYS siblings", () => {
    const h = makeMockHeya("h1", { facilities: { training: 99 } as never });

    // `...overrides` shallow spread replaces the whole nested object —
    // recovery/nutrition become undefined. This is the sharpest behavioral
    // difference between the two facades and must be preserved exactly
    // until convergence.
    expect(h.facilities.training).toBe(99);
    expect(h.facilities.recovery).toBeUndefined();
    expect(h.facilities.nutrition).toBeUndefined();
  });
});

// ── World builders ─────────────────────────────────────────────────────────

describe("legacy facade characterization — utils.makeMockWorld", () => {
  it("pins the exact structural divergences vs MockFactory.createWorld", () => {
    const w = makeMockWorld();
    // utils carries a live mutable rng stream; MF does not
    expect(w.rng).toBeDefined();
    // utils omits calendar entirely
    expect(w.calendar).toBeUndefined();
    // utils id / cyclePhase
    expect(w.id).toBe("world-test");
    expect(w.cyclePhase).toBe("interim");
    // utils economy is an empty object — no mediaState convenience
    expect(w.economy).toEqual({});
    // utils meta carries no history key
    expect(w.meta).toEqual({ tone: "classic", drift: {} });
    expect((w.meta as Record<string, unknown>).history).toBeUndefined();
  });

  it("pins the segmented channel synthesis — flat keys route into nested segments", () => {
    const w = makeMockWorld({ currentBashoName: "haru", trainingState: new Map([["h1", {}]]) as never });
    expect(w.competition?.bashoName).toBe("haru");
    expect(w.training?.heyaStates?.has("h1")).toBe(true);
    // narrative gets a versioned events channel even with no overrides
    expect(w.narrative?.events).toEqual({ version: "1.0.0", log: [], dedupe: {} });
  });

  it("pins the activeRikishiIds sync patching of the rikishi map", () => {
    const w = makeMockWorld();
    expect(w.activeRikishiIds.size).toBe(0);
    w.rikishi.set("r1", mockRikishi("r1"));
    expect(w.activeRikishiIds.has("r1")).toBe(true);
    w.rikishi.set("r1", { ...mockRikishi("r1"), isRetired: true });
    expect(w.activeRikishiIds.has("r1")).toBe(false);
  });
});

describe("legacy facade characterization — MockFactory.createWorld", () => {
  it("pins the exact structural divergences vs utils.makeMockWorld", () => {
    const w = MockFactory.createWorld();
    // MF carries NO rng
    expect((w as { rng?: unknown }).rng).toBeUndefined();
    // MF carries a calendar
    expect(w.calendar).toEqual({ year: 2026, month: 1, currentDay: 1, currentWeek: 1 });
    // MF id / cyclePhase
    expect(w.id).toBe("world_default");
    expect(w.cyclePhase).toBe("pre_basho");
    // MF economy carries the full mediaState convenience shape
    const eco = w.economy as { mediaState?: { version?: string; headlines?: unknown[] } };
    expect(eco.mediaState?.version).toBe("1.0.0");
    expect(eco.mediaState?.headlines).toEqual([]);
    // MF meta carries an empty history array
    expect((w.meta as unknown as Record<string, unknown>).history).toEqual([]);
  });

  it("pins shared channel synthesis — same flat-key routing as utils", () => {
    const w = MockFactory.createWorld({ currentBashoName: "aki" });
    expect(w.competition?.bashoName).toBe("aki");
  });
});

describe("legacy facade characterization — utils.makeMockBasho", () => {
  it("pins the exact default shape and the absent production fields", () => {
    const b = makeMockBasho();
    expect(b.id).toBe("test-basho");
    expect(b.year).toBe(2026);
    expect(b.bashoNumber).toBe(1);
    expect(b.bashoName).toBe("hatsu");
    expect(b.day).toBe(1);
    expect(b.matches).toEqual([]);
    expect(b.standings.size).toBe(0);
    expect(b.isActive).toBe(true);
    // Production sets these at initializeBasho — both legacies omit them.
    expect(b.currentDay).toBeUndefined();
    expect(b.kinboshiThisBasho).toBeUndefined();
    expect(b.dohyoCondition).toBeUndefined();
    expect(b.attendance).toBeUndefined();
    expect(b.maezumo).toBeUndefined();
  });

  it("pins wholesale replacement of overrides (shallow spread)", () => {
    const standings = new Map([["r1", { wins: 1 }]]) as never;
    const b = makeMockBasho({ day: 7, standings, bashoName: "aki" });
    expect(b.day).toBe(7);
    expect(b.standings).toBe(standings);
    expect(b.bashoName).toBe("aki");
  });
});

describe("legacy facade characterization — MockFactory.createBasho", () => {
  it("pins the exact default shape — identical to utils except the id default", () => {
    const b = MockFactory.createBasho();
    expect(b.id).toBe("basho_default");
    expect(b.year).toBe(2026);
    expect(b.bashoNumber).toBe(1);
    expect(b.bashoName).toBe("hatsu");
    expect(b.day).toBe(1);
    expect(b.matches).toEqual([]);
    expect(b.standings.size).toBe(0);
    expect(b.isActive).toBe(true);
    expect(b.currentDay).toBeUndefined();
    expect(b.kinboshiThisBasho).toBeUndefined();
    expect(b.dohyoCondition).toBeUndefined();
    expect(b.attendance).toBeUndefined();
    expect(b.maezumo).toBeUndefined();
  });
});

describe("legacy facade characterization — utils.mockOyakata", () => {
  it("pins the exact default shape including the hyphenated heyaId derivation", () => {
    const o = mockOyakata("x");
    expect(o.id).toBe("x");
    expect(o.heyaId).toBe("heya-x");
    expect(o.name).toBe("Oyakata x");
    expect(o.shikona).toBe("Ex-Rikishi x");
    expect(o.age).toBe(50);
    expect(o.archetype).toBe("traditionalist");
    expect(o.traits).toEqual({ ambition: 50, patience: 50, risk: 50, tradition: 50, compassion: 50 });
    expect(o.yearsInCharge).toBe(5);
    expect(o.successionReadiness).toBe("stable");
  });

  it("pins mergeFixture deep-merge algebra on nested traits", () => {
    const o = mockOyakata("x", { traits: { ambition: 80 } });
    // deep-merge: sibling trait defaults survive a partial override
    expect(o.traits).toEqual({ ambition: 80, patience: 50, risk: 50, tradition: 50, compassion: 50 });
  });
});

describe("legacy facade characterization — MockFactory.createOyakata", () => {
  it("pins the exact default shape including the underscored heyaId derivation", () => {
    const o = MockFactory.createOyakata("x");
    expect(o.id).toBe("x");
    expect(o.heyaId).toBe("heya_x");
    expect(o.name).toBe("Oyakata x");
    expect(o.shikona).toBe("Ex-Rikishi x");
    expect(o.age).toBe(50);
    expect(o.archetype).toBe("traditionalist");
    expect(o.traits).toEqual({ ambition: 50, patience: 50, risk: 50, tradition: 50, compassion: 50 });
    expect(o.yearsInCharge).toBe(5);
    expect(o.successionReadiness).toBe("stable");
  });

  it("pins shallow-spread algebra — partial traits override DESTROYS siblings", () => {
    const o = MockFactory.createOyakata("x", { traits: { ambition: 80 } as never });
    // shallow spread: the traits object is replaced wholesale
    expect(o.traits).toEqual({ ambition: 80 });
  });
});

describe("legacy facade characterization — talent pool pair", () => {
  it("pins MockFactory.createTalentPool exact divergent defaults", () => {
    const tp = MockFactory.createTalentPool();
    expect(tp.pools.high_school.refreshCadence).toBe("basho");
    expect(tp.pools.high_school.poolId).toBe("pool-hs");
    expect(tp.pools.high_school.populationCap).toBe(20);
    expect(tp.pools.high_school.hiddenReserveCap).toBe(50);
    expect(tp.pools.university.populationCap).toBe(10);
    expect(tp.pools.foreign.populationCap).toBe(5);
    expect(tp.pools.high_school.lastRefreshWeek).toBe(0);
    expect(tp.lastYearlyRefreshYear).toBe(2026);
  });

  it("pins utils.mockTalentPoolState exact divergent defaults and positional channel", () => {
    const tp = mockTalentPoolState();
    expect(tp.pools.high_school.refreshCadence).toBe("monthly");
    expect(tp.pools.high_school.poolId).toBe("hs");
    expect(tp.pools.high_school.populationCap).toBe(20);
    expect(tp.pools.university.populationCap).toBe(20);
    expect(tp.pools.high_school.lastRefreshWeek).toBe(1);
    expect(tp.lastYearlyRefreshYear).toBe(2025);
  });
});
