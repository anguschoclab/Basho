import { describe, it, expect, vi } from "vitest";
import { phase01_week_economy } from "@/engine/tick/phases/phase01_week_economy";
import { createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import * as finance from "@/engine/economy/FinanceCalculator";
import { RUNWAY_BANDS } from "@/constants/engine/economy";

vi.mock("@/engine/economy/FinanceCalculator", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/engine/economy/FinanceCalculator")>();
  return {
    ...actual,
    calculateHeyaWeeklyFinances: vi.fn(),
  };
});

describe("phase01_week_economy", () => {
  it("updates funds and runway band for heyas", () => {
    const world = createWorldFixture({
      heyas: new Map([
        ["h1", createHeyaFixture("h1")],
        ["h2", createHeyaFixture("h2")],
      ]),
    });

    vi.mocked(finance.calculateHeyaWeeklyFinances)
      .mockReturnValueOnce({
        revenue: 100,
        expenses: 50,
        totalBurn: 50,
        nextFunds: 2400,
        runwayMonths: 0,
        income: {
          koenkai: 0,
          jsaSubsidy: 0,
          sponsorTier: 0,
          jsaGrant: 100,
          gateDistribution: 0,
          oyakataSalary: 0,
        },
        outgoings: {
          facilityUpkeep: 50,
          staffUpkeep: 0,
          fixedOverhead: 0,
          recruitment: 0,
          infrastructureUpkeep: 0,
          food: 0,
          rankOverhead: 0,
        },
      })
      .mockReturnValueOnce({
        revenue: 0,
        expenses: 100,
        totalBurn: 100,
        nextFunds: -500,
        runwayMonths: 12,
        income: {
          koenkai: 0,
          jsaSubsidy: 0,
          sponsorTier: 0,
          jsaGrant: 0,
          gateDistribution: 0,
          oyakataSalary: 0,
        },
        outgoings: {
          facilityUpkeep: 100,
          staffUpkeep: 0,
          fixedOverhead: 0,
          recruitment: 0,
          infrastructureUpkeep: 0,
          food: 0,
          rankOverhead: 0,
        },
      });

    const impact = phase01_week_economy(world);

    expect(finance.calculateHeyaWeeklyFinances).toHaveBeenCalledTimes(2);

    // Post-settlement publication semantics (L1): the band derives from
    // nextFunds / (totalBurn × WEEKS_PER_MONTH) — the settled position — never
    // the calculator's legacy pre-update runwayMonths field. The mocks above
    // carry deliberately contradictory legacy values (h1: 0, h2: 12) to pin
    // that they are NOT the publication source.
    // h1: 2400 / 200 = 12.0 exactly → secure. h2: negative → desperate.
    const updates = impact.entities?.heyaUpdates;
    expect(updates?.get("h1")).toEqual({ funds: 2400, runwayBand: RUNWAY_BANDS.SECURE });
    expect(updates?.get("h2")).toEqual({ funds: -500, runwayBand: RUNWAY_BANDS.DESPERATE });
  });
});
