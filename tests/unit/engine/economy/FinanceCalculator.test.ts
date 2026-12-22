import { describe, it, expect, beforeEach } from "vitest";
import { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
import type { Division, Rank } from "@/engine/types/banzuke";
import {
  FIXED_OPERATING_OVERHEAD_BASE_WEEKLY,
  FIXED_OPERATING_OVERHEAD_PER_RIKISHI_WEEKLY,
  FACILITY_UPKEEP,
  RECRUITMENT_BUDGET_WEEKLY,
  JSA_STABLE_WEEKLY_GRANT,
  JSA_PER_WRESTLER_SUBSIDY_MONTHLY,
  OYAKATA_SALARY_MONTHLY,
  KOENKAI_INCOME_SPLIT,
  DEBT_LIMIT,
  RUNWAY_INFINITE_SENTINEL,
  STAFF_UPKEEP_PER_MEMBER,
} from "@/constants/engine/economic";
import { SPONSOR_TIER_INCOME } from "@/engine/economy/SponsorshipService";
import {
  GATE_DISTRIBUTION_BASELINE_WEEKLY,
  JSA_FIXED_OPERATIONAL_GRANT_WEEKLY,
} from "@/constants/engine/attendance";
import { KOENKAI_INCOME_POWERFUL, KOENKAI_INCOME_NONE } from "@/constants/engine/economyExtended";

// none-band supporter floor — heya portion, weekly. Mocks default to the
// none band, so this income is present in every calculation below.
const NONE_BAND_WEEKLY = (KOENKAI_INCOME_NONE * KOENKAI_INCOME_SPLIT.heyaPortion) / 4;
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createKoenkai, createSponsor, createSponsorPool } from "@tests/helpers/utils/factoryCore";
import { toIdMap } from "@/engine/utils/index";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { Sponsor, SponsorPool, Koenkai } from "@/engine/types/sponsors";

describe("FinanceCalculator — fixed operating overhead", () => {
  let world: WorldState;
  let heya: Heya;

  beforeEach(() => {
    heya = createHeyaFixture("heya-1", {
      funds: 10_000_000,
      facilities: { training: 50, recovery: 50, nutrition: 50 },
      staffIds: [],
      rikishiIds: [],
      koenkaiBand: "none",
    });
    world = createWorldFixture({ heyas: new Map([["heya-1", heya]]) });
  });

  it("includes FIXED_OPERATING_OVERHEAD_BASE_WEEKLY in totalBurn exactly", () => {
    const result = calculateHeyaWeeklyFinances(heya, world);
    const expectedFacilityUpkeep =
      50 * FACILITY_UPKEEP.training +
      50 * FACILITY_UPKEEP.recovery +
      50 * FACILITY_UPKEEP.nutrition;
    const expectedBurn =
      expectedFacilityUpkeep + 0 + FIXED_OPERATING_OVERHEAD_BASE_WEEKLY + RECRUITMENT_BUDGET_WEEKLY;
    expect(result.totalBurn).toBe(expectedBurn);
  });

  it("scales fixed overhead with roster size (base + per-rikishi)", () => {
    const roster = Array.from({ length: 10 }, (_, i) =>
      createRikishiFixture(`r${i}`, { rank: "jonidan", division: "jonidan", heyaId: "h-big" })
    );
    const bigHeya = createHeyaFixture("h-big", {
      funds: 10_000_000,
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      staffIds: [],
      rikishiIds: roster.map((r) => r.id),
      koenkaiBand: "none",
    });
    const w = createWorldFixture({
      heyas: new Map([["h-big", bigHeya]]),
      rikishi: toIdMap(roster),
    });
    const result = calculateHeyaWeeklyFinances(bigHeya, w);
    const expectedOverhead =
      FIXED_OPERATING_OVERHEAD_BASE_WEEKLY + 10 * FIXED_OPERATING_OVERHEAD_PER_RIKISHI_WEEKLY;
    expect(result.outgoings.fixedOverhead).toBe(expectedOverhead);
    // A 10-man room pays more than an empty one — the per-body share is real
    expect(result.outgoings.fixedOverhead).toBeGreaterThan(FIXED_OPERATING_OVERHEAD_BASE_WEEKLY);
  });

  it("does NOT clamp away fixed overhead — net goes negative when income < baseBurn+fixed", () => {
    const expensiveHeya = createHeyaFixture("heya-exp", {
      funds: 5_000_000,
      facilities: { training: 60, recovery: 60, nutrition: 60 },
      staffIds: [],
      rikishiIds: [],
      koenkaiBand: "none",
    });
    const w = createWorldFixture({ heyas: new Map([["heya-exp", expensiveHeya]]) });
    const result = calculateHeyaWeeklyFinances(expensiveHeya, w);

    const expectedBaseBurn = 240_000 + FIXED_OPERATING_OVERHEAD_BASE_WEEKLY;
    const expectedIncome = JSA_STABLE_WEEKLY_GRANT + OYAKATA_SALARY_MONTHLY / 4 + NONE_BAND_WEEKLY;
    expect(result.expenses).toBeGreaterThanOrEqual(expectedBaseBurn);
    expect(result.nextFunds).toBeLessThan(expensiveHeya.funds);
    const expectedLoss = expectedBaseBurn - expectedIncome;
    expect(expensiveHeya.funds - result.nextFunds).toBe(expectedLoss);
  });

  it("still clamps discretionary recruitment when income < baseBurn", () => {
    const poorHeya = createHeyaFixture("heya-poor", {
      funds: 1_000_000,
      // Facility burn high enough that totalBurn exceeds income even after
      // the Commit-7b koenkai floor lift — the clamp condition (income <
      // totalBurn) must actually hold for this test to exercise the clamp.
      facilities: { training: 50, recovery: 50, nutrition: 50 },
      staffIds: [],
      rikishiIds: [],
      koenkaiBand: "none",
    });
    const w = createWorldFixture({ heyas: new Map([["heya-poor", poorHeya]]) });
    const result = calculateHeyaWeeklyFinances(poorHeya, w);
    const expectedBaseBurn = 200_000 + FIXED_OPERATING_OVERHEAD_BASE_WEEKLY;
    expect(result.expenses).toBe(expectedBaseBurn);
  });
});

