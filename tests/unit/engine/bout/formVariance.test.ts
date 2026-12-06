import { describe, it, expect, beforeAll } from "vitest";
import { simulateBout } from "@/engine/bout/boutResolver";
import { mockRikishi } from "@tests/unit/engine/utils";
import type { Rikishi } from "@/engine/types/rikishi";

/**
 * Bout form variance — the winless-population root cause. Measured before
 * the fix: a 45v55 all-stats matchup produced 0% weak-side wins over 200
 * seeds — stat edges compound across every physics micro-contest until
 * even moderate gaps are insurmountable, so any rikishi below division
 * average loses everything (0-15 records real sumo essentially never
 * sees). Real athletes have good and bad days; per-bout form variance
 * restores upset probability. Mirror bouts must stay ~50/50.
 */

function scaled(id: string, power: number): Rikishi {
  const r = mockRikishi(id, { division: "makuuchi", rank: "maegashira" as never });
  for (const k of Object.keys(r.stats) as (keyof typeof r.stats)[]) {
    if (typeof r.stats[k] === "number") (r.stats as unknown as Record<string, number>)[k] = power;
  }
  return r;
}

function winRate(a: Rikishi, b: Rikishi, n: number, salt: string): number {
  let wins = 0;
  for (let i = 0; i < n; i++) {
    const { result } = simulateBout(a, b, `form-${salt}-${i}`);
    if (result.winnerRikishiId === a.id) wins++;
  }
  return wins / n;
}

describe("bout form variance", () => {
  it("moderate underdogs (45v55) win a realistic share — not zero", () => {
    const rate = winRate(scaled("weak", 45), scaled("strong", 55), 120, "mod");
    // real-life moderate underdogs win roughly 25-45%; the pre-fix value
    // was 0.0. Bands are generous — this guards the mechanism, not the
    // exact calibration.
    expect(rate).toBeGreaterThan(0.15);
    expect(rate).toBeLessThan(0.55);
  });

  it("extreme mismatches (31v62) stay decisive — characterization of the known limit", () => {
    // HONEST CHARACTERIZATION, not aspirational: a true 2x stat gap still
    // produces near-zero upsets even with form noise, because within-bout
    // physics compounding multiplies the edge every tick. Closing that
    // tail requires within-bout noise (jitter amplitudes in the tick loop),
    // a separate physics-balance project. This is defensible short-term —
    // selection compression means real divisions never contain 2x gaps —
    // but the guard matters: if within-bout noise ever lands, this test
    // should be upgraded to demand a nonzero tail. What we pin now: the
    // mismatch stays decisive (no coin-flip nonsense at the extreme end).
    const rate = winRate(scaled("weak", 31), scaled("strong", 62), 120, "heavy");
    expect(rate).toBeLessThan(0.15);
  });

  it("mirror matches stay balanced", () => {
    const a = scaled("mir-a", 50);
    const rate = winRate(a, scaled("mir-b", 50), 120, "mirror");
    expect(rate).toBeGreaterThan(0.3);
    expect(rate).toBeLessThan(0.7);
  });
});
