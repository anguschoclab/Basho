import { describe, it, expect, beforeAll } from "vitest";
import { SeededRNG } from "@/engine/core/rng";

/**
 * Fusensho-rate realism — torikumi-realism follow-up Fix C. Measured
 * fusensho rates are 0.04–0.13% of bouts vs real life's several fusen
 * per basho day. Structural cause found in the audit: EVERY bout injury
 * is hardcoded severity "minor" (applyFreshBoutInjury), and the kyujo
 * matrix almost never withdraws a minor injury before day 13 — so the
 * mid-basho withdrawal path is dead code in practice and injuries never
 * convert to absences. Real bout injuries distribute across severities,
 * and the existing matrix already withdraws moderate/serious.
 *
 * Red until rollBoutInjurySeverity exists and distributes realistically.
 */

describe("bout injury severity distribution", () => {
  it("produces a realistic spread — mostly minor, meaningful moderate, rare serious", async () => {
    const { rollBoutInjurySeverity } = await import("@/engine/health/InjuryService");
    expect(typeof rollBoutInjurySeverity).toBe("function");
    const counts = { minor: 0, moderate: 0, serious: 0 };
    const N = 2000;
    for (let i = 0; i < N; i++) {
      const rng = new SeededRNG(`sev-${i}`);
      counts[rollBoutInjurySeverity(rng, false)]++;
    }
    expect(counts.minor).toBeGreaterThan(counts.moderate);
    expect(counts.moderate).toBeGreaterThan(counts.serious);
    // moderate+serious combined should be a meaningful share (15–45%) —
    // enough that the withdrawal matrix actually engages during a basho.
    const significant = (counts.moderate + counts.serious) / N;
    expect(significant).toBeGreaterThan(0.15);
    expect(significant).toBeLessThan(0.45);
    // serious must be rare but nonzero.
    expect(counts.serious / N).toBeGreaterThan(0.01);
    expect(counts.serious / N).toBeLessThan(0.15);
  });

  it("violent kimarite skew the distribution worse than normal finishes", async () => {
    const { rollBoutInjurySeverity } = await import("@/engine/health/InjuryService");
    const dist = (violent: boolean) => {
      let significant = 0;
      const N = 2000;
      for (let i = 0; i < N; i++) {
        const rng = new SeededRNG(`sev-v-${i}`);
        const sev = rollBoutInjurySeverity(rng, violent);
        if (sev !== "minor") significant++;
      }
      return significant / N;
    };
    expect(dist(true)).toBeGreaterThan(dist(false));
  });
});
