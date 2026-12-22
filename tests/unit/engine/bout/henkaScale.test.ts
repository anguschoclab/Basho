/**
 * henkaScale.test.ts — D13-residuals WS9 architectural contracts for henka
 * conversion realism.
 *
 * Validated defect (same family as the dead balance gates): the conversion
 * contest is scale-mismatched — henkaScore (technique + opponent tachiai
 * power + jitter ≈ 120 typical) vs defenseScore (balance + jitter ≈ 70
 * typical) — so success is near-automatic and the backfire margin
 * unreachable. Measured in vivo: backfire 0.0%, sources ≈ successes.
 *
 * Contracts:
 *   1. conversion lands in a realistic band — neither near-automatic nor
 *      near-zero — across representative opponent spreads;
 *   2. the backfire path is live: read attempts sometimes catastrophically
 *      reverse, nonzero across seeds;
 *   3. henka endings carry geometry-honest kimarite labels — not hardcoded
 *      hatakikomi on every path.
 *
 * Written in Phase A before any implementation. The HENKA tactic path is used
 * to isolate the conversion contest from the spontaneous-frequency machinery.
 */
import { describe, it, expect } from "vitest";
import { resolveTachiaiV2 } from "@/engine/bout/physics/tachiai";
import { SeededRNG } from "@/engine/core/rng";
import { makeEngineStateV2 } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createBashoFixture as makeMockBasho } from "@tests/helpers/utils/factoryCore";
import type { BoutContext } from "@/engine/bout/boutUtils";
import type { BoutLogEntry } from "@/engine/types/basho";

interface HenkaOutcome {
  outcome: "success" | "backfire" | "continues";
  technique?: string;
}

/**
 * Run one tachiai with east explicitly on the HENKA tactic against a west
 * opponent of the given stats; classify the outcome from the log + phase.
 */
function runHenkaAttempt(
  seed: string,
  defenderStats: { power?: number; balance?: number; speed?: number; weight?: number }
): HenkaOutcome {
  const east = mockRikishi("east-trickster", {
    stats: { power: 55, speed: 75, technique: 75, balance: 60 },
    weight: 110,
  });
  const { weight: defenderWeight, ...defenderStatKeys } = defenderStats;
  const west = mockRikishi("west-defender", {
    stats: { power: 75, speed: 55, technique: 55, balance: 65, ...defenderStatKeys },
    weight: defenderWeight ?? 150,
  });
  const st = makeEngineStateV2();
  const boutLog: BoutLogEntry[] = [];
  const bout: BoutContext = {
    id: `henka-${seed}`,
    day: 1,
    rikishiEastId: east.id,
    rikishiWestId: west.id,
    eastTactic: "HENKA",
  };
  const rng = new SeededRNG(`henka-scale:${seed}`);
  resolveTachiaiV2(rng, bout, east, west, st, boutLog, makeMockBasho());

  const events = boutLog.map((l) => (l.data as { event?: string }).event);
  if (events.includes("henka_backfire")) {
    return {
      outcome: "backfire",
      technique: st.phase.tag === "resolved" ? st.phase.technique : undefined,
    };
  }
  if (events.includes("henka_success")) {
    return {
      outcome: "success",
      technique: st.phase.tag === "resolved" ? st.phase.technique : undefined,
    };
  }
  return { outcome: "continues" };
}

/** Spread of defender profiles — balanced defenders, clumsy heavyweights,
 * and agile readers — so conversion statistics cover the realistic range. */
const DEFENDER_SPREADS = [
  { power: 80, balance: 80, weight: 160 }, // composed strong defender
  { power: 85, balance: 40, weight: 170 }, // top-heavy lumberer
  { power: 70, balance: 70, weight: 140 }, // even technician
  { power: 90, balance: 55, weight: 180 }, // powerful but rough
];

describe("henka conversion realism (WS9)", () => {
  it("conversion rate lands in a realistic band across opponent spreads", () => {
    // Today the scale mismatch makes conversion near-automatic (~1.0) — RED.
    // Real henka is a gamble: success somewhere in the rough half-to-two-
    // thirds neighborhood, with the rest continuing or backfiring. Wide
    // honest band.
    for (const spread of DEFENDER_SPREADS) {
      let success = 0;
      // N sized so binomial noise cannot push a boundary-hugging true rate
      // across the band edges — deterministic seeds make the measurement a
      // fixed but arbitrarily-biased draw at small N (measured: at N=120 the
      // cap-bound lumberer spread reads 0.875 against a true rate of 0.80).
      const N = 400;
      for (let i = 0; i < N; i++) {
        const r = runHenkaAttempt(`${JSON.stringify(spread)}:${i}`, spread);
        if (r.outcome === "success") success++;
      }
      const rate = success / N;
      expect(rate).toBeGreaterThan(0.25);
      expect(rate).toBeLessThan(0.85);
    }
  });

  it("backfire is nonzero against composed defenders", () => {
    // A composed, balanced defender reads the sidestep and the trickster's
    // own momentum dumps him — rare but real. Today the margin is
    // mathematically unreachable — exactly zero — RED.
    let backfires = 0;
    const spread = { power: 80, balance: 90, weight: 150 };
    for (let i = 0; i < 200; i++) {
      const r = runHenkaAttempt(`bf:${i}`, spread);
      if (r.outcome === "backfire") backfires++;
    }
    expect(backfires).toBeGreaterThan(0);
  });

  it("backfire stays rare — it never becomes the common outcome", () => {
    // Guard band: the repair must not overcorrect into henka being hopeless.
    // Loose ceiling, expected green both sides of the repair.
    let backfires = 0;
    const N = 200;
    const spread = { power: 80, balance: 90, weight: 150 };
    for (let i = 0; i < N; i++) {
      const r = runHenkaAttempt(`bf-guard:${i}`, spread);
      if (r.outcome === "backfire") backfires++;
    }
    expect(backfires / N).toBeLessThan(0.4);
  });

  it("henka endings are not hardcoded to a single kimarite label", () => {
    // Geometry-honest labeling: the opponent charging past onto their hands
    // and the opponent driven out while off-balance are different endings.
    // Today every success AND every backfire is hardcoded hatakikomi — RED.
    const successLabels = new Set<string>();
    for (let i = 0; i < 150; i++) {
      for (const spread of DEFENDER_SPREADS) {
        const r = runHenkaAttempt(`labels:${i}`, spread);
        if (r.outcome === "success" && r.technique) successLabels.add(r.technique);
      }
    }
    expect(successLabels.size).toBeGreaterThan(1);
  });
});
