/**
 * minorIllness.test.ts — W AB7 seasonal minor illness.
 *
 * The fever-misses-training texture: a bounded seasonal illness that
 * suspends stat growth without ever forcing kyujo or touching bouts.
 * Incidence is exercised statistically across a wide rikishi×week grid
 * (the per-roll rate is small by design); everything else deterministic.
 */
import { describe, it, expect } from "vitest";
import {
  tickMinorIllness,
  minorIllnessWeeklyChance,
} from "@/engine/health/MinorIllnessService";
import {
  MINOR_ILLNESS_WEEKLY_CHANCE,
  MINOR_ILLNESS_WINTER_MULT,
} from "@/constants/engine/health";
import { applyWeeklyTraining } from "@/engine/training/TrainingService";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import {
  createRikishiFixture,
  createWorldFixture,
  createHeyaFixture,
} from "@tests/helpers/utils/factoryCore";

const illFixture = (id: string, overrides: Record<string, unknown> = {}) =>
  createRikishiFixture(id, {
    division: "makuuchi",
    rank: "maegashira",
    minorIllness: {
      type: "fever",
      weeksRemaining: 2,
      onsetYear: 2032,
      onsetMonth: 1,
    },
    ...overrides,
  });

describe("W AB7 — minorIllnessWeeklyChance contract", () => {
  it("winter basho months apply the seasonal multiplier", () => {
    for (const month of [11, 12, 1, 2]) {
      expect(minorIllnessWeeklyChance(month)).toBeCloseTo(
        MINOR_ILLNESS_WEEKLY_CHANCE * MINOR_ILLNESS_WINTER_MULT,
        10
      );
    }
  });

  it("non-winter months use the base rate", () => {
    for (const month of [3, 4, 5, 6, 7, 8, 9, 10]) {
      expect(minorIllnessWeeklyChance(month)).toBe(MINOR_ILLNESS_WEEKLY_CHANCE);
    }
  });
});

describe("W AB7 — weekly tick mechanics", () => {
  it("decrements weeksRemaining each week without a new onset — no stacking", () => {
    const r = illFixture("r1");
    const world = createWorldFixture({ rikishi: new Map([["r1", r]]), week: 10 });
    const builder = createImpactBuilder("test");
    const changed = tickMinorIllness(world, r, builder);
    expect(changed).toBe(true);
    expect(r.minorIllness?.weeksRemaining).toBe(1);
    // Identity of the ORIGINAL illness is preserved — no re-onset overwrote it.
    expect(r.minorIllness?.type).toBe("fever");
    expect(r.minorIllness?.onsetYear).toBe(2032);
  });

  it("expiry clears the field entirely at zero", () => {
    const r = illFixture("r2", {
      minorIllness: { type: "cold", weeksRemaining: 1, onsetYear: 2032, onsetMonth: 1 },
    });
    const world = createWorldFixture({ rikishi: new Map([["r2", r]]), week: 10 });
    const builder = createImpactBuilder("test");
    tickMinorIllness(world, r, builder);
    expect(r.minorIllness).toBeUndefined();
  });

  it("injured rikishi never contract — no stacking onto injury absence", () => {
    const r = createRikishiFixture("r3", { injured: true });
    const world = createWorldFixture({ rikishi: new Map([["r3", r]]), week: 10 });
    const builder = createImpactBuilder("test");
    // Iterate a statistically wide grid — an onset must NEVER land.
    for (let w = 1; w <= 200; w++) {
      world.week = w;
      tickMinorIllness(world, r, builder);
    }
    expect(r.minorIllness).toBeUndefined();
  });

  it("seriously-ill rikishi never contract minor illness", () => {
    const r = createRikishiFixture("r4", {
      seriousIllness: { type: "cancer", onsetYear: 2031, onsetMonth: 5, weeksSinceOnset: 3 },
    });
    const world = createWorldFixture({ rikishi: new Map([["r4", r]]), week: 10 });
    const builder = createImpactBuilder("test");
    for (let w = 1; w <= 200; w++) {
      world.week = w;
      tickMinorIllness(world, r, builder);
    }
    expect(r.minorIllness).toBeUndefined();
  });

  it("healthy rikishi DO contract across a wide statistical grid", () => {
    // 40 rikishi × 60 winter weeks at ~0.008/wk — expectation ≈ 19 onsets;
    // zero would be a broken implementation, not bad luck (and the grid is
    // seed-deterministic anyway).
    const rikishiMap = new Map();
    for (let i = 0; i < 40; i++) {
      const r = createRikishiFixture(`grid-${i}`, { division: "makuuchi", rank: "maegashira" });
      rikishiMap.set(`grid-${i}`, r);
    }
    const world = createWorldFixture({ rikishi: rikishiMap, week: 1 });
    world.calendar = { ...world.calendar, currentWeek: world.calendar?.currentWeek ?? 1, month: 1 };
    let onsets = 0;
    for (let w = 1; w <= 60; w++) {
      world.week = w;
      for (const r of rikishiMap.values()) {
        if (r.minorIllness) continue; // already ill this season — count once
        const before = r.minorIllness;
        tickMinorIllness(world, r, createImpactBuilder("test"));
        if (!before && r.minorIllness) onsets++;
      }
    }
    expect(onsets).toBeGreaterThan(0);
  });
});