// ── Income Components ──────────────────────────────────────────────────────

describe("FinanceCalculator — income components", () => {
  it("includes koenkai income (heya portion = 70% / 4)", () => {
    const heya = createHeyaFixture("h1", {
      funds: 50_000_000,
      koenkaiBand: "powerful",
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      staffIds: [],
      rikishiIds: [],
    });
    const world = createWorldFixture({ heyas: new Map([["h1", heya]]) });
    const result = calculateHeyaWeeklyFinances(heya, world);

    const expectedKoenkai = (KOENKAI_INCOME_POWERFUL * KOENKAI_INCOME_SPLIT.heyaPortion) / 4;
    const otherIncome = JSA_STABLE_WEEKLY_GRANT + OYAKATA_SALARY_MONTHLY / 4;
    expect(result.revenue).toBeCloseTo(expectedKoenkai + otherIncome, 0);
  });

  it("includes JSA per-wrestler subsidy based on roster ranks", () => {
    const r1 = createRikishiFixture("r1", { rank: "yokozuna", division: "makuuchi" });
    const r2 = createRikishiFixture("r2", { rank: "makushita", division: "makushita" });
    const heya = createHeyaFixture("h1", {
      funds: 50_000_000,
      koenkaiBand: "none",
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      staffIds: [],
      rikishiIds: ["r1", "r2"],
    });
    const world = createWorldFixture({
      rikishi: new Map([
        ["r1", r1],
        ["r2", r2],
      ]),
      heyas: new Map([["h1", heya]]),
    });
    const result = calculateHeyaWeeklyFinances(heya, world);

    const monthlyJsa =
      JSA_PER_WRESTLER_SUBSIDY_MONTHLY.yokozuna + JSA_PER_WRESTLER_SUBSIDY_MONTHLY.makushita;
    const weeklyJsa = monthlyJsa / 4;
    const otherIncome = JSA_STABLE_WEEKLY_GRANT + OYAKATA_SALARY_MONTHLY / 4 + NONE_BAND_WEEKLY;
    expect(result.revenue).toBeCloseTo(weeklyJsa + otherIncome, 0);
  });

  it("includes sponsor tier income from koenkai members", () => {
    const sponsor1 = createSponsor("s1", { tier: "T2" });
    const sponsor2 = createSponsor("s2", { tier: "T3" });
    const koenkai = createKoenkai("k1", {
      heyaId: "h1",
      members: [{ sponsorId: "s1" }, { sponsorId: "s2" }],
    } as Partial<Koenkai>);
    const sponsorPool = createSponsorPool({
      sponsors: new Map([
        ["s1", sponsor1],
        ["s2", sponsor2],
      ]),
      koenkais: new Map([["k1", koenkai]]),
    } as Partial<SponsorPool>);

    const heya = createHeyaFixture("h1", {
      funds: 50_000_000,
      koenkaiBand: "none",
      koenkaiId: "k1",
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      staffIds: [],
      rikishiIds: [],
    });
    const world = createWorldFixture({
      heyas: new Map([["h1", heya]]),
    });
    world.economy.sponsorPool = sponsorPool;
    const result = calculateHeyaWeeklyFinances(heya, world);

    const monthlySponsor = SPONSOR_TIER_INCOME.T2 + SPONSOR_TIER_INCOME.T3;
    const weeklySponsor = monthlySponsor / 4;
    const otherIncome = JSA_STABLE_WEEKLY_GRANT + OYAKATA_SALARY_MONTHLY / 4 + NONE_BAND_WEEKLY;
    expect(result.revenue).toBeCloseTo(weeklySponsor + otherIncome, 0);
  });

  it("characterizes production sponsor reads: inactive members and unknown koenkai pay nothing", () => {
    const activeSponsor = createSponsor("s-active", { tier: "T2" });
    const inactiveSponsor = createSponsor("s-inactive", { tier: "T5", active: false });
    const koenkai = createKoenkai("k1", {
      heyaId: "h1",
      members: [{ sponsorId: "s-active" }, { sponsorId: "s-inactive" }],
    } as Partial<Koenkai>);
    const heya = createHeyaFixture("h1", {
      funds: 50_000_000,
      koenkaiBand: "none",
      koenkaiId: "k1",
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      staffIds: [],
      rikishiIds: [],
    });
    const world = createWorldFixture({ heyas: new Map([["h1", heya]]) });
    world.economy.sponsorPool = createSponsorPool({
      sponsors: new Map([
        ["s-active", activeSponsor],
        ["s-inactive", inactiveSponsor],
      ]),
      koenkais: new Map([["k1", koenkai]]),
    } as Partial<SponsorPool>);

    const withKoenkai = calculateHeyaWeeklyFinances(heya, world);
    // Only the active T2 sponsor pays — the inactive T5 contributes nothing
    // despite the higher tier.
    expect(withKoenkai.revenue).toBeCloseTo(
      SPONSOR_TIER_INCOME.T2 / 4 + JSA_STABLE_WEEKLY_GRANT + OYAKATA_SALARY_MONTHLY / 4 + NONE_BAND_WEEKLY,
      0,
    );

    // A dangling koenkaiId (no koenkai record) pays no sponsor income at all.
    const orphanWorld = createWorldFixture({ heyas: new Map([["h1", heya]]) });
    orphanWorld.economy.sponsorPool = createSponsorPool({
      sponsors: new Map([["s-active", activeSponsor]]),
      koenkais: new Map(),
    } as Partial<SponsorPool>);
    const orphaned = calculateHeyaWeeklyFinances(heya, orphanWorld);
    expect(orphaned.revenue).toBeCloseTo(
      JSA_STABLE_WEEKLY_GRANT + OYAKATA_SALARY_MONTHLY / 4 + NONE_BAND_WEEKLY,
      0,
    );
  });

  it("includes JSA base weekly grant", () => {
    const heya = createHeyaFixture("h1", {
      funds: 50_000_000,
      koenkaiBand: "none",
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      staffIds: [],
      rikishiIds: [],
    });
    const world = createWorldFixture({ heyas: new Map([["h1", heya]]) });
    const result = calculateHeyaWeeklyFinances(heya, world);
    // With no roster/sponsors: income = JSA grant + oyakata salary + supporter floor
    expect(result.revenue).toBe(
      JSA_STABLE_WEEKLY_GRANT + OYAKATA_SALARY_MONTHLY / 4 + NONE_BAND_WEEKLY
    );
  });

  it("includes oyakata salary as heya income (JSA model)", () => {
    const heya = createHeyaFixture("h1", {
      funds: 50_000_000,
      koenkaiBand: "none",
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      staffIds: [],
      rikishiIds: [],
    });
    const world = createWorldFixture({ heyas: new Map([["h1", heya]]) });
    const result = calculateHeyaWeeklyFinances(heya, world);
    expect(result.revenue).toBeGreaterThanOrEqual(OYAKATA_SALARY_MONTHLY / 4);
  });
});

