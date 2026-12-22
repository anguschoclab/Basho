/**
 * Rivalry spite → mental composure stat boost.
 *
 * D13 note: the former edgeCrisisRecoveryChance unit tests were removed —
 * that function was dead production machinery (exported/tested but never
 * wired into the crisis physics). The behavioral contract it gestured at —
 * mental quality improving rope escapes — is pinned at production scale in
 * edgeCrisis.multiTick.test.ts ("defender mental+balance quality increases
 * escape frequency"), and the redesign wires real composure into the escape
 * evaluation, which makes the spite→mental pathway below genuinely live.
 */
/**
 * Integration: boutResolver applies rivalry spite to mental before calling boutPhysics.
 * This is tested via the module exports, not full bout simulation.
 */
import { describe, it, expect } from "vitest";
import { applyRivalryToRikishi } from "@/engine/bout/boutResolver";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";

describe("applyRivalryToRikishi — spite boosts mental for edge crisis", () => {
  it("boosts mental by up to 20% when spite is at max (100)", () => {
    const r = createRikishiFixture("r", { stats: { mental: 50, aggression: 50 } });
    const boosted = applyRivalryToRikishi(r, { heat: 100, spite: 100 });

    expect(boosted.stats.mental).toBeGreaterThan(r.stats.mental);
    // spite=100 → spite01=1.0 → mental *= (1 + 1.0*0.2) = 1.2 → 60
    expect(boosted.stats.mental).toBeCloseTo(60, 1);
  });

  it("does not modify mental when spite is 0", () => {
    const r = createRikishiFixture("r", { stats: { mental: 50, aggression: 50 } });
    const boosted = applyRivalryToRikishi(r, { heat: 50, spite: 0 });

    expect(boosted.stats.mental).toBe(r.stats.mental);
  });

  it("still boosts aggression via heat (existing behavior)", () => {
    const r = createRikishiFixture("r", { stats: { mental: 50, aggression: 50 } });
    const boosted = applyRivalryToRikishi(r, { heat: 100, spite: 0 });

    expect(boosted.stats.aggression).toBeGreaterThan(r.stats.aggression);
  });
});