describe("W AB7 — training suspension", () => {
  it("an ill rikishi gets ZERO stat growth while the healthy control grows", () => {
    // Fixture mirrors TrainingService.test's proven growth-reliable shape.
    const growthStats = {
      power: 50, speed: 50, technique: 50, weight: 140, stamina: 50,
      mental: 50, adaptability: 50, balance: 50, experience: 10, aggression: 50,
    };
    const ill = createRikishiFixture("r-ill", {
      heyaId: "heya-player",
      birthYear: 2000,
      stats: { ...growthStats },
      minorIllness: { type: "fever", weeksRemaining: 2, onsetYear: 2026, onsetMonth: 1 },
    });
    const healthy = createRikishiFixture("r-fit", {
      heyaId: "heya-player",
      birthYear: 2000,
      stats: { ...growthStats },
    });
    const rikishiMap = new Map();
    rikishiMap.set("r-ill", ill);
    rikishiMap.set("r-fit", healthy);
    const heyasMap = new Map();
    heyasMap.set("heya-player", createHeyaFixture("heya-player", {
      name: "player name", oyakataId: "oy-1", funds: 1000, reputation: 50,
      facilities: { training: 50, recovery: 50, nutrition: 50 },
    }));
    const world = createWorldFixture({
      playerHeyaId: "heya-player",
      rikishi: rikishiMap,
      heyas: heyasMap,
      activeRikishiIds: new Set(["r-ill", "r-fit"]),
      year: 2026,
      week: 1,
    });
    const impact = applyWeeklyTraining(world);
    // rikishiUpdates is a Map — bracket access silently misses.
    const updates = impact.entities?.rikishiUpdates as
      | Map<string, { stats?: unknown }>
      | undefined;
    expect(updates?.get("r-ill")?.stats).toBeUndefined();
    expect(updates?.get("r-fit")?.stats).toBeDefined();
  });
});

describe("W AB7 — media coverage discipline", () => {
  it("a sekitori onset during the pre-basho window produces exactly one note", () => {
    // Wide grid in pre_basho — count onsets among sekitori vs emitted notes:
    // the consistency invariant is exact equality.
    const rikishiMap = new Map();
    for (let i = 0; i < 40; i++) {
      const r = createRikishiFixture(`med-${i}`, { division: "makuuchi", rank: "maegashira" });
      rikishiMap.set(`med-${i}`, r);
    }
    const world = createWorldFixture({ rikishi: rikishiMap, week: 1, cyclePhase: "pre_basho" } as never);
    world.calendar = { ...world.calendar, currentWeek: world.calendar?.currentWeek ?? 1, month: 1 };
    let onsets = 0;
    let notes = 0;
    for (let w = 1; w <= 40; w++) {
      world.week = w;
      for (const r of rikishiMap.values()) {
        if (r.minorIllness) continue;
        const builder = createImpactBuilder("test");
        tickMinorIllness(world, r, builder);
        if (r.minorIllness) {
          onsets++;
          const events = builder.build().events ?? [];
          notes += events.filter((e) => (e.data as Record<string, unknown>).status === "minor_illness").length;
        }
      }
    }
    expect(onsets).toBeGreaterThan(0);
    expect(notes).toBe(onsets);
  });

  it("a jonokuchi onset produces NO note — coverage follows the salaried ranks", () => {
    const rikishiMap = new Map();
    for (let i = 0; i < 40; i++) {
      const r = createRikishiFixture(`low-${i}`, { division: "jonokuchi", rank: "jonokuchi" });
      rikishiMap.set(`low-${i}`, r);
    }
    const world = createWorldFixture({ rikishi: rikishiMap, week: 1, cyclePhase: "pre_basho" } as never);
    world.calendar = { ...world.calendar, currentWeek: world.calendar?.currentWeek ?? 1, month: 1 };
    let onsets = 0;
    let notes = 0;
    for (let w = 1; w <= 40; w++) {
      world.week = w;
      for (const r of rikishiMap.values()) {
        if (r.minorIllness) continue;
        const builder = createImpactBuilder("test");
        tickMinorIllness(world, r, builder);
        if (r.minorIllness) {
          onsets++;
          notes += (builder.build().events ?? []).length;
        }
      }
    }
    expect(onsets).toBeGreaterThan(0);
    expect(notes).toBe(0);
  });
});