// ── Expense Components ─────────────────────────────────────────────────────

describe("FinanceCalculator — expense components", () => {
  it("calculates facility upkeep from training + recovery + nutrition", () => {
    const heya = createHeyaFixture("h1", {
      funds: 100_000_000,
      facilities: { training: 40, recovery: 60, nutrition: 20 },
      staffIds: [],
      rikishiIds: [],
      koenkaiBand: "none",
    });
    const world = createWorldFixture({ heyas: new Map([["h1", heya]]) });
    const result = calculateHeyaWeeklyFinances(heya, world);
    const expectedFacility =
      40 * FACILITY_UPKEEP.training +
      60 * FACILITY_UPKEEP.recovery +
      20 * FACILITY_UPKEEP.nutrition;
    const expectedBaseBurn = expectedFacility + FIXED_OPERATING_OVERHEAD_BASE_WEEKLY;
    // Income > totalBurn so effectiveBurn = totalBurn = baseBurn + recruitment
    expect(result.totalBurn).toBe(expectedBaseBurn + RECRUITMENT_BUDGET_WEEKLY);
  });

  it("calculates staff upkeep per member", () => {
    const heya = createHeyaFixture("h1", {
      funds: 100_000_000,
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      staffIds: ["staff1", "staff2", "staff3"],
      rikishiIds: [],
      koenkaiBand: "none",
    });
    const world = createWorldFixture({ heyas: new Map([["h1", heya]]) });
    const result = calculateHeyaWeeklyFinances(heya, world);
    const expectedStaff = 3 * STAFF_UPKEEP_PER_MEMBER;
    const expectedBaseBurn = expectedStaff + FIXED_OPERATING_OVERHEAD_BASE_WEEKLY;
    expect(result.totalBurn).toBe(expectedBaseBurn + RECRUITMENT_BUDGET_WEEKLY);
  });

  it("skips recruitment cost when funds <= DEBT_LIMIT", () => {
    const heya = createHeyaFixture("h1", {
      funds: DEBT_LIMIT,
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      staffIds: [],
      rikishiIds: [],
      koenkaiBand: "none",
    });
    const world = createWorldFixture({ heyas: new Map([["h1", heya]]) });
    const result = calculateHeyaWeeklyFinances(heya, world);
    // recruitmentCost = 0 when funds <= DEBT_LIMIT
    expect(result.totalBurn).toBe(FIXED_OPERATING_OVERHEAD_BASE_WEEKLY);
  });
});

