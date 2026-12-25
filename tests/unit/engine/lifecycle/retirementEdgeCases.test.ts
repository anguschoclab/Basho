import { describe, it, expect, vi } from "vitest";
import { checkRetirement } from "@/engine/lifecycle/retirementCheck";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";

describe("checkRetirement — no debug logging, young guard", () => {
  it("does not call console.error when blocking a young rikishi", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = createRikishiFixture("y1", { birthYear: 1995, rank: "maegashira" }); // age 25 at 2020
    expect(checkRetirement(r, 2020, "seed-young", 1)).toBeNull();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("never retires a healthy rikishi under age 18", () => {
    const r = createRikishiFixture("y2", { birthYear: 2004, rank: "jonokuchi" }); // age 16
    expect(checkRetirement(r, 2020, "seed-16", 1)).toBeNull();
  });
});

describe("checkRetirement — mandatory and natural aging", () => {
  it("forces mandatory retirement at age 45 regardless of seed", () => {
    const r = createRikishiFixture("m1", { birthYear: 1975, rank: "maegashira", stats: { power: 60 } }); // 45 at 2020
    expect(checkRetirement(r, 2020, "any-seed-A", 1)).toBe("Mandatory Age Retirement");
    expect(checkRetirement(r, 2020, "any-seed-B", 1)).toBe("Mandatory Age Retirement");
  });

  // The annual-accumulation frame at the W5.1 uniform cadence: retirement
  // evaluation happens exactly at basho end — 6 evaluation moments per year,
  // identical in interactive and AutoSim, player and NPC rosters alike.
  // Probability constants are annual hazards converted per-evaluation for
  // the 6/yr cadence inside checkRetirement, so six evaluations reproduce
  // the documented annual rates. Pre-W5.1 this harness iterated 52 weekly
  // evaluations — circularly matching the wrong weeklyProb conversion
  // (structural reality was never 52/yr anywhere in the engine); at the
  // correct 6/yr harness the pre-fix conversion realizes only a fraction of
  // the designed annual hazard — the red evidence of the cadence defect.
  function retiresWithinYear(id: string, birthYear: number, seedPrefix: string): boolean {
    const r = createRikishiFixture(id, { birthYear, rank: "maegashira", stats: { power: 60 } });
    for (let basho = 1; basho <= 6; basho++) {
      if (checkRetirement(r, 2020, `${seedPrefix}-${id}`, basho) !== null) return true;
    }
    return false;
  }

  it("retires >90% of healthy 44-year-olds per year", () => {
    let retired = 0;
    const N = 200;
    for (let i = 0; i < N; i++) {
      if (retiresWithinYear(`a44_${i}`, 1976, "c44")) retired++;
    }
    expect(retired / N).toBeGreaterThan(0.9);
  });

  it("retires ~half of healthy 39-year-olds", () => {
    let retired = 0;
    const N = 300;
    for (let i = 0; i < N; i++) {
      if (retiresWithinYear(`a39_${i}`, 1981, "c39")) retired++;
    }
    expect(retired / N).toBeGreaterThan(0.35);
    expect(retired / N).toBeLessThan(0.65);
  });

  it("rarely retires a healthy 35-year-old", () => {
    let retired = 0;
    const N = 300;
    for (let i = 0; i < N; i++) {
      if (retiresWithinYear(`a35_${i}`, 1985, "c35")) retired++;
    }
    expect(retired / N).toBeLessThan(0.25);
  });
});
