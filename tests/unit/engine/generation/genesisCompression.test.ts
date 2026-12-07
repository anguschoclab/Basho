import { describe, it, expect } from "vitest";
import { generateInitialWorld } from "@/engine/generation/WorldFactory";

/**
 * Genesis population compression — torikumi-realism follow-up. Measured in
 * the year-1 world: stat-31 rikishi at maegashira9 where the division
 * average is 60. Real sumo's selection compression means the worst regular
 * in a division is never that far below its mean — a rikishi who declined
 * that far would have been demoted already. Genesis placed rank first and
 * rolled stats second, so aging/low-PA rolls landed hopeless rikishi in
 * divisions they could never have stayed in. Red until genesis enforces a
 * per-division ability floor.
 */

function coreMean(stats: { power: number; speed: number; technique: number }): number {
  return (stats.power + stats.speed + stats.technique) / 3;
}

describe("genesis population compression", () => {
  it("no sekitori is catastrophically below the division mean", () => {
    const world = generateInitialWorld("sim-25yr-diagnostic-v2");
    const byDiv = new Map<string, number[]>();
    for (const r of world.rikishi.values()) {
      const list = byDiv.get(r.division) ?? [];
      list.push(coreMean(r.stats));
      byDiv.set(r.division, list);
    }
    for (const [div, means] of byDiv) {
      const avg = means.reduce((a, b) => a + b, 0) / means.length;
      const min = Math.min(...means);
      const gap = avg - min;
      // Selection compression: the weakest entrant in any division should
      // be within ~40% of the division mean. Pre-fix measured gaps: makuuchi
      // 60.6 mean vs 31 min (gap ~30 — nearly 50%).
      expect(gap, `${div}: mean ${avg.toFixed(1)} vs min ${min.toFixed(1)}`).toBeLessThan(avg * 0.4);
    }
  });
});