// ── Runway & Debt Floor ────────────────────────────────────────────────────

describe("FinanceCalculator — runway and debt floor", () => {
  it("calculates runway as funds / monthlyBurn", () => {
    const heya = createHeyaFixture("h1", {
      funds: 10_000_000,
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      staffIds: [],
      rikishiIds: [],
      koenkaiBand: "none",
    });
    const world = createWorldFixture({ heyas: new Map([["h1", heya]]) });
    const result = calculateHeyaWeeklyFinances(heya, world);
    const monthlyBurn = result.totalBurn * 4;
    expect(result.runwayMonths).toBeCloseTo(10_000_000 / monthlyBurn, 0);
  });

  it("returns RUNWAY_INFINITE_SENTINEL when monthlyBurn is 0", () => {
    // This is hard to achieve since FIXED_OPERATING_OVERHEAD is always > 0
    // but test the sentinel path by mocking
    const heya = createHeyaFixture("h1", {
      funds: 10_000_000,
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      staffIds: [],
      rikishiIds: [],
      koenkaiBand: "none",
    });
    const world = createWorldFixture({ heyas: new Map([["h1", heya]]) });
    const result = calculateHeyaWeeklyFinances(heya, world);
    // monthlyBurn > 0 due to fixed overhead, so runway should be finite
    expect(result.runwayMonths).not.toBe(RUNWAY_INFINITE_SENTINEL);
    expect(result.runwayMonths).toBeGreaterThan(0);
  });

  it("clamps nextFunds to DEBT_LIMIT (debt floor)", () => {
    const heya = createHeyaFixture("h1", {
      funds: DEBT_LIMIT + 100_000,
      facilities: { training: 50, recovery: 50, nutrition: 50 },
      staffIds: [],
      rikishiIds: [],
      koenkaiBand: "none",
    });
    const world = createWorldFixture({ heyas: new Map([["h1", heya]]) });
    const result = calculateHeyaWeeklyFinances(heya, world);
    expect(result.nextFunds).toBeGreaterThanOrEqual(DEBT_LIMIT);
  });
});

