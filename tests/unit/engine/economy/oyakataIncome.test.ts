import { describe, it, expect } from "vitest";
import { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
import {
  OYAKATA_SALARY_MONTHLY,
  JSA_STABLE_WEEKLY_GRANT,
  KOENKAI_INCOME_SPLIT,
} from "@/constants/engine/economic";
import { KOENKAI_INCOME_NONE } from "@/constants/engine/economyExtended";

// Even a none-band heya draws the informal-supporter floor — the heya
// portion flows into weekly revenue alongside oyakata salary and the grant.
const NONE_BAND_WEEKLY = (KOENKAI_INCOME_NONE * KOENKAI_INCOME_SPLIT.heyaPortion) / 4;
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";

describe("Oyakata salary as heya income", () => {
  it("zero-wrestler heya earns oyakata salary + JSA grant + supporter floor", () => {
    const heya = makeMockHeya("heya-1", {
      funds: 1_000_000,
      rikishiIds: [],
      koenkaiBand: "none",
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      staffIds: [],
    });
    const world = makeMockWorld({ heyas: new Map([["heya-1", heya]]) });

    const result = calculateHeyaWeeklyFinances(heya, world);
    const expectedOyakataWeekly = OYAKATA_SALARY_MONTHLY / 4;
    expect(result.revenue).toBe(expectedOyakataWeekly + JSA_STABLE_WEEKLY_GRANT + NONE_BAND_WEEKLY);
  });

  it("oyakata salary is OYAKATA_SALARY_MONTHLY / 4", () => {
    const heya = makeMockHeya("heya-1", {
      funds: 1_000_000,
      rikishiIds: [],
      koenkaiBand: "none",
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      staffIds: [],
    });
    const world = makeMockWorld({ heyas: new Map([["heya-1", heya]]) });

    const result = calculateHeyaWeeklyFinances(heya, world);
    // Revenue = oyakata salary + JSA base grant + none-band supporter floor
    // (no wrestlers, no koenkai members, no sponsors)
    expect(result.revenue).toBe(
      OYAKATA_SALARY_MONTHLY / 4 + JSA_STABLE_WEEKLY_GRANT + NONE_BAND_WEEKLY
    );
  });

  it("no maintenance subsidy when funds < 0", () => {
    const heya = makeMockHeya("heya-1", {
      funds: -5_000_000,
      rikishiIds: [],
      koenkaiBand: "none",
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      staffIds: [],
    });
    const world = makeMockWorld({ heyas: new Map([["heya-1", heya]]) });

    const result = calculateHeyaWeeklyFinances(heya, world);
    // With safety nets removed, revenue is oyakata + JSA grant + supporter floor
    // (no maintenance subsidy, no survival floor)
    expect(result.revenue).toBe(
      OYAKATA_SALARY_MONTHLY / 4 + JSA_STABLE_WEEKLY_GRANT + NONE_BAND_WEEKLY
    );
  });

  it("no KOENKAI_SURVIVAL_FLOOR applied", () => {
    const heya = makeMockHeya("heya-1", {
      funds: 1_000_000,
      rikishiIds: [],
      koenkaiBand: "none",
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      staffIds: [],
    });
    const world = makeMockWorld({ heyas: new Map([["heya-1", heya]]) });

    const result = calculateHeyaWeeklyFinances(heya, world);
    // Revenue should be exactly oyakata + JSA grant + supporter floor — income,
    // not a clamped survival floor
    const expectedRevenue = OYAKATA_SALARY_MONTHLY / 4 + JSA_STABLE_WEEKLY_GRANT + NONE_BAND_WEEKLY;
    expect(result.revenue).toBe(expectedRevenue);
    expect(result.revenue).not.toBeGreaterThan(expectedRevenue);
  });
});
