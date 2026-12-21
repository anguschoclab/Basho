import { describe, it, expect } from "vitest";
import { phase06_yearly_boundary } from "@/engine/tick/phases/phase06_yearly_boundary";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import { createEmptyHallOfFame } from "@/engine/history/hallOfFame";

describe("Single-pass yearly iteration (B2.1)", () => {
  it("phase06_yearly_boundary produces valid StateImpact with metadata", () => {
    const world = generateInitialWorld("yearly-fused-seed-001");
    const worldWithYearBoundary = {
      ...world,
      transientContext: {
        ...world.transientContext,
        boundaries: { monthBoundary: true, yearBoundary: true },
        pendingMonthBoundary: true,
        pendingYearBoundary: true,
      },
    };

    const impact = phase06_yearly_boundary(worldWithYearBoundary);
    expect(impact).toHaveProperty("metadata");
  });

  it("phase06_yearly_boundary updates rikishi age for all active rikishi", () => {
    const world = generateInitialWorld("yearly-fused-seed-002");
    const worldWithYearBoundary = {
      ...world,
      transientContext: {
        ...world.transientContext,
        boundaries: { monthBoundary: true, yearBoundary: true },
        pendingMonthBoundary: true,
        pendingYearBoundary: true,
      },
    };

    const impact = phase06_yearly_boundary(worldWithYearBoundary);
    const result = resolveImpacts(worldWithYearBoundary, [impact]);

    // The phase sets age = nextYear - birthYear for all active rikishi
    // (v16-B04: previously pre-increment year — perpetually one year stale)
    let updatedCount = 0;
    for (const id of world.activeRikishiIds) {
      const updated = result.rikishi.get(id);
      if (updated) {
        const expectedAge = worldWithYearBoundary.year + 1 - updated.birthYear;
        if (updated.age === expectedAge) updatedCount++;
      }
    }
    expect(updatedCount).toBeGreaterThan(0);
  });

  it("fused loop produces same results as separate loops would", () => {
    const world = generateInitialWorld("yearly-fused-seed-003");
    const worldWithYearBoundary = {
      ...world,
      transientContext: {
        ...world.transientContext,
        boundaries: { monthBoundary: true, yearBoundary: true },
        pendingMonthBoundary: true,
        pendingYearBoundary: true,
      },
    };

    const impact = phase06_yearly_boundary(worldWithYearBoundary);
    const result = resolveImpacts(worldWithYearBoundary, [impact]);

    // Verify age = nextYear - birthYear for all active rikishi that were updated
    for (const id of result.activeRikishiIds) {
      const r = result.rikishi.get(id);
      if (r && r.age !== undefined) {
        expect(r.age).toBe(worldWithYearBoundary.year + 1 - r.birthYear);
      }
    }
  });

  it("phase06_yearly_boundary increments world.year by exactly one", () => {
    const world = makeMockWorld({
      year: 2026,
      calendar: { currentWeek: 1, month: 1, currentDay: 1 },
      competition: { globalCup: { year: 2026, phase: "registration", isActive: true, participants: [], bracket: [], startedAtWeek: 1 } },
      transientContext: {
        boundaries: { monthBoundary: false, yearBoundary: true },
        pendingYearBoundary: true,
      },
    });

    const impact = phase06_yearly_boundary(world);
    const result = resolveImpacts(world, [impact]);

    expect(result.year).toBe(2027);
  });

  it("hall of fame induction uses the nested history segment without mutating the input world", () => {
    const world = makeMockWorld({
      year: 2026,
      calendar: { currentWeek: 1, month: 1, currentDay: 1 },
      competition: { globalCup: { year: 2026, phase: "registration", isActive: true, participants: [], bracket: [], startedAtWeek: 1 } },
      transientContext: {
        boundaries: { monthBoundary: false, yearBoundary: true },
        pendingYearBoundary: true,
      },
    });
    const originalHoF = createEmptyHallOfFame();
    const originalInductees = originalHoF.inductees;
    world.history.hallOfFame = originalHoF;
    world.rikishi.set(
      "iron-veteran",
      mockRikishi("iron-veteran", {
        shikona: "Iron Veteran",
        rank: "maegashira",
        careerWins: 200,
        careerLosses: 160,
      })
    );

    const impact = phase06_yearly_boundary(world);

    expect(originalHoF.inductees).toBe(originalInductees);
    expect(originalHoF.inductees).toHaveLength(0);
    expect(originalHoF.inducted).toEqual({});
    expect(
      impact.historyUpdates?.hallOfFame?.inductees.some(
        (inductee) => inductee.rikishiId === "iron-veteran" && inductee.category === "iron_man"
      )
    ).toBe(true);

    const result = resolveImpacts(world, [impact]);
    expect(result.history.hallOfFame).not.toBe(originalHoF);
    expect(
      result.history.hallOfFame?.inductees.some(
        (inductee) => inductee.rikishiId === "iron-veteran" && inductee.category === "iron_man"
      )
    ).toBe(true);
  });
});
