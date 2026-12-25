import { describe, it, expect } from "vitest";
import { checkRetirement } from "@/engine/lifecycle/retirementCheck";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";

/**
 * Direct pins for checkRetirement channels uniquely covered by the extinct
 * CareerService.evaluateRetirement facade test (W5.1 — the production-dead
 * facade was removed; its meaningful coverage migrated here). Channels
 * already covered in checkRetirement.test.ts (mandatory age 45, young-healthy
 * null) are not duplicated. The facade's isRetired-guard tests were dropped
 * deliberately: the guard lived only in the dead shim — production never
 * evaluates inactive rikishi because processAllRetirements iterates
 * activeRikishiIds.
 */
describe("checkRetirement — evaluation channel pins (migrated from CareerService facade)", () => {
  it("forces yokozuna mandatory retirement at age 40", () => {
    const rikishi = createRikishiFixture("r-yokozuna-40", {
      birthYear: 1985, // age 40 at 2025
      rank: "yokozuna",
    });
    expect(checkRetirement(rikishi, 2025, "seed-yoko40", 1)).toBe("Yokozuna Mandatory Retirement");
  });

  it("does not mandatory-retire a non-yokozuna at age 40", () => {
    const rikishi = createRikishiFixture("r-maegashira-40", {
      birthYear: 1985,
      rank: "maegashira",
      stats: { power: 80 },
    });
    const result = checkRetirement(rikishi, 2025, "seed-m40", 1);
    expect(result).not.toBe("Yokozuna Mandatory Retirement");
    expect(result).not.toBe("Mandatory Age Retirement");
  });

  it("forces council retirement at 3 warnings on yokozuna", () => {
    const rikishi = createRikishiFixture("r-council-3", {
      birthYear: 1990, // age 35
      rank: "yokozuna",
      councilWarnings: 3,
    });
    expect(checkRetirement(rikishi, 2025, "seed-council", 1)).toBe("Council Forced Retirement (Lack of Dignity)");
  });

  it("retires career-ending injury both under 28 (injury-only path) and over 28", () => {
    for (const [id, birthYear] of [["r-young-inj", 2000], ["r-old-inj", 1990]] as const) {
      const rikishi = createRikishiFixture(id, {
        birthYear,
        rank: "maegashira",
        injured: true,
        injuryWeeksRemaining: 21,
        injuryStatus: {
          type: "fracture",
          isInjured: true,
          severity: "serious",
          weeksRemaining: 21,
        },
      });
      expect(checkRetirement(rikishi, 2025, `seed-inj-${id}`, 1)).toBe("Career-Ending Injury");
    }
  });

  it("produces deterministic verdicts for identical inputs", () => {
    const rikishi = createRikishiFixture("r-determinism", {
      birthYear: 1985, // age 40 non-yokozuna — natural aging curve channel
      rank: "maegashira",
    });
    const result1 = checkRetirement(rikishi, 2025, "seed-det", 1);
    const result2 = checkRetirement(rikishi, 2025, "seed-det", 1);
    expect(result1).toBe(result2);
  });

  it("independent evaluation salts produce independent draw streams", () => {
    // The salted-rng invariant: same rikishi, same year, different evaluation
    // moments must not be trivially identical streams — across a cohort at a
    // mid-probability age the two salts must diverge for at least some ids.
    let diverged = false;
    for (let i = 0; i < 40; i++) {
      const rikishi = createRikishiFixture(`r-salt-${i}`, {
        birthYear: 1981, // age 39 at 2020 — natural hazard 0.5/yr, mid-probability
        rank: "maegashira",
        stats: { power: 60 },
      });
      const a = checkRetirement(rikishi, 2020, `seed-salt-${i}`, 1);
      const b = checkRetirement(rikishi, 2020, `seed-salt-${i}`, 2);
      if (a !== b) diverged = true;
    }
    expect(diverged).toBe(true);
  });
});
