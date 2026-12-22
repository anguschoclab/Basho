import { describe, it, expect, vi, afterEach } from "vitest";
import * as rngModule from "@/engine/core/rng";
import {
  isExhibitionBasho,
  isHonbasho,
  getExhibitionBashoSchedule,
  simulateExhibitionBasho,
  EXHIBITION_INJURY_RISK_MULTIPLIER,
  EXHIBITION_STIPEND_MULTIPLIER,
  EXHIBITION_RIVALRY_SEED_CHANCE,
} from "@/engine/basho/ExhibitionBashoService";
import { EXHIBITION_INJURY_FATIGUE_PENALTY } from "@/constants/engine/exhibitionBasho";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { createRikishiFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";

describe("isExhibitionBasho", () => {
  it("returns true for names ending in -jungyo", () => {
    expect(isExhibitionBasho("february-jungyo")).toBe(true);
    expect(isExhibitionBasho("april-jungyo")).toBe(true);
  });

  it("returns false for honbasho names", () => {
    expect(isExhibitionBasho("hatsu")).toBe(false);
    expect(isExhibitionBasho("haru")).toBe(false);
  });
});

describe("isHonbasho", () => {
  it("returns true for the 6 official basho", () => {
    expect(isHonbasho("hatsu")).toBe(true);
    expect(isHonbasho("haru")).toBe(true);
    expect(isHonbasho("natsu")).toBe(true);
    expect(isHonbasho("nagoya")).toBe(true);
    expect(isHonbasho("aki")).toBe(true);
    expect(isHonbasho("kyushu")).toBe(true);
  });

  it("returns false for exhibition names", () => {
    expect(isHonbasho("february-jungyo")).toBe(false);
  });
});

describe("getExhibitionBashoSchedule", () => {
  it("returns 6 exhibition events between honbasho months", () => {
    const events = getExhibitionBashoSchedule(2025);
    expect(events.length).toBe(6);
  });

  it("events are in months 2, 4, 6, 8, 10, 12 (between honbasho)", () => {
    const events = getExhibitionBashoSchedule(2025);
    const months = events.map((e) => e.month);
    expect(months).toEqual([2, 4, 6, 8, 10, 12]);
  });

  it("all events have isHonbasho = false", () => {
    const events = getExhibitionBashoSchedule(2025);
    for (const e of events) {
      expect(e.isHonbasho).toBe(false);
    }
  });
});

describe("simulateExhibitionBasho", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not update banzuke standings (no banzuke fields in impact)", () => {
    const r1 = createRikishiFixture("r-1", { shikona: "Rikishi 1" });
    const world = createWorldFixture({
      rikishi: new Map([[r1.id, r1]]),
    });

    const impact = simulateExhibitionBasho(world, "february-jungyo", [r1]);
    // No banzuke-related updates should be in the impact
    expect(impact.entities?.heyaUpdates).toBeUndefined();
    expect(impact.collections?.rikishiToAdd).toBeUndefined();
  });

  it("awards partial stipend to participants", () => {
    const r1 = createRikishiFixture("r-1", {
      shikona: "Rikishi 1",
      economics: {
        cash: 1000,
        popularity: 50,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 0,
        currentBashoEarnings: 0,
      },
    });
    const world = createWorldFixture({
      rikishi: new Map([[r1.id, r1]]),
    });

    const impact = simulateExhibitionBasho(world, "february-jungyo", [r1]);
    const updated = resolveImpacts(world, [impact]);
    const updatedR1 = updated.rikishi.get("r-1");
    const expectedStipend = Math.round(50000 * EXHIBITION_STIPEND_MULTIPLIER);
    expect(updatedR1?.economics?.cash).toBe(1000 + expectedStipend);
  });

  it("skips retired rikishi", () => {
    const r1 = createRikishiFixture("r-1", {
      shikona: "Rikishi 1",
      isRetired: true,
      economics: {
        cash: 1000,
        popularity: 50,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 0,
        currentBashoEarnings: 0,
      },
    });
    const world = createWorldFixture({
      rikishi: new Map([[r1.id, r1]]),
    });

    const impact = simulateExhibitionBasho(world, "february-jungyo", [r1]);
    const updated = resolveImpacts(world, [impact]);
    const updatedR1 = updated.rikishi.get("r-1");
    expect(updatedR1?.economics?.cash).toBe(1000); // unchanged
  });

  it("has reduced injury risk (multiplier < 1.0)", () => {
    expect(EXHIBITION_INJURY_RISK_MULTIPLIER).toBeLessThan(1.0);
  });

  it("stipend multiplier is partial (< 1.0)", () => {
    expect(EXHIBITION_STIPEND_MULTIPLIER).toBeLessThan(1.0);
  });

  it("rivalry seed chance is configured", () => {
    expect(EXHIBITION_RIVALRY_SEED_CHANCE).toBeGreaterThan(0);
    expect(EXHIBITION_RIVALRY_SEED_CHANCE).toBeLessThan(1.0);
  });

  it("applies fatigue penalty on injury when RNG is under threshold", () => {
    const r1 = createRikishiFixture("r-1", {
      shikona: "Rikishi 1",
      fatigue: 0,
      economics: {
        cash: 1000,
        popularity: 50,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 0,
        currentBashoEarnings: 0,
      },
    });
    const world = createWorldFixture({
      rikishi: new Map([[r1.id, r1]]),
    });
    // Force RNG to always return 0 to trigger injury branch
    vi.spyOn(rngModule.SeededRNG.prototype, "next").mockReturnValue(0);

    const impact = simulateExhibitionBasho(world, "february-jungyo", [r1]);
    const updated = resolveImpacts(world, [impact]);
    const updatedR1 = updated.rikishi.get("r-1");
    expect(updatedR1?.fatigue).toBe(EXHIBITION_INJURY_FATIGUE_PENALTY);
  });

  it("seeds rivalry when RNG is under threshold and there are valid rivals", () => {
    const r1 = createRikishiFixture("r-1", {
      shikona: "Rikishi 1",
      heyaId: "heya-1",
      economics: {
        cash: 1000,
        popularity: 50,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 0,
        currentBashoEarnings: 0,
      },
    });
    const r2 = createRikishiFixture("r-2", {
      shikona: "Rikishi 2",
      heyaId: "heya-2",
      economics: {
        cash: 1000,
        popularity: 50,
        retirementFund: 0,
        careerKenshoWon: 0,
        kinboshiCount: 0,
        totalEarnings: 0,
        currentBashoEarnings: 0,
      },
    });
    const world = createWorldFixture({
      rikishi: new Map([
        [r1.id, r1],
        [r2.id, r2],
      ]),
    });
    // Force RNG to always return 0 to trigger rivalry branch
    // r1 evaluates first: injuryRoll = 0, rivalryRoll = 0, rival pick = 0 (picks r2)
    // Note: Since RNG always returns 0, both rikishi will receive fatigue penalties.
    // We strictly assert the rivalry event log structure.
    vi.spyOn(rngModule.SeededRNG.prototype, "next").mockReturnValue(0);

    const impact = simulateExhibitionBasho(world, "february-jungyo", [r1, r2]);
    // The rivalry event should be logged for r1 targeting r2
    const events = impact.events || [];
    const rivalryEvent = events.find(
      (e) => e.type === "LIFECYCLE_EVENT" && e.category === "rivalry"
    );
    expect(rivalryEvent?.data.rikishiId).toBe("r-1");
    expect(rivalryEvent?.data.rivalId).toBe("r-2");
    expect(rivalryEvent?.data.status).toBe("exhibition_rivalry_seeded");
  });

  it("rivalry seeding writes a real pair into rivalriesState (not just an event)", () => {
    const r1 = createRikishiFixture("r-1", { shikona: "Rikishi 1", heyaId: "heya-1" });
    const r2 = createRikishiFixture("r-2", { shikona: "Rikishi 2", heyaId: "heya-2" });
    const world = createWorldFixture({
      rikishi: new Map([
        [r1.id, r1],
        [r2.id, r2],
      ]),
    });
    vi.spyOn(rngModule.SeededRNG.prototype, "next").mockReturnValue(0);

    const impact = simulateExhibitionBasho(world, "february-jungyo", [r1, r2]);
    const updated = resolveImpacts(world, [impact]);
    const pairs = updated.narrative.rivalriesState?.pairs ?? {};
    expect(Object.keys(pairs).length).toBeGreaterThan(0);
    const pair = Object.values(pairs)[0];
    expect(new Set([pair.aId, pair.bId])).toEqual(new Set(["r-1", "r-2"]));
    expect(pair.heat).toBeGreaterThan(0);
  });

  // WS-14 — tour-length fatigue coupling: every participant carries a real
  // travel load proportional to tourDays × season. The August summer
  // gauntlet is the dangerous one; a short winter hop is light.
  it("accrues tour fatigue scaled by tourDays and season (August >> February)", () => {
    const mkWorld = (id: string) => {
      const r = createRikishiFixture(id, { shikona: id, fatigue: 0 });
      return { r, world: createWorldFixture({ rikishi: new Map([[r.id, r]]) }) };
    };
    const august = mkWorld("r-aug");
    const february = mkWorld("r-feb");

    const augImpact = simulateExhibitionBasho(
      august.world,
      { name: "august-jungyo", tourDays: 28, season: "summer" },
      [august.r]
    );
    const febImpact = simulateExhibitionBasho(
      february.world,
      { name: "february-jungyo", tourDays: 8, season: "winter" },
      [february.r]
    );

    const augFatigue = resolveImpacts(august.world, [augImpact]).rikishi.get("r-aug")?.fatigue ?? 0;
    const febFatigue =
      resolveImpacts(february.world, [febImpact]).rikishi.get("r-feb")?.fatigue ?? 0;

    expect(augFatigue).toBeGreaterThan(0);
    expect(febFatigue).toBeGreaterThan(0);
    // 28 summer days should land several times the 8 winter days' load.
    expect(augFatigue).toBeGreaterThanOrEqual(febFatigue * 4);
  });

  it("legacy name-only callers accrue no tour fatigue", () => {
    const r1 = createRikishiFixture("r-1", { shikona: "Rikishi 1", fatigue: 0 });
    const world = createWorldFixture({ rikishi: new Map([[r1.id, r1]]) });
    // No injury roll mocking — a name-only call carries no tour metadata.
    const impact = simulateExhibitionBasho(world, "february-jungyo", [r1]);
    const updated = resolveImpacts(world, [impact]);
    expect(updated.rikishi.get("r-1")?.fatigue ?? 0).toBe(0);
  });
});
