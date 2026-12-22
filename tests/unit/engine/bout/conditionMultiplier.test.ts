/**
 * Tests that:
 * 1. conditionMultiplier returns a scaling factor 0.8–1.0
 * 2. Low condition reduces effective tachiai power in boutResolver cloning
 * 3. condition decays daily during basho based on fatigue
 * 4. condition recovers daily during interim
 */
import { describe, it, expect } from "vitest";
import { conditionMultiplier } from "@/engine/bout/boutPhysics";

describe("conditionMultiplier", () => {
  it("returns 1.0 when condition is 100 (peak)", () => {
    expect(conditionMultiplier(100)).toBeCloseTo(1.0, 4);
  });

  it("returns 0.8 when condition is 0 (floor)", () => {
    expect(conditionMultiplier(0)).toBeCloseTo(0.8, 4);
  });

  it("returns ~0.9 when condition is 50 (half)", () => {
    expect(conditionMultiplier(50)).toBeCloseTo(0.9, 4);
  });

  it("is monotonically increasing with condition", () => {
    expect(conditionMultiplier(80)).toBeGreaterThan(conditionMultiplier(60));
    expect(conditionMultiplier(60)).toBeGreaterThan(conditionMultiplier(40));
  });
});

import { tickCondition } from "@/engine/tick/conditionTick";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";

describe("tickCondition — basho decay", () => {
  it("decays condition during active_basho when fatigue is high", () => {
    const r = createRikishiFixture("r", { condition: 90, fatigue: 60 });
    const next = tickCondition(r, "active_basho");
    expect(next.condition).toBeLessThan(90);
  });

  it("does not decay condition during active_basho when fatigue is 0", () => {
    const r = createRikishiFixture("r", { condition: 90, fatigue: 0 });
    const next = tickCondition(r, "active_basho");
    // No fatigue = no decay
    expect(next.condition).toBeCloseTo(90, 1);
  });

  it("recovers condition during interim", () => {
    const r = createRikishiFixture("r", { condition: 70, fatigue: 20 });
    const next = tickCondition(r, "interim");
    expect(next.condition).toBeGreaterThan(70);
  });

  it("does not recover condition above 100", () => {
    const r = createRikishiFixture("r", { condition: 100, fatigue: 0 });
    const next = tickCondition(r, "interim");
    expect(next.condition).toBeCloseTo(100, 1);
  });

  it("does not decay condition below 0", () => {
    const r = createRikishiFixture("r", { condition: 1, fatigue: 100 });
    const next = tickCondition(r, "active_basho");
    expect(next.condition).toBeGreaterThanOrEqual(0);
  });
});

// Exact-arithmetic pinning — mutation-testing remediation. The inequality
// assertions above pin direction only: arithmetic mutants in the decay-rate
// computation (operator swaps, sign flips) still satisfy "less than 90" and
// survived the mutation run. Constants: FATIGUE_DECAY_RATE 0.5,
// FATIGUE_DECAY_DIVISOR 100, RECOVERY_RATE_NORMAL 1.0, RECOVERY_RATE_SLOW 0.5.
describe("tickCondition — exact arithmetic contract (mutation remediation)", () => {
  it("fatigue-60 decay is exactly 0.3/day: 90 → 89.7", () => {
    const r = createRikishiFixture("r", { condition: 90, fatigue: 60 });
    const next = tickCondition(r, "active_basho");
    expect(next.condition).toBeCloseTo(89.7, 10);
  });

  it("fatigue-100 decay is exactly 0.5/day: 90 → 89.5", () => {
    const r = createRikishiFixture("r", { condition: 90, fatigue: 100 });
    const next = tickCondition(r, "active_basho");
    expect(next.condition).toBeCloseTo(89.5, 10);
  });

  it("decay magnitude is proportional — fatigue 40 decays exactly half of fatigue 80", () => {
    const base = createRikishiFixture("r", { condition: 90, fatigue: 40 });
    const double = createRikishiFixture("r", { condition: 90, fatigue: 80 });
    const decayBase = 90 - tickCondition(base, "active_basho").condition;
    const decayDouble = 90 - tickCondition(double, "active_basho").condition;
    expect(decayDouble).toBeCloseTo(decayBase * 2, 10);
    expect(decayBase).toBeCloseTo(0.2, 10);
  });

  it("interim recovery is exactly +1.0/day: 70 → 71", () => {
    const r = createRikishiFixture("r", { condition: 70, fatigue: 20 });
    const next = tickCondition(r, "interim");
    expect(next.condition).toBeCloseTo(71, 10);
  });

  it("pre_basho recovery is exactly +0.5/day: 70 → 70.5", () => {
    const r = createRikishiFixture("r", { condition: 70, fatigue: 0 });
    const next = tickCondition(r, "pre_basho");
    expect(next.condition).toBeCloseTo(70.5, 10);
  });

  it("post_basho recovers at the normal rate, not the slow rate", () => {
    const r = createRikishiFixture("r", { condition: 70, fatigue: 0 });
    const next = tickCondition(r, "post_basho");
    expect(next.condition).toBeCloseTo(71, 10);
  });

  it("banzuke_reveal recovers at the slow rate +0.5/day: 70 → 70.5", () => {
    const r = createRikishiFixture("r", { condition: 70, fatigue: 0 });
    const next = tickCondition(r, "banzuke_reveal");
    expect(next.condition).toBeCloseTo(70.5, 10);
  });

  it("banzuke_reveal does not recover at the normal rate (phase discrimination)", () => {
    // Kills line-43 mutants that merge or drop the phase condition: the slow
    // phases must be distinguishable from interim/post_basho.
    const r = createRikishiFixture("r", { condition: 70, fatigue: 0 });
    const next = tickCondition(r, "banzuke_reveal");
    expect(next.condition).not.toBeCloseTo(71, 5);
  });
});
