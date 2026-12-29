/**
 * L8 red-gate — failure-mode episode classification (canon §15).
 *
 * Canon §15: failure modes are texture, not bugs — overreaction to noise,
 * stagnation under changing meta, foreign-slot deadlock, financial ruin via
 * delayed austerity. The L8 contract: texture is acceptable when BOUNDED
 * (single-heya episode duration < 4 consecutive years) — unbounded episodes
 * are defects. This module operationalizes the four modes from per-heya-year
 * measurement records and computes episode runs.
 *
 * Exact operational definitions (binding for the probe):
 *  - overreaction year: 3+ plan starts in one year — mean commitment must
 *    be < ~17 weeks, noise-driven churn rather than hysteresis-respecting
 *    replanning.
 *  - stagnation year: zero plan starts AND zero material executions AND the
 *    heya was in distress less than half the year (distress-driven quietness
 *    is triage, not stagnation).
 *  - foreign deadlock year: the oyakata's foreignSlotAggression trait is
 *    ≥ 0.5 (posture wants the slot filled), the slot stayed empty at every
 *    census, AND the roster ended the year below the archetype target floor.
 *  - delayed austerity year: the heya was runway-distressed at least half
 *    the year's censuses AND took zero austerity actions (no consolidation
 *    plan, rescue, prepayment, or release-for-cost).
 *
 * Episode semantics: maximal runs of CONSECUTIVE years flagged per mode per
 * heya. A run ends when the heya disappears (closure/merger censors the
 * texture — a dead heya cannot be unboundedly stuck). Runs of length ≥
 * EPISODE_UNBOUNDED_YEARS are defects.
 */

import { describe, expect, it } from "vitest";
import {
  analyzeFailureModes,
  classifyHeyaYear,
  EPISODE_UNBOUNDED_YEARS,
  OVERREACTION_PLAN_STARTS_PER_YEAR,
  FOREIGN_DEADLOCK_TRAIT_FLOOR,
  DISTRESS_SHARE_THRESHOLD,
  type HeyaYearRecord,
} from "../../../scripts/sim/lib/failureModes";

function rec(partial: Partial<HeyaYearRecord> & { heyaId: string; year: number }): HeyaYearRecord {
  return {
    planStarts: 0,
    distinctPlanFamilies: 0,
    materialExecutions: 2,
    distressShare: 0,
    foreignSlotAggression: 0.2,
    foreignSlotEmptyAtAllCensuses: false,
    rosterBelowTargetFloor: false,
    austerityActions: 0,
    ...partial,
  };
}

describe("classifyHeyaYear — exact operational definitions", () => {
  it("overreaction requires BOTH start volume and family diversity", () => {
    // at threshold with full family diversity — noise-driven flip-flopping
    expect(
      classifyHeyaYear(
        rec({ heyaId: "h1", year: 2030, planStarts: OVERREACTION_PLAN_STARTS_PER_YEAR, distinctPlanFamilies: OVERREACTION_PLAN_STARTS_PER_YEAR })
      ).overreaction
    ).toBe(true);
    // same volume but ONE family — coherent short-horizon cycling, not noise
    expect(
      classifyHeyaYear(
        rec({ heyaId: "h1", year: 2030, planStarts: 5, distinctPlanFamilies: 1 })
      ).overreaction
    ).toBe(false);
    // diverse but below the volume threshold
    expect(
      classifyHeyaYear(
        rec({ heyaId: "h1", year: 2030, planStarts: OVERREACTION_PLAN_STARTS_PER_YEAR - 1, distinctPlanFamilies: 2 })
      ).overreaction
    ).toBe(false);
  });

  it("stagnation requires quiet planning AND quiet execution AND non-distress", () => {
    // fully quiet, healthy — stagnant
    expect(
      classifyHeyaYear(rec({ heyaId: "h1", year: 2030, planStarts: 0, materialExecutions: 0 })).stagnation
    ).toBe(true);
    // a plan start breaks stagnation
    expect(
      classifyHeyaYear(rec({ heyaId: "h1", year: 2030, planStarts: 1, materialExecutions: 0 })).stagnation
    ).toBe(false);
    // material execution breaks stagnation
    expect(
      classifyHeyaYear(rec({ heyaId: "h1", year: 2030, planStarts: 0, materialExecutions: 1 })).stagnation
    ).toBe(false);
    // distress-quietness is triage, not stagnation
    expect(
      classifyHeyaYear(
        rec({ heyaId: "h1", year: 2030, planStarts: 0, materialExecutions: 0, distressShare: DISTRESS_SHARE_THRESHOLD })
      ).stagnation
    ).toBe(false);
  });

  it("foreign deadlock requires wanting posture, empty slot, and shallow roster", () => {
    const base = {
      heyaId: "h1",
      year: 2030,
      foreignSlotAggression: FOREIGN_DEADLOCK_TRAIT_FLOOR,
      foreignSlotEmptyAtAllCensuses: true,
      rosterBelowTargetFloor: true,
    };
    expect(classifyHeyaYear(rec(base)).foreignDeadlock).toBe(true);
    // posture-averse oyakata leaving the slot empty is correct posture, not deadlock
    expect(
      classifyHeyaYear(rec({ ...base, foreignSlotAggression: FOREIGN_DEADLOCK_TRAIT_FLOOR - 0.01 })).foreignDeadlock
    ).toBe(false);
    // filled slot cannot deadlock
    expect(classifyHeyaYear(rec({ ...base, foreignSlotEmptyAtAllCensuses: false })).foreignDeadlock).toBe(false);
    // full roster means no pressure to fill the slot
    expect(classifyHeyaYear(rec({ ...base, rosterBelowTargetFloor: false })).foreignDeadlock).toBe(false);
  });

  it("delayed austerity requires sustained distress with zero austerity response", () => {
    expect(
      classifyHeyaYear(
        rec({ heyaId: "h1", year: 2030, distressShare: DISTRESS_SHARE_THRESHOLD, austerityActions: 0 })
      ).delayedAusterity
    ).toBe(true);
    expect(
      classifyHeyaYear(
        rec({ heyaId: "h1", year: 2030, distressShare: DISTRESS_SHARE_THRESHOLD - 0.01, austerityActions: 0 })
      ).delayedAusterity
    ).toBe(false);
    // any austerity action — even one — is a response, not a delay
    expect(
      classifyHeyaYear(
        rec({ heyaId: "h1", year: 2030, distressShare: 1, austerityActions: 1 })
      ).delayedAusterity
    ).toBe(false);
  });
});

