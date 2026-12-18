import { describe, it, expect, beforeAll } from "vitest";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { BardEngine } from "@/engine/bard/BardEngine";
import { advanceDaysFaithful } from "../../../../scripts/lib/faithfulAdvance";
import type { WorldState } from "@/engine/types/world";

/**
 * Population-metabolism throughput — the Commit-7 characterization gate.
 *
 * MEASURED BASELINE (probe-attrition-funnel / probe-population-reconciliation,
 * faithful harness, seed-dependent): ~26 retirements/year in a ~680-man
 * active population ≈ 3.8-4.6% annual turnover. Real-world sumo retires
 * ~100/year in a ~650-man population ≈ 15%. The game's metabolism runs at
 * roughly one third of realistic throughput, which is why the year-1 intake
 * flood (+100 over target) never drains and the population parks ~26% above
 * the demographic floor permanently.
 *
 * This test is RED until the lifecycle calibration lands: it characterizes
 * the post-transient annual attrition share over a multi-year faithful
 * advance and asserts the real-world-shaped band. The band is generous —
 * 7% floor (roughly half the real rate, far above the measured 4%) and a
 * 20% ceiling so the correction cannot overshoot into population collapse.
 *
 * Slow tier per the fast-by-default philosophy: multi-year simulation does
 * not belong in the unit suite. Harness note: advanceDaysFaithful reproduces
 * player-experienced semantics exactly (full daily micro + canonical basho
 * conclusion); advanceDaysFast-autonomous is a broken harness for multi-basho
 * spans (V18-B03) and must not be used here.
 */
describe("attrition throughput (multi-year faithful sim)", () => {
  const YEARS = 3;
  let world: WorldState;
  let yearSnapshots: { year: number; active: number; historicalCount: number }[];

  beforeAll(async () => {
    // BardEngine domains must preload or narrative producers warn-storm.
    await BardEngine.loadDomains();
    let w = generateInitialWorld("attrition-throughput-seed");
    yearSnapshots = [];
    const startHistorical = countHistorical(w);
    for (let y = 0; y < YEARS; y++) {
      w = advanceDaysFaithful(w, 365);
      yearSnapshots.push({
        year: w.year,
        active: w.activeRikishiIds.size,
        historicalCount: countHistorical(w) - startHistorical,
      });
    }
    world = w;
  }, 600_000);

  function countHistorical(w: WorldState): number {
    return w.historicalRikishi?.size ?? 0;
  }

  it("post-transient annual attrition is within the real-world-shaped band (7%-20% of actives)", () => {
    // Years 1+ are post-transient-ish: the year-1 intake flood distorts
    // population level but not the retirement-rate structure; measure
    // retirements accrued between year-end snapshots 1→3 against the mean
    // active population.
    const retirementsWindow =
      yearSnapshots[YEARS - 1].historicalCount - yearSnapshots[0].historicalCount;
    const windowYears = YEARS - 1;
    const meanActive =
      yearSnapshots.slice(1).reduce((s, y) => s + y.active, 0) / windowYears;
    const annualRate = retirementsWindow / windowYears / meanActive;

    // Diagnostic output — visible in slow logs, aids future tuning.
    console.log(
      `attrition throughput: ${retirementsWindow} retirements over ${windowYears}y, ` +
        `mean active ${meanActive.toFixed(0)}, annual rate ${(annualRate * 100).toFixed(1)}%`
    );
    for (const s of yearSnapshots) {
      console.log(`  y${s.year}: active=${s.active} cumulativeRetirements=${s.historicalCount}`);
    }

    expect(annualRate).toBeGreaterThanOrEqual(0.07);
    expect(annualRate).toBeLessThanOrEqual(0.2);
  });

  it("youth attrition plus stagnation dominate the retirement composition", () => {
    const reasons: Record<string, number> = {};
    let total = 0;
    for (const [, h] of world.historicalRikishi ?? new Map()) {
      const reason = (h as { retirementReason?: string }).retirementReason ?? "unknown";
      reasons[reason] = (reasons[reason] ?? 0) + 1;
      total++;
    }
    const youth = reasons["Left the sport (youth attrition)"] ?? 0;
    const stagnation = reasons["Lower-Division Stagnation"] ?? 0;
    const hardship = reasons["Financial Hardship"] ?? 0;
    console.log(
      `composition: total=${total} youth=${youth} stagnation=${stagnation} hardship=${hardship} ` +
        JSON.stringify(reasons)
    );
    // The mass churn channels should dominate: real sumo's retirements are
    // overwhelmingly young un-salaried men walking away. Financial hardship
    // must not be the churn engine (it was the accidental pre-fix driver).
    expect(youth + stagnation).toBeGreaterThan(hardship);
  });
});
