import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { IncomeExpensesCards } from "@/components/economy/IncomeExpensesCards";
import { formatYen } from "@/lib/engineUtils";
import { malformedInput } from "@tests/helpers/utils/malformedInput";
import type { HeyaFinanceResult } from "@/engine/economy/FinanceCalculator";

const yen = (n: number) => new RegExp(formatYen(n).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

function makeFinances(incomeOverrides: Partial<HeyaFinanceResult["income"]> = {}): HeyaFinanceResult {
  return {
    revenue: 5_000_000,
    expenses: 2_000_000,
    totalBurn: 2_000_000,
    runwayMonths: 24,
    nextFunds: 53_000_000,
    income: {
      koenkai: 999_999,
      jsaSubsidy: 111_111,
      sponsorTier: 222_222,
      jsaGrant: 333_333,
      gateDistribution: 50_000,
      oyakataSalary: 444_444,
      ...incomeOverrides,
    },
    outgoings: {
      facilityUpkeep: 600_000,
      staffUpkeep: 400_000,
      fixedOverhead: 700_000,
      recruitment: 300_000,
      infrastructureUpkeep: 100_000,
      food: 80_000,
      rankOverhead: 120_000,
    },
  };
}

describe("IncomeExpensesCards — real breakdown binding", () => {
  it("renders the engine-computed income components, not fixed fractions", () => {
    render(<IncomeExpensesCards weeklyFinances={makeFinances()} />);
    // Deliberately non-0.4/0.35/0.25 values — if the UI recomputes fractions
    // of revenue these assertions fail.
    expect(screen.getByText(yen(999_999))).toBeTruthy();
    expect(screen.getByText(yen(111_111))).toBeTruthy();
    expect(screen.getByText(yen(222_222))).toBeTruthy();
    expect(screen.getByText(yen(333_333))).toBeTruthy();
    expect(screen.getByText(yen(444_444))).toBeTruthy();
  });

  it("renders the engine-computed expense components", () => {
    render(<IncomeExpensesCards weeklyFinances={makeFinances()} />);
    expect(screen.getByText(yen(600_000))).toBeTruthy();
    expect(screen.getByText(yen(400_000))).toBeTruthy();
    expect(screen.getByText(yen(700_000))).toBeTruthy();
    expect(screen.getByText(yen(300_000))).toBeTruthy();
  });

  it("never renders an '(estimated)' suffix", () => {
    render(<IncomeExpensesCards weeklyFinances={makeFinances()} />);
    expect(screen.queryByText(/estimated/i)).toBeNull();
  });

  it("hides zero-value rows rather than inventing presence", () => {
    const f = makeFinances();
    f.income.sponsorTier = 0;
    render(<IncomeExpensesCards weeklyFinances={f} />);
    expect(screen.queryByText("Sponsor Tier Income")).toBeNull();
  });

  it("keeps the honest empty state when finances are unavailable", () => {
    render(<IncomeExpensesCards weeklyFinances={null} />);
    expect(screen.getAllByText(/unavailable/i).length).toBeGreaterThan(0);
  });
});

describe("IncomeExpensesCards — gate-linked distribution", () => {
  function makeFinancesWithGate(gateDistribution: number) {
    const f = makeFinances();
    return {
      ...f,
      income: { ...f.income, gateDistribution },
      funding: { gateRatio: 1, subsidyMultiplier: 1, gateDistributionMultiplier: 1 },
    };
  }

  it("renders the gate-linked JSA distribution row when present", () => {
    render(<IncomeExpensesCards weeklyFinances={makeFinancesWithGate(50_000)} />);
    expect(screen.getByText(/Gate-linked JSA distribution/i)).toBeTruthy();
    expect(screen.getByText(yen(50_000))).toBeTruthy();
  });

  it("explains the trailing six-tournament centralized gate basis", () => {
    render(<IncomeExpensesCards weeklyFinances={makeFinancesWithGate(50_000)} />);
    expect(screen.getByText(/trailing/i)).toBeTruthy();
  });

  it("omits the gate row for legacy-shaped results without the field", () => {
    // Deliberate malformed input: results persisted before the gate-distribution
    // field existed must not render the row.
    const legacy = makeFinances();
    const legacyPartial: Partial<HeyaFinanceResult["income"]> = { ...legacy.income };
    delete legacyPartial.gateDistribution;
    legacy.income = malformedInput<HeyaFinanceResult["income"]>(
      legacyPartial,
      "pre-gate-distribution legacy finance results must omit the row"
    );
    render(<IncomeExpensesCards weeklyFinances={legacy} />);
    expect(screen.queryByText(/Gate-linked JSA distribution/i)).toBeNull();
  });
});
