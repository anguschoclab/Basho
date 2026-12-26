/**
 * financeAssessment.test.ts — L1 red-test gate for unified financial truth
 * (plan-d4440296c7a233a4 §3 C2, §4 L1).
 *
 * Binding contracts pinned here:
 *  1. Assessment values exactly match the canonical calculateHeyaWeeklyFinances
 *     derivation — tolerance 0 (integer yen exactness for burn/revenue).
 *  2. buildFinanceAssessment is pure: byte-identical output across repeat calls.
 *  3. Edge behavior: zero-burn → runwayMonths 999 sentinel; negative funds →
 *     negative runwayMonths; band threshold crossings exact (0.99 → desperate,
 *     1.0 → critical, etc.).
 *  4. runwayMonths is MONTHS-based: funds / (weeklyBurn × 4), and the band
 *     mapping follows secure ≥12, comfortable ≥6, tight ≥3, critical ≥1.
 *  5. discretionaryCapacityYen = max(0, funds − monthlyBurn × reserveTargetMonths
 *     − episodicObligationsMonthly) exactly.
 */
import { describe, it, expect } from "vitest";
import {
  buildFinanceAssessment,
  deriveFinanceAssessment,
} from "@/engine/npc/cognition/stateAssessment";
import { runwayMonthsToBand } from "@/engine/economy/FinanceCalculator";
import { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
import {
  createWorldFixture,
  createHeyaFixture,
  createRikishiFixture,
} from "@tests/helpers/utils/factoryCore";
import type { Heya } from "@/engine/types/heya";

function worldWithHeya(heya: Heya, rikishiIds: string[] = []) {
  const world = createWorldFixture();
  world.heyas.set(heya.id, heya);
  for (const rid of rikishiIds) {
    world.rikishi.set(rid, createRikishiFixture(rid, { heyaId: heya.id }));
  }
  return world;
}

describe("runwayMonthsToBand — exact threshold crossings (months)", () => {
  it.each([
    [0.99, "desperate"],
    [1.0, "critical"],
    [2.99, "critical"],
    [3.0, "tight"],
    [5.99, "tight"],
    [6.0, "comfortable"],
    [11.99, "comfortable"],
    [12.0, "secure"],
    [999, "secure"],
    [-3, "desperate"],
  ] as const)("runway %s → band %s", (runway, expected) => {
    expect(runwayMonthsToBand(runway)).toBe(expected);
  });
});

describe("deriveFinanceAssessment — pure derivation edges", () => {
  it("zero-burn input → runwayMonths 999 sentinel", () => {
    const a = deriveFinanceAssessment({
      funds: 1_000_000,
      weeklyBurn: 0,
      weeklyRevenue: 0,
      episodicObligationsMonthly: 0,
      reserveTargetMonths: 6,
    });
    expect(a.runwayMonths).toBe(999);
    expect(a.band).toBe("secure");
  });

  it("negative funds → negative runwayMonths and desperate band", () => {
    const a = deriveFinanceAssessment({
      funds: -4_000_000,
      weeklyBurn: 250_000,
      weeklyRevenue: 100_000,
      episodicObligationsMonthly: 0,
      reserveTargetMonths: 6,
    });
    // monthlyBurn = 250k × 4 = 1M; runway = −4M / 1M = −4 exactly
    expect(a.monthlyBurn).toBe(1_000_000);
    expect(a.runwayMonths).toBe(-4);
    expect(a.band).toBe("desperate");
  });

  it("discretionaryCapacityYen exact: max(0, funds − monthlyBurn × reserve − episodic)", () => {
    const a = deriveFinanceAssessment({
      funds: 20_000_000,
      weeklyBurn: 500_000, // monthly 2M
      weeklyRevenue: 600_000,
      episodicObligationsMonthly: 1_500_000,
      reserveTargetMonths: 4,
    });
    // 20M − (2M × 4) − 1.5M = 20 − 8 − 1.5 = 10.5M exactly
    expect(a.discretionaryCapacityYen).toBe(10_500_000);
  });

  it("discretionaryCapacityYen clamps at zero, never negative", () => {
    const a = deriveFinanceAssessment({
      funds: 3_000_000,
      weeklyBurn: 500_000,
      weeklyRevenue: 100_000,
      episodicObligationsMonthly: 500_000,
      reserveTargetMonths: 4,
    });
    expect(a.discretionaryCapacityYen).toBe(0);
  });

  it("trajectory: improving when netMonthly > +5% of monthlyBurn, declining below −5%", () => {
    const base = {
      funds: 10_000_000,
      episodicObligationsMonthly: 0,
      reserveTargetMonths: 6,
    };
    // monthlyBurn 1M; net +100k = +10% → improving
    expect(
      deriveFinanceAssessment({ ...base, weeklyBurn: 250_000, weeklyRevenue: 275_000 }).trajectory
    ).toBe("improving");
    // net −100k = −10% → declining
    expect(
      deriveFinanceAssessment({ ...base, weeklyBurn: 250_000, weeklyRevenue: 225_000 }).trajectory
    ).toBe("declining");
    // net +20k = +2% → stable
    expect(
      deriveFinanceAssessment({ ...base, weeklyBurn: 250_000, weeklyRevenue: 255_000 }).trajectory
    ).toBe("stable");
  });
});

describe("buildFinanceAssessment — canonical truth equality (tolerance 0)", () => {
  it("matches calculateHeyaWeeklyFinances derivation exactly for a rostered heya", () => {
    const heya = createHeyaFixture("h1", {
      funds: 30_000_000,
      rikishiIds: ["r1", "r2", "r3"],
      facilities: { training: 12, recovery: 8, nutrition: 5 },
    });
    const world = worldWithHeya(heya, ["r1", "r2", "r3"]);
    const canonical = calculateHeyaWeeklyFinances(heya, world);
    const a = buildFinanceAssessment(world, "h1", { reserveTargetMonths: 6 });

    expect(a.weeklyBurn).toBe(canonical.totalBurn);
    expect(a.weeklyRevenue).toBe(canonical.revenue);
    expect(a.monthlyBurn).toBe(canonical.totalBurn * 4);
    expect(a.monthlyRevenue).toBe(canonical.revenue * 4);
    expect(a.funds).toBe(30_000_000);
    if (canonical.totalBurn * 4 > 0) {
      expect(a.runwayMonths).toBe(30_000_000 / (canonical.totalBurn * 4));
    }
    expect(a.informationQuality).toBe("exact");
  });

  it("is pure: byte-identical output across two calls on identical input", () => {
    const heya = createHeyaFixture("h1", {
      funds: 12_000_000,
      rikishiIds: ["r1"],
      facilities: { training: 4, recovery: 4, nutrition: 4 },
    });
    const world = worldWithHeya(heya, ["r1"]);
    const first = buildFinanceAssessment(world, "h1", { reserveTargetMonths: 6 });
    const second = buildFinanceAssessment(world, "h1", { reserveTargetMonths: 6 });
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });

  it("episodicObligationsMonthly = Σ activeLoans monthlyPayment + facility maintenance monthly", () => {
    const heya = createHeyaFixture("h1", {
      funds: 30_000_000,
      rikishiIds: [],
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      activeLoans: [
        {
          id: "loan-1",
          type: "supporter",
          principal: 5_000_000,
          interestRate: 0.05,
          remainingBalance: 4_000_000,
          providerName: "Test Bank",
          monthlyPayment: 120_000,
          issuedAtYear: 2024,
          issuedAtMonth: 1,
        },
        {
          id: "loan-2",
          type: "supporter",
          principal: 2_000_000,
          interestRate: 0.05,
          remainingBalance: 1_500_000,
          providerName: "Test Bank",
          monthlyPayment: 80_000,
          issuedAtYear: 2025,
          issuedAtMonth: 3,
        },
      ],
    } as Parameters<typeof createHeyaFixture>[1]);
    const world = worldWithHeya(heya);
    const canonical = calculateHeyaWeeklyFinances(heya, world);
    const a = buildFinanceAssessment(world, "h1", { reserveTargetMonths: 6 });
    const maintenanceMonthly =
      (canonical.outgoings.facilityUpkeep + canonical.outgoings.infrastructureUpkeep) * 4;
    expect(a.episodicObligationsMonthly).toBe(120_000 + 80_000 + maintenanceMonthly);
  });

  it("reserveTargetMonths echoes the caller-supplied policy value, not a constant", () => {
    const heya = createHeyaFixture("h1", { funds: 10_000_000 });
    const world = worldWithHeya(heya);
    expect(buildFinanceAssessment(world, "h1", { reserveTargetMonths: 3 }).reserveTargetMonths).toBe(3);
    expect(buildFinanceAssessment(world, "h1", { reserveTargetMonths: 9 }).reserveTargetMonths).toBe(9);
  });
});