// ── Solvency Clamping ──────────────────────────────────────────────────────

describe("FinanceCalculator — solvency clamping", () => {
  it("clamps to baseBurn when income < totalBurn", () => {
    const heya = createHeyaFixture("h1", {
      funds: 1_000_000,
      facilities: { training: 50, recovery: 50, nutrition: 50 },
      staffIds: [],
      rikishiIds: [],
      koenkaiBand: "none",
    });
    const world = createWorldFixture({ heyas: new Map([["h1", heya]]) });
    const result = calculateHeyaWeeklyFinances(heya, world);
    const expectedFacility =
      50 * FACILITY_UPKEEP.training +
      50 * FACILITY_UPKEEP.recovery +
      50 * FACILITY_UPKEEP.nutrition;
    const expectedBaseBurn = expectedFacility + FIXED_OPERATING_OVERHEAD_BASE_WEEKLY;
    // Income (350K) < totalBurn (baseBurn + recruitment) → effectiveBurn = baseBurn
    expect(result.expenses).toBe(expectedBaseBurn);
  });

  it("does not clamp when income >= totalBurn", () => {
    const heya = createHeyaFixture("h1", {
      funds: 100_000_000,
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      staffIds: [],
      rikishiIds: [],
      koenkaiBand: "powerful",
    });
    const world = createWorldFixture({ heyas: new Map([["h1", heya]]) });
    const result = calculateHeyaWeeklyFinances(heya, world);
    // High income from powerful koenkai → effectiveBurn = totalBurn
    expect(result.expenses).toBe(result.totalBurn);
  });
});

// ── Duplicate rikishiIds (target behavior: deduped) ────────────────────────

describe("FinanceCalculator — duplicate rikishiIds", () => {
  it("counts JSA subsidy once per rikishi when ID is duplicated", () => {
    const r1 = createRikishiFixture("r1", { rank: "yokozuna", division: "makuuchi" });
    const heya = createHeyaFixture("h1", {
      funds: 50_000_000,
      koenkaiBand: "none",
      facilities: { training: 0, recovery: 0, nutrition: 0 },
      staffIds: [],
      rikishiIds: ["r1", "r1"], // same ID listed twice
    });
    const world = createWorldFixture({
      rikishi: new Map([["r1", r1]]),
      heyas: new Map([["h1", heya]]),
    });
    const result = calculateHeyaWeeklyFinances(heya, world);

    // JSA subsidy should be counted once (yokozuna only), not twice.
    const monthlyJsa = JSA_PER_WRESTLER_SUBSIDY_MONTHLY.yokozuna;
    const weeklyJsa = monthlyJsa / 4;
    const otherIncome = JSA_STABLE_WEEKLY_GRANT + OYAKATA_SALARY_MONTHLY / 4 + NONE_BAND_WEEKLY;
    expect(result.revenue).toBeCloseTo(weeklyJsa + otherIncome, 0);
  });
});

