import { describe, expect, it } from "vitest";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";

/**
 * Contract tests for the canonical unified factory core.
 *
 * The unified default profile is the deliberate per-field choice documented
 * in docs/audit/test-factory-architecture-decision.md — neither legacy
 * facade matched it exactly, so these contracts pin the TARGET state that
 * consumer-migration waves move tests onto. The legacy facades
 * (MockFactory.createRikishi, utils.mockRikishi) remain behavior-preserved
 * adapters with their own characterization pins in
 * factoryCharacterization.test.ts until the program completes.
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
