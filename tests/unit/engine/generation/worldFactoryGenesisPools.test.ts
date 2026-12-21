/**
 * worldFactoryGenesisPools.test.ts
 * ================================
 * T8 — genesis talent-pool seeding.
 *
 * WorldFactory documents "Initialize and populate talent pools" but the
 * genesis tickWeekTalentPool resolution runs at dayIndexGlobal 0, where the
 * refresh gate cannot fire and passive discovery has an empty hidden reserve
 * to draw from — so every new world starts with a completely empty pipeline
 * (Finding 15). Scouting launched in weeks 1-2 has nothing to reveal, NPC
 * recruitment has nothing to bid on, and the day-14 refresh is a single
 * point of failure for the entire recruitment pipeline.
 *
 * Genesis must seed the hidden reserves at world creation, with
 * lastRefreshWeek stamped to the genesis week so the fortnightly cadence
 * stays aligned (first in-play refresh at week 3, exactly as before).
 *
 * Cost: genesis ~60ms — trivially within the fast-file budget.
 */

import { describe, it, expect } from "vitest";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";

describe("generateInitialWorld — genesis talent pool seeding (T8)", () => {
  const world = generateInitialWorld("genesis-pools-t8");
  const tp = world.recruitment.talentPool;

  it("every pool type starts with a non-empty hidden reserve", () => {
    for (const pt of ["high_school", "university", "foreign"] as const) {
      expect(
        tp?.pools[pt]?.candidatesHidden?.length ?? 0,
        `${pt} hidden reserve must be seeded at genesis`
      ).toBeGreaterThan(0);
    }
  });

  it("candidate records exist for the seeded ids", () => {
    const candidates = tp?.candidates ?? {};
    expect(Object.keys(candidates).length).toBeGreaterThan(0);
    for (const pt of ["high_school", "university", "foreign"] as const) {
      for (const id of tp?.pools[pt]?.candidatesHidden ?? []) {
        expect(typeof candidates[id], `candidate record missing for seeded id ${id}`).toBe("object");
      }
    }
  });

  it("lastRefreshWeek stamps the genesis week so the cadence stays aligned", () => {
    for (const pt of ["high_school", "university", "foreign"] as const) {
      expect(tp?.pools[pt]?.lastRefreshWeek).toBe(world.week);
    }
  });
});