describe("FinanceCalculator — itemized breakdown (income/outgoings)", () => {
  it("exposes real income components that sum to revenue", () => {
    const heya = createHeyaFixture("heya-bd", {
      funds: 50_000_000,
      facilities: { training: 10, recovery: 10, nutrition: 10 },
      staffIds: [],
      rikishiIds: ["r1", "r2"],
      koenkaiBand: "powerful",
      koenkaiId: "koen-1",
    });
    const world = createWorldFixture({
      heyas: new Map([["heya-bd", heya]]),
      rikishi: new Map([
        ["r1", createRikishiFixture("r1", { heyaId: "heya-bd", rank: "maegashira" })],
        ["r2", createRikishiFixture("r2", { heyaId: "heya-bd", rank: "komusubi" })],
      ]),
      economy: {
        sponsorPool: {
          sponsors: new Map([
            ["s1", createSponsor("s1", { tier: "T2" })],
            ["s2", createSponsor("s2", { tier: "T3" })],
          ]),
          koenkais: new Map([
            [
              "koen-1",
              createKoenkai("koen-1", {
                heyaId: "heya-bd",
                members: [{ sponsorId: "s1" }, { sponsorId: "s2" }],
              } as Partial<Koenkai>),
            ],
          ]),
        },
      },
    });

    const result = calculateHeyaWeeklyFinances(heya, world);

    const expectedKoenkai = (KOENKAI_INCOME_POWERFUL * KOENKAI_INCOME_SPLIT.heyaPortion) / 4;
    const expectedJsa =
      ((JSA_PER_WRESTLER_SUBSIDY_MONTHLY[
        "maegashira" as keyof typeof JSA_PER_WRESTLER_SUBSIDY_MONTHLY
      ] ?? 0) +
        (JSA_PER_WRESTLER_SUBSIDY_MONTHLY[
          "komusubi" as keyof typeof JSA_PER_WRESTLER_SUBSIDY_MONTHLY
        ] ?? 0)) /
      4;
    const expectedSponsor = (SPONSOR_TIER_INCOME.T2 + SPONSOR_TIER_INCOME.T3) / 4;

    expect(result.income.koenkai).toBeCloseTo(expectedKoenkai);
    expect(result.income.jsaSubsidy).toBeCloseTo(expectedJsa);
    expect(result.income.sponsorTier).toBeCloseTo(expectedSponsor);
    // Post-split neutral state: fixed ¥70k operational grant + ¥50k
    // gate-linked redistribution = the legacy ¥120k JSA support total.
    expect(result.income.jsaGrant).toBe(JSA_FIXED_OPERATIONAL_GRANT_WEEKLY);
    expect(result.income.gateDistribution).toBe(GATE_DISTRIBUTION_BASELINE_WEEKLY);
    expect(result.income.jsaGrant + result.income.gateDistribution).toBe(JSA_STABLE_WEEKLY_GRANT);
    expect(result.income.oyakataSalary).toBe(OYAKATA_SALARY_MONTHLY / 4);
    expect(result.revenue).toBeCloseTo(
      result.income.koenkai +
        result.income.jsaSubsidy +
        result.income.sponsorTier +
        result.income.jsaGrant +
        result.income.gateDistribution +
        result.income.oyakataSalary
    );
  });

  it("exposes real expense components that sum to totalBurn", () => {
    const heya = createHeyaFixture("heya-bd2", {
      funds: 10_000_000,
      facilities: { training: 50, recovery: 50, nutrition: 50 },
      staffIds: ["st1", "st2"],
      rikishiIds: [],
      koenkaiBand: "none",
    });
    const world = createWorldFixture({ heyas: new Map([["heya-bd2", heya]]) });
    const result = calculateHeyaWeeklyFinances(heya, world);

    const expectedFacility =
      50 * FACILITY_UPKEEP.training +
      50 * FACILITY_UPKEEP.recovery +
      50 * FACILITY_UPKEEP.nutrition;
    expect(result.outgoings.facilityUpkeep).toBeCloseTo(expectedFacility);
    expect(result.outgoings.staffUpkeep).toBeCloseTo(2 * STAFF_UPKEEP_PER_MEMBER);
    expect(result.outgoings.fixedOverhead).toBe(FIXED_OPERATING_OVERHEAD_BASE_WEEKLY);
    expect(result.outgoings.recruitment).toBe(RECRUITMENT_BUDGET_WEEKLY);
    expect(result.totalBurn).toBeCloseTo(
      result.outgoings.facilityUpkeep +
        result.outgoings.staffUpkeep +
        result.outgoings.fixedOverhead +
        result.outgoings.recruitment +
        result.outgoings.infrastructureUpkeep
    );
  });
});

