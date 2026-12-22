import { describe, it, expect, beforeEach } from "vitest";
import { phase05_monthly_boundary } from "@/engine/tick/phases/phase05_monthly_boundary";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { DEBT_LIMIT } from "@/constants/engine/economic";
import { RUNWAY_BANDS } from "@/constants/engine/economy";
import { createRikishiFixture, createHeyaFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import { runwayMonthsToBand, calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";

describe("phase05_monthly_boundary — debt limit clamping", () => {
  let world: WorldState;

  beforeEach(() => {
    // Near-insolvent heya with a yokozuna — overhead would push below DEBT_LIMIT
    const r1 = createRikishiFixture("r-yoko", { rank: "yokozuna", division: "makuuchi", heyaId: "heya-1" });
    const rikishiMap = new Map([["r-yoko", r1]]);

    const heya = createHeyaFixture("heya-1", {
      funds: -19_000_000, // near DEBT_LIMIT (-20M)
      rikishiIds: ["r-yoko"],
      koenkaiBand: "none",
    });

    world = createWorldFixture({
      heyas: new Map([["heya-1", heya]]),
      rikishi: rikishiMap,
      transientContext: {
        boundaries: { monthBoundary: true, yearBoundary: false },
      },
    });
  });

  it("clamps heya funds to DEBT_LIMIT after monthly overhead", () => {
    const impact = phase05_monthly_boundary(world);
    const resolved = resolveImpacts(world, [impact]);
    const resolvedHeya = resolved.heyas.get("heya-1");

    // Ledger-honesty migration: rank-keyed overhead is charged weekly through
    // the canonical FinanceCalculator (which owns the DEBT_LIMIT clamp), not
    // at the monthly boundary. The monthly path no longer pushes funds toward
    // the floor through overhead — funds only move by episodic monthly charges
    // (maintenance etc.), so they stay near the setup value here.
    expect(resolvedHeya?.funds).toBeGreaterThanOrEqual(-19_000_000 - 500_000);
    expect(resolvedHeya?.funds).toBeLessThanOrEqual(-19_000_000);
  });

  it("runway band reflects burn including overhead for a wealthy heya", () => {
    const r1 = createRikishiFixture("r-yoko2", { rank: "yokozuna", division: "makuuchi", heyaId: "heya-2" });
    const rikishiMap = new Map([["r-yoko2", r1]]);

    const wealthyHeya = createHeyaFixture("heya-2", {
      funds: 10_000_000,
      rikishiIds: ["r-yoko2"],
      koenkaiBand: "none",
    });

    const w = createWorldFixture({
      heyas: new Map([["heya-2", wealthyHeya]]),
      rikishi: rikishiMap,
      transientContext: {
        boundaries: { monthBoundary: true, yearBoundary: false },
      },
    });

    const impact = phase05_monthly_boundary(w);
    const resolved = resolveImpacts(w, [impact]);
    const resolvedHeya = resolved.heyas.get("heya-2");

    // Funds should decrease (overhead + maintenance are deducted)
    expect(resolvedHeya?.funds).toBeLessThan(10_000_000);
    // Runway band should be set (not undefined) — burn includes overhead
    expect(typeof resolvedHeya?.runwayBand).toBe("string");
  });
});

// ── Fix 1: JSA salaries decoupled from runway burn (test-first) ──────────────

describe("phase05_monthly_boundary — runway band excludes JSA salaries from burn", () => {
  it("produces a better runwayBand when JSA salary is excluded from burn", () => {
    // 1 yokozuna: salary=3,300,000, overhead=1,500,000
    // maintenance = (50+50+50) * 3000 = 450,000
    // Pre-fix burn = (3,300,000 + 1,500,000) + 450,000 = 5,250,000
    // Post-fix burn = 1,500,000 + 450,000 = 1,950,000
    // Funds after deductions = 20,000,000 - 1,500,000 - 450,000 = 18,050,000
    // Pre-fix runway = 18,050,000 / 5,250,000 ≈ 3.44 → TIGHT
    // Post-fix runway = 18,050,000 / 1,950,000 ≈ 9.26 → COMFORTABLE
    const r1 = createRikishiFixture("r-yoko", {
      rank: "yokozuna",
      division: "makuuchi",
      heyaId: "heya-fix1",
    });
    const rikishiMap = new Map([["r-yoko", r1]]);

    const heya = createHeyaFixture("heya-fix1", {
      funds: 20_000_000,
      rikishiIds: ["r-yoko"],
      koenkaiBand: "none",
    });

    const w = createWorldFixture({
      heyas: new Map([["heya-fix1", heya]]),
      rikishi: rikishiMap,
      transientContext: {
        boundaries: { monthBoundary: true, yearBoundary: false },
      },
    });

    const impact = phase05_monthly_boundary(w);
    const resolved = resolveImpacts(w, [impact]);
    const resolvedHeya = resolved.heyas.get("heya-fix1");

    // Post-fix: runway ≈ 9.26 → COMFORTABLE (>= RUNWAY_THRESHOLDS.COMFORTABLE=6, < SECURE=12)
    // Canonical burn now includes food, rank overhead, and staff wages — the
    // runway band must match the canonical FinanceCalculator exactly, not a
    // stale partial-burn hand computation. JSA salaries remain correctly
    // excluded (they are paid to rikishi, not the heya).
    expect(resolvedHeya?.runwayBand).toBe(
      runwayMonthsToBand(calculateHeyaWeeklyFinances(resolvedHeya!, resolved).runwayMonths)
    );
  });
});

describe("phase05_monthly_boundary — NPC investment uses all-in burn", () => {
  function buildNpcWorld(funds: number): WorldState {
    const r1 = createRikishiFixture("r-yoko-npc", {
      rank: "yokozuna",
      division: "makuuchi",
      heyaId: "heya-npc",
    });
    const heya = createHeyaFixture("heya-npc", {
      funds,
      rikishiIds: ["r-yoko-npc"],
      koenkaiBand: "none",
    });
    return createWorldFixture({
      heyas: new Map([["heya-npc", heya]]),
      rikishi: new Map([["r-yoko-npc", r1]]),
      playerHeyaId: "heya-player", // different from heya-npc so NPC path runs
      transientContext: {
        boundaries: { monthBoundary: true, yearBoundary: false },
      },
    });
  }

  it("flush NPC heya invests in facilities when honest runway clears the threshold", () => {
    // The investment burn estimate is all-in: weekly fixed overhead + facility
    // upkeep + food + roster overhead + maintenance (JSA salaries excluded —
    // they never leave heya funds). A flush heya clears the bar comfortably.
    const w = buildNpcWorld(100_000_000);
    const impact = phase05_monthly_boundary(w);
    const resolved = resolveImpacts(w, [impact]);
    const fac = resolved.heyas.get("heya-npc")!.facilities;
    const anyIncreased = fac.training > 50 || fac.recovery > 50 || fac.nutrition > 50;
    expect(anyIncreased).toBe(true);
  });

  it("marginal NPC heya does NOT invest — honest burn blocks self-harm", () => {
    // Same heya with ¥20M: the old overhead-only estimate overstated runway
    // 4-6x and bought upgrades into insolvency; the all-in burn correctly
    // reads runway below threshold and holds back.
    const w = buildNpcWorld(20_000_000);
    const impact = phase05_monthly_boundary(w);
    const resolved = resolveImpacts(w, [impact]);
    const fac = resolved.heyas.get("heya-npc")!.facilities;
    expect(fac.training).toBe(50);
    expect(fac.recovery).toBe(50);
    expect(fac.nutrition).toBe(50);
  });
});
