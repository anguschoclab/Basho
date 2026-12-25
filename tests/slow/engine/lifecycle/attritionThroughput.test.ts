import { describe, it, expect, beforeAll } from "vitest";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { BardEngine } from "@/engine/bard/BardEngine";
import { advanceDaysFaithful } from "../../../../scripts/lib/faithfulAdvance";
import type { WorldState } from "@/engine/types/world";

/**
 * Population-metabolism throughput — the Commit-7 characterization gate.
 *
 * MEASURED HISTORY: pre-W5 the league metabolized at ~3.8-4.6%/yr against
 * real-world ~15% — the year-1 intake flood never drained and population
 * parked ~26% above the demographic floor. W5.1 repaired the cadence
 * architecture (uniform 6/yr basho-end evaluation + correct per-evaluation
 * conversion), lifting realized throughput to ~11.9%/yr measured
 * (probe-attrition-decomposition, seed alpha). W5.2 calibrates per-channel
 * hazards to the real-world-shaped target texture documented in
 * docs/audit/d24-attrition-decomposition.md §3.
 *
 * The band below is the W5.2 calibration gate: tightened around the ~15%
 * real-world target with honest tolerance for seed variance — wide enough
 * that Monte Carlo noise doesn't flake, narrow enough that the youth-only
 * distortion or a senior-pipeline collapse cannot pass. Texture pins follow
 * the aggregate band: calibration is about channel allocation, not just level.
 *
 * Slow tier per the fast-by-default philosophy: multi-year simulation does
 * not belong in the unit suite. Harness note: advanceDaysFaithful reproduces
 * player-experienced semantics exactly (full daily micro + canonical basho
 * conclusion); advanceDaysFast-autonomous is a broken harness for multi-basho
 * spans (V18-B03) and must not be used here.
 */
describe("attrition throughput (multi-year faithful sim)", () => {
  const YEARS = 4;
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

  it("post-transient annual attrition is within the real-world-shaped band", () => {
    // W5.2 window correction: years 1-2 are still inside the genesis-transient
    // (measured in probe-attrition-decomposition: year-1 retirements skew 70%+
    // youth-band as the intake-heavy genesis cohort churns; the retirement
    // age-structure doesn't stabilize until y4+). Measure the y2→4 window —
    // still young-frame but past the worst transient distortion. Final
    // mature-frame verification lives in the W5.2/W5.3 long-horizon probes.
    const retirementsWindow =
      yearSnapshots[YEARS - 1].historicalCount - yearSnapshots[1].historicalCount;
    const windowYears = YEARS - 2;
    const meanActive =
      yearSnapshots.slice(2).reduce((s, y) => s + y.active, 0) / windowYears;
    const annualRate = retirementsWindow / windowYears / meanActive;

    // Diagnostic output — visible in slow logs, aids future tuning.
    console.log(
      `attrition throughput: ${retirementsWindow} retirements over ${windowYears}y, ` +
        `mean active ${meanActive.toFixed(0)}, annual rate ${(annualRate * 100).toFixed(1)}%`
    );
    for (const s of yearSnapshots) {
      console.log(`  y${s.year}: active=${s.active} cumulativeRetirements=${s.historicalCount}`);
    }

    // W5.2 calibration gate — tightened around the real-world ~15% target.
    // The band is wide enough that neither the pre-W5 half-rate metabolism
    // (<8% measured) nor a population-collapsing overshoot can pass, and
    // narrow enough to force per-channel calibration rather than the
    // youth-channel-only distortion. Final band edges are validated against
    // measured multi-seed variance in the W5.2 iteration log
    // (docs/audit/d24-attrition-decomposition.md) — adjust only with evidence.
    expect(annualRate).toBeGreaterThanOrEqual(0.115);
    expect(annualRate).toBeLessThanOrEqual(0.185);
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
