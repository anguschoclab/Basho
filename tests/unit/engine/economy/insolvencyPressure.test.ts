import { describe, it, expect } from "vitest";
import { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
import { processHeyaEconomics } from "@/engine/tick/phases/monthly/economics/salaries";
import { createImpactBuilder } from "@/engine/core/ImpactBuilder";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import {
  LOAN_ISSUANCE_THRESHOLD,
  SEKITORI_OVERHEAD_MONTHLY,
  NON_SEKITORI_OVERHEAD_MONTHLY,
  FIXED_OPERATING_OVERHEAD_BASE_WEEKLY,
} from "@/constants/engine/economic";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import { toIdMap } from "@/engine/utils/index";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import type { HeyaUpdates } from "@/engine/tick/phases/monthly/types";

/**
 * Simulate advancing a heya through N months, applying weekly finances (4 weeks/month)
 * and monthly overhead. Returns the funds trajectory.
 */
function simulateMonths(initialHeya: Heya, initialWorld: WorldState, months: number): number[] {
  let heya = { ...initialHeya };
  let world = { ...initialWorld, heyas: new Map([[heya.id, heya]]) };
  const trajectory: number[] = [heya.funds];

  for (let m = 0; m < months; m++) {
    // 4 weekly ticks
    for (let w = 0; w < 4; w++) {
      const result = calculateHeyaWeeklyFinances(heya, world);
      heya = { ...heya, funds: result.nextFunds };
      world = { ...world, heyas: new Map([[heya.id, heya]]) };
    }

    // Monthly overhead
    const builder = createImpactBuilder("test-monthly");
    const heyaUpdates: HeyaUpdates = {};
    processHeyaEconomics(world, heya, world.rikishi, heyaUpdates, builder);
    builder.updateHeya(heya.id, heyaUpdates);
    const impact = builder.build();
    world = resolveImpacts(world, [impact]);
    heya = world.heyas.get(heya.id)!;

    trajectory.push(heya.funds);
  }

  return trajectory;
}

describe("Insolvency pressure and wealth stratification", () => {
  it("weak heya bleeds slowly — negative within a year, but not terminal", () => {
    // Weak heya: no koenkai, no sponsors, roster-heavy with non-sekitori
    const rikishi = [
      createRikishiFixture("w-r1", { rank: "makushita", division: "makushita", heyaId: "heya-weak" }),
      createRikishiFixture("w-r2", { rank: "makushita", division: "makushita", heyaId: "heya-weak" }),
      createRikishiFixture("w-r3", { rank: "sandanme", division: "sandanme", heyaId: "heya-weak" }),
      createRikishiFixture("w-r4", { rank: "sandanme", division: "sandanme", heyaId: "heya-weak" }),
      createRikishiFixture("w-r5", { rank: "jonidan", division: "jonidan", heyaId: "heya-weak" }),
    ];
    const rikishiMap = toIdMap(rikishi);

    const weakHeya = createHeyaFixture("heya-weak", {
      funds: 0,
      rikishiIds: rikishi.map((r) => r.id),
      koenkaiBand: "none",
      facilities: { training: 30, recovery: 30, nutrition: 30 },
      staffIds: [],
    });

    const world = createWorldFixture({
      heyas: new Map([["heya-weak", weakHeya]]),
      rikishi: rikishiMap,
    });

    const trajectory = simulateMonths(weakHeya, world, 12);

    // Funds should trend downward (not monotonically, but overall) — the
    // pressure is real: a static all-lower-division roster cannot pay for itself.
    expect(trajectory[trajectory.length - 1]).toBeLessThan(trajectory[0]);

    // …and the heya does go negative inside the first year.
    const minFunds = Math.min(...trajectory);
    expect(minFunds).toBeLessThan(0);

    // But the bleed is slow, not terminal: the viability floor means a weak
    // stable is NOT forced into loan-bailout territory within its first year.
    // (The old economy cratered past -5M in months — structural insolvency
    // that no development strategy could outrun.)
    expect(minFunds).toBeGreaterThan(LOAN_ISSUANCE_THRESHOLD);
  });

  it("strong heya with powerful koenkai and T4/T5 sponsors stays solvent", () => {
    // Strong heya: powerful koenkai, high-tier sponsors, sekitori roster
    const rikishi = [
      createRikishiFixture("s-r1", { rank: "yokozuna", division: "makuuchi", heyaId: "heya-strong" }),
      createRikishiFixture("s-r2", { rank: "ozeki", division: "makuuchi", heyaId: "heya-strong" }),
      createRikishiFixture("s-r3", { rank: "maegashira", division: "makuuchi", heyaId: "heya-strong" }),
      createRikishiFixture("s-r4", { rank: "makushita", division: "makushita", heyaId: "heya-strong" }),
    ];
    const rikishiMap = toIdMap(rikishi);

    const strongHeya = createHeyaFixture("heya-strong", {
      funds: 50_000_000,
      rikishiIds: rikishi.map((r) => r.id),
      koenkaiBand: "powerful",
      koenkaiId: "koenkai-heya-strong",
      facilities: { training: 70, recovery: 70, nutrition: 70 },
      staffIds: [],
    });

    // Set up sponsor pool with T4/T5 sponsors for the strong heya
    const sponsors = new Map();
    const koenkaiMembers: import("@/engine/types/sponsors").SponsorRelationship[] = [];
    for (let i = 0; i < 5; i++) {
      const sid = `sponsor-${i}`;
      const tier = i < 2 ? "T5" : "T4";
      sponsors.set(sid, {
        sponsorId: sid,
        displayName: `Sponsor ${i}`,
        tier,
        active: true,
        prestigeAffinity: 80,
        loyalty: 90,
        scandalTolerance: 50,
        riskAppetite: 60,
        visibilityPreference: 1,
        satisfaction: 80,
        createdAtTick: 0,
        lastSeenTick: 0,
        relationships: [],
        category: "national_brand",
        originRegionId: "r1",
        industryTag: "tech",
        toneTag: "modern",
      });
      koenkaiMembers.push({
        relId: `rel-${i}`,
        sponsorId: sid,
        targetType: "heya",
        targetId: "heya-strong",
        role: i === 0 ? "koenkai_pillar" : "koenkai_member",
        strength: 4,
        startedAtTick: 0,
      });
    }

    const koenkais = new Map([
      [
        "koenkai-heya-strong",
        {
          koenkaiId: "koenkai-heya-strong",
          heyaId: "heya-strong",
          strengthBand: "powerful" as const,
          members: koenkaiMembers,
          createdAtTick: 0,
          lastChangedTick: 0,
        },
      ],
    ]);

    const world = createWorldFixture({
      heyas: new Map([["heya-strong", strongHeya]]),
      rikishi: rikishiMap,
      economy: { sponsorPool: { sponsors, koenkais } },
    });

    const trajectory = simulateMonths(strongHeya, world, 12);

    // Strong heya should stay solvent — never cross LOAN_ISSUANCE_THRESHOLD
    const minFunds = Math.min(...trajectory);
    expect(minFunds).toBeGreaterThan(LOAN_ISSUANCE_THRESHOLD);
  });

  it("overhead constants are meaningful sinks (not trivially small)", () => {
    // Verify the overhead is large enough to matter relative to income
    const weeklyIncomeWeak = 50_000; // JSA grant only
    const weeklyFixedOverhead = FIXED_OPERATING_OVERHEAD_BASE_WEEKLY;
    expect(weeklyFixedOverhead).toBeGreaterThan(weeklyIncomeWeak);

    // Monthly overhead for a single yokozuna should be significant
    expect(SEKITORI_OVERHEAD_MONTHLY.yokozuna).toBeGreaterThan(1_000_000);
    expect(NON_SEKITORI_OVERHEAD_MONTHLY).toBeGreaterThan(10_000);
  });
});