describe("analyzeFailureModes — episode runs and boundedness", () => {
  it("consecutive flagged years accumulate into one episode; gaps split runs", () => {
    const records = [
      rec({ heyaId: "h1", year: 2030, planStarts: 4, distinctPlanFamilies: 4 }),
      rec({ heyaId: "h1", year: 2031, planStarts: 4, distinctPlanFamilies: 4 }),
      rec({ heyaId: "h1", year: 2032, planStarts: 0 }), // gap
      rec({ heyaId: "h1", year: 2033, planStarts: 4, distinctPlanFamilies: 4 }),
    ];
    const out = analyzeFailureModes(records, new Set(["h1"]));
    expect(out.overreaction.episodeCount).toBe(2);
    expect(out.overreaction.maxRunYears).toBe(2);
    expect(out.overreaction.unboundedCount).toBe(0);
  });

  it("runs at exactly the unbounded length are defects; one year shorter is texture", () => {
    const atBound = Array.from({ length: EPISODE_UNBOUNDED_YEARS }, (_, i) =>
      rec({ heyaId: "h1", year: 2030 + i, planStarts: 0, materialExecutions: 0 })
    );
    const outAt = analyzeFailureModes(atBound, new Set(["h1"]));
    expect(outAt.stagnation.unboundedCount).toBe(1);
    expect(outAt.stagnation.maxRunYears).toBe(EPISODE_UNBOUNDED_YEARS);

    const belowBound = atBound.slice(0, EPISODE_UNBOUNDED_YEARS - 1);
    const outBelow = analyzeFailureModes(belowBound, new Set(["h1"]));
    expect(outBelow.stagnation.unboundedCount).toBe(0);
  });

  it("a heya disappearing censors the run — closure is not texture", () => {
    // h1 flags 4 stagnant years then vanishes (closure/merger). The run length
    // is still counted — censoring only affects interpretation, and a 4-year
    // run remains a defect regardless of the disappearance.
    const records = Array.from({ length: 2 }, (_, i) =>
      rec({ heyaId: "h1", year: 2030 + i, planStarts: 0, materialExecutions: 0 })
    );
    const out = analyzeFailureModes(records, new Set<string>()); // h1 gone at end
    expect(out.stagnation.episodeCount).toBe(1);
    expect(out.stagnation.maxRunYears).toBe(2);
    expect(out.stagnation.unboundedCount).toBe(0);
  });

  it("independent modes track independently per heya", () => {
    const records = [
      // h1: two overreaction years, no stagnation
      rec({ heyaId: "h1", year: 2030, planStarts: 5, distinctPlanFamilies: 5 }),
      rec({ heyaId: "h1", year: 2031, planStarts: 5, distinctPlanFamilies: 5 }),
      // h2: one foreign-deadlock year
      rec({
        heyaId: "h2",
        year: 2030,
        foreignSlotAggression: 0.9,
        foreignSlotEmptyAtAllCensuses: true,
        rosterBelowTargetFloor: true,
      }),
    ];
    const out = analyzeFailureModes(records, new Set(["h1", "h2"]));
    expect(out.overreaction.episodeCount).toBe(1);
    expect(out.overreaction.maxRunYears).toBe(2);
    expect(out.stagnation.episodeCount).toBe(0);
    expect(out.foreignDeadlock.episodeCount).toBe(1);
    expect(out.delayedAusterity.episodeCount).toBe(0);
  });

  it("empty input produces zeroed modes, never crashes", () => {
    const out = analyzeFailureModes([], new Set());
    expect(out.overreaction.episodeCount).toBe(0);
    expect(out.stagnation.maxRunYears).toBe(0);
    expect(out.foreignDeadlock.unboundedCount).toBe(0);
    expect(out.delayedAusterity.episodeCount).toBe(0);
  });
});