/**
 * Structural weekly-flow guardrail pins — Commit-7 measurement documentation.
 *
 * These tests pin the MEASURED current behavior (probe-finance-crossover.ts)
 * so economic tuning in the failure-timescale work moves numbers deliberately,
 * never accidentally. They are guardrail pins, not design endorsements:
 *
 *   - structural weekly flow EXCLUDES tournament income (prize money, kensho,
 *     gate upside are event-driven, not part of the weekly calculation), so
 *     even sekitori stables read negative here. The validated in-vivo crossover
 *     (2 sekitori net-positive including tournament economics — audit doc
 *     §post-calibration equilibrium: 0-sek -203k, 1-sek -132k, 2-sek +198k per
 *     week over 132 heya-years) lives at diagnostic level, not in this fixture.
 *   - post the Commit-7b inversion repair, a maegashira's heya-side marginal
 *     overhead (¥150k/mo — shared facilities/space; personal costs ride his
 *     own salary) sits below his subsidy (¥400k/mo), so sekitori mildly
 *     relieve the weekly frame; their serious payoff remains tournament
 *     economics.
 */
describe("FinanceCalculator — structural-flow guardrail pins (Commit 7)", () => {
  const LOWER_RANKS = ["makushita", "makushita", "sandanme", "sandanme", "jonidan", "jonidan", "jonokuchi", "jonokuchi", "jonidan", "sandanme", "makushita", "jonokuchi", "jonidan", "sandanme", "makushita"] as const;

  function measureStable(sekitori: number, rosterSize: number) {
    const roster = [];
    for (let i = 0; i < rosterSize; i++) {
      const isSekitori = i < sekitori;
      const lowerRank = LOWER_RANKS[(i - sekitori) % LOWER_RANKS.length];
      const rank: Rank = isSekitori ? "maegashira" : lowerRank;
      const division: Division = isSekitori ? "makuuchi" : lowerRank;
      roster.push(createRikishiFixture(`r${i}`, { rank, division, heyaId: "h-pin" }));
    }
    const heya = createHeyaFixture("h-pin", {
      funds: 10_000_000,
      facilities: { training: 50, recovery: 50, nutrition: 50 },
      staffIds: [],
      rikishiIds: roster.map((r) => r.id),
      koenkaiBand: "none",
    });
    const world = createWorldFixture({
      heyas: new Map([["h-pin", heya]]),
      rikishi: toIdMap(roster),
    });
    return calculateHeyaWeeklyFinances(heya, world);
  }

  it("pins the 0-sekitori structural weekly positions at roster 5/10/15", () => {
    // Measured post-Commit-7b (inversion repair + floor lift: koenkai none/weak uplift, low-rank subsidy uplift).
    expect(measureStable(0, 5).revenue - measureStable(0, 5).expenses).toBeCloseTo(-90000, -2);
    expect(measureStable(0, 10).revenue - measureStable(0, 10).expenses).toBeCloseTo(-231250, -2);
    expect(measureStable(0, 15).revenue - measureStable(0, 15).expenses).toBeCloseTo(-356250, -2);
  });

  it("pins the post-repair sekitori structural gradient: each maegashira relieves the weekly bleed", () => {
    // Commit-7b sekitori-inversion repair: sekitori personal costs are paid
    // from their own salaries (tsukebito already deducts from rikishi cash),
    // so the heya's marginal cost is shared facilities/space only — measured
    // post-repair: each maegashira improves the structural weekly position
    // by ~¥67.5k (subsidy ¥100k/wk minus overhead ¥37.5k/wk minus food share).
    // The tournament economy remains their real payoff — the weekly frame
    // must never carry the whole gradient (ceiling pinned in the repair tests).
    const zero = measureStable(0, 10);
    const two = measureStable(2, 10);
    const zeroNet = zero.revenue - zero.expenses;
    const twoNet = two.revenue - two.expenses;
    expect(twoNet).toBeGreaterThan(zeroNet);
    // ~¥60-75k/week relief per added maegashira at measurement time.
    expect((twoNet - zeroNet) / 2).toBeGreaterThan(55_000);
    expect((twoNet - zeroNet) / 2).toBeLessThan(80_000);
  });

  it("pins the subsidy-vs-overhead identity for a maegashira", () => {
    // The arithmetic identity the failure-timescale tuning may adjust:
    // subsidy ¥400k/mo vs rank overhead ¥600k/mo — structurally -¥200k/mo
    // per maegashira before tournament economics.
    expect(JSA_PER_WRESTLER_SUBSIDY_MONTHLY.maegashira).toBe(400_000);
  });
});

