import { describe, it, expect } from "vitest";
import { checkRetirement } from "@/engine/lifecycle/retirementCheck";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";

/**
 * Retirement hazard cadence — the behavioral signature of independent
 * per-evaluation draws.
 *
 * MEASURED MECHANISM (probe-attrition-funnel / Commit-7 measurement):
 * checkRetirement seeded its rng as `retirement::{rikishiId}::{year}` —
 * keyed by year only. The weekly evaluation cadence in processAllRetirements
 * was therefore illusory: every evaluation within a calendar year drew the
 * identical stream, so each rikishi got ONE effective Bernoulli draw per
 * year — a fixed annual lottery rather than a hazard process (measured:
 * ~4%/yr turnover vs real-world ~15%). The fixed-lottery pathology cuts
 * both ways: a small-draw rikishi retired the first week any gate opened;
 * a large-draw rikishi could never retire that year regardless of how much
 * failure accumulated.
 *
 * The correct mechanism: each evaluation draws independently (seed salted
 * by evaluation moment), with probability constants interpreted as ANNUAL
 * hazards and converted per-evaluation — preserving the calibrated annual
 * rates while making hazard accumulate with exposure.
 *
 * These tests pin the mechanism WITHOUT mocking the rng module — the
 * mocked-rng criteria coverage lives in checkRetirement.test.ts.
 */
describe("retirement hazard cadence (unmocked rng)", () => {
  /**
   * A healthy 43-year-old maegashira: annual natural-curve hazard
   * (43-34)*0.1 = 0.9 — high but short of certainty. Per-evaluation
   * conversion (basho-end cadence, 6/yr post-W5.1) yields ~32%/eval, so
   * across a sweep of independent evaluations the verdicts are a MIXTURE.
   * Pre-salt-fix (year-keyed draw): the single annual draw either fell
   * under 0.9 — firing EVERY evaluation — or over it — firing NONE.
   * All-or-nothing blocks are the pre-salt-fix signature.
   */
  function veteran43(id: string) {
    return createRikishiFixture(id, {
      birthYear: 1983, // age 43 in evaluation year 2026
      rank: "maegashira",
      division: "makuuchi",
      stats: {
        power: 60,
        technique: 60,
        speed: 60,
        stamina: 60,
        mental: 60,
        adaptability: 60,
        balance: 60,
        aggression: 60,
        weight: 150,
        experience: 80,
      },
    });
  }

  it("independent evaluations of the same fixture are not a uniform all-or-nothing block", () => {
    const rikishiIds = ["cadence-a", "cadence-b", "cadence-c", "cadence-d", "cadence-e", "cadence-f"];
    let sawIntermediate = false;
    let sawAnyFire = false;
    for (const id of rikishiIds) {
      const r = veteran43(id);
      let fired = 0;
      const EVALS = 24;
      for (let week = 1; week <= EVALS; week++) {
        const verdict = checkRetirement(r, 2026, "cadence-seed", week);
        if (verdict !== null) fired++;
      }
      if (fired > 0) sawAnyFire = true;
      if (fired > 0 && fired < EVALS) sawIntermediate = true;
    }
    // Mechanism signature: at least one fixture rikishi shows a strictly
    // intermediate firing count — impossible under all-or-nothing draws.
    expect(sawIntermediate).toBe(true);
    // Sanity: the hazard is real, not vacuous — somebody fires at all.
    expect(sawAnyFire).toBe(true);
  });

  it("the same rikishi evaluated twice in the same evaluation moment is deterministic", () => {
    const r = veteran43("cadence-det");
    const a = checkRetirement(r, 2026, "cadence-seed", 7);
    const b = checkRetirement(r, 2026, "cadence-seed", 7);
    expect(a).toBe(b);
  });
});
