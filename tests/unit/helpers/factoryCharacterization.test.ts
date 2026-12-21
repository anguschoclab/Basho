import { describe, expect, it } from "vitest";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { mockRikishi } from "@tests/unit/engine/utils";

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