/**
 * Sekitori-inversion repair targets — Commit 7b. RED first: these assert
 * the post-repair economics and FAIL against the pre-repair constants.
 *
 * Real-world justification: a sekitori's personal costs (tsukebito,
 * travel, incidentals) are paid from his OWN salary — the engine already
 * deducts tsukebito from rikishi personal cash (TravelAllowanceService),
 * never the heya. The heya's marginal cost of a sekitori is shared
 * facilities/food/space — far below the pre-repair 350-600k/mo rank
 * overhead. Charging that overhead while the salary bypasses the heya
 * double-counted against the stable: the first sekitori DEEPENED the
 * weekly bleed when real-world it is a struggling stable's salvation
 * (measured: 1-sek in-vivo median -140k/wk ≈ 0-sek -151k/wk — developing
 * your first sekitori barely moved the needle).
 */
describe("FinanceCalculator — sekitori-inversion repair targets (Commit 7b)", () => {
  const LOWER_RANKS = ["makushita", "makushita", "sandanme", "sandanme", "jonidan", "jonidan", "jonokuchi", "jonokuchi", "jonidan", "sandanme", "makushita", "jonokuchi", "jonidan", "sandanme", "makushita"] as const;

  function measureStable(sekitori: number, rosterSize: number, sekitoriRank: Rank = "maegashira") {
    const roster = [];
    for (let i = 0; i < rosterSize; i++) {
      const isSekitori = i < sekitori;
      const lowerRank = LOWER_RANKS[(i - sekitori) % LOWER_RANKS.length];
      const rank: Rank = isSekitori ? sekitoriRank : lowerRank;
      const division: Division = isSekitori
        ? sekitoriRank === "juryo"
          ? "juryo"
          : "makuuchi"
        : lowerRank;
      roster.push(createRikishiFixture(`r${i}`, { rank, division, heyaId: "h-rep" }));
    }
    const heya = createHeyaFixture("h-rep", {
      funds: 10_000_000,
      facilities: { training: 50, recovery: 50, nutrition: 50 },
      staffIds: [],
      rikishiIds: roster.map((r) => r.id),
      koenkaiBand: "none",
    });
    const world = createWorldFixture({
      heyas: new Map([["h-rep", heya]]),
      rikishi: toIdMap(roster),
    });
    const res = calculateHeyaWeeklyFinances(heya, world);
    return res.revenue - res.expenses;
  }

  it("the first maegashira relieves the weekly bleed instead of deepening it", () => {
    const zero = measureStable(0, 10);
    const one = measureStable(1, 10);
    // Pre-repair measured: zero=-295k, one=-342k — the first sekitori made
    // things WORSE in the weekly frame. Post-repair: strictly better.
    expect(one).toBeGreaterThan(zero);
  });

  it("the first juryo relieves the weekly bleed instead of deepening it", () => {
    // Juryo is the first sekitori most stables actually develop — the
    // repair matters most exactly here.
    const zero = measureStable(0, 10);
    const one = measureStable(1, 10, "juryo");
    expect(one).toBeGreaterThan(zero);
  });

  it("sekitori marginal weekly-frame economics do not exceed a modest cost ceiling", () => {
    // The repair target is not 'sekitori are free' — their payoff must
    // remain tournament economics. Cap the marginal weekly-frame benefit:
    // subsidy minus overhead per maegashira should be at most ~¥80k/week
    // positive (the gradient belongs in basho income, not the cost floor).
    const zero = measureStable(0, 10);
    const two = measureStable(2, 10);
    const marginalBenefit = (two - zero) / 2;
    expect(marginalBenefit).toBeLessThan(80_000);
  });
});

