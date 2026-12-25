/**
 * stressDynamics.test.ts
 * ======================
 * Failing-first pins for W4 — activation of the vestigial stress system.
 *
 * `behavior.stress` is documented (types/media.ts) as "increases with losing
 * streaks; triggers acting out", but no form-driven writer ever existed —
 * the only writers were request outcomes and incident venting, so stress
 * had no natural source and no natural sink. W4 wires weekly form-driven
 * dynamics into the agency evaluation:
 *
 *  - losing form (momentum <= -2 on the [-5,+5] integrator band) accrues
 *    stress, scaled by depth; winning form (>= +2) relieves it — the natural
 *    sink, which is what makes the system mean-reverting instead of a ratchet
 *  - the [-1,+1] deadband keeps the median rikishi flat (no noise drift)
 *  - frozen while kyujo — injury time is form-neutral; the denial/grant/
 *    incident channels still move stress during absence
 *  - once-weekly idempotent via the agency evaluation guard
 *  - bounded [0, 100]
 *
 * Safety architecture (validated): escalation additionally requires
 * deniedCount ≥ 1 (shouldEscalate), so form-stress alone can never trigger
 * an incident — but the restlessness interaction (stress × 0.45) is real,
 * which is why league-wide incident volume is a measured hard gate
 * (probe-incident-volume baseline pre-dates this implementation).
 */

import { describe, it, expect } from "vitest";
import { nextFormStress } from "@/engine/npc/agency/RikishiAgencyService";
import { phase01_week_rikishi_agency } from "@/engine/tick/phases/phase01_week_rikishi_agency";
import {
  createRikishiFixture,
  createHeyaFixture,
  createWorldFixture,
} from "@tests/helpers/utils/factoryCore";
import type { Rikishi } from "@/engine/types/rikishi";

function stressedRikishi(opts: {
  momentum: number;
  stress: number;
  isKyujo?: boolean;
  lastEvaluatedWeek?: number;
}): Rikishi {
  return createRikishiFixture("r1", {
    heyaId: "h1",
    momentum: opts.momentum,
    isKyujo: opts.isKyujo ?? false,
    behavior: { discipline: 50, mediaSavvy: 50, stress: opts.stress },
    agency:
      opts.lastEvaluatedWeek != null
        ? {
            satisfaction: 50,
            restlessness: 50,
            loyaltyBand: "wavering",
            deniedCount: 0,
            grantedCount: 0,
            lastEvaluatedWeek: opts.lastEvaluatedWeek,
          }
        : undefined,
  });
}

describe("nextFormStress — weekly form-driven dynamics (W4)", () => {
  it("chronic losing form accrues stress scaled by depth", () => {
    // momentum -4 → ceil((4-1)/2) = +2
    expect(nextFormStress(stressedRikishi({ momentum: -4, stress: 40 }))).toBe(42);
    // momentum -5 → ceil(4/2) = +2 (capped)
    expect(nextFormStress(stressedRikishi({ momentum: -5, stress: 40 }))).toBe(42);
    // momentum -2 → ceil(1/2) = +1
    expect(nextFormStress(stressedRikishi({ momentum: -2, stress: 40 }))).toBe(41);
  });

  it("winning form relieves stress — the natural sink", () => {
    // momentum +4 → -ceil(3/2) = -2
    expect(nextFormStress(stressedRikishi({ momentum: 4, stress: 40 }))).toBe(38);
    // momentum +2 → -ceil(1/2) = -1
    expect(nextFormStress(stressedRikishi({ momentum: 2, stress: 40 }))).toBe(39);
  });

  it("the [-1,+1] deadband keeps the median rikishi flat", () => {
    for (const m of [-1, 0, 1]) {
      expect(nextFormStress(stressedRikishi({ momentum: m, stress: 40 }))).toBe(40);
    }
  });

  it("bounded: relief never goes below 0, accrual never above 100", () => {
    expect(nextFormStress(stressedRikishi({ momentum: 5, stress: 1 }))).toBe(0);
    expect(nextFormStress(stressedRikishi({ momentum: -5, stress: 98 }))).toBe(100);
  });

  it("frozen while kyujo — injury time is form-neutral", () => {
    expect(nextFormStress(stressedRikishi({ momentum: -5, stress: 40, isKyujo: true }))).toBe(40);
    expect(nextFormStress(stressedRikishi({ momentum: 5, stress: 40, isKyujo: true }))).toBe(40);
  });

  it("missing momentum/behavior fall back to neutral — no accrual", () => {
    const bare = createRikishiFixture("r1", { heyaId: "h1" });
    delete (bare as Partial<Rikishi>).momentum;
    delete (bare as Partial<Rikishi>).behavior;
    expect(nextFormStress(bare)).toBe(0);
  });
});

describe("phase integration — write discipline (W4)", () => {
  function phaseWorld(r: Rikishi, week = 10) {
    const world = createWorldFixture({ cyclePhase: "interim", week });
    world.rikishi = new Map([[r.id, r]]);
    world.heyas.set("h1", createHeyaFixture("h1", { rikishiIds: [r.id] }));
    world.playerHeyaId = "h-other";
    return world;
  }

  it("the weekly phase writes the accrual minimal-patch style", () => {
    const r = stressedRikishi({ momentum: -4, stress: 40 });
    const impact = phase01_week_rikishi_agency(phaseWorld(r));
    const patch = impact.entities?.rikishiUpdates?.get("r1") as {
      behavior?: { stress?: number };
    };
    expect(patch?.behavior?.stress).toBe(42);
  });

  it("idempotent within a week — a second same-week evaluation does not double-accrue", () => {
    const r = stressedRikishi({ momentum: -4, stress: 40, lastEvaluatedWeek: 10 });
    const impact = phase01_week_rikishi_agency(phaseWorld(r, 10));
    const patch = impact.entities?.rikishiUpdates?.get("r1") as
      | { behavior?: { stress?: number } }
      | undefined;
    // Either no behavior write at all, or a write that leaves stress unchanged.
    expect(patch?.behavior?.stress ?? 40).toBe(40);
  });

  it("no write at all when stress is unchanged — write-volume discipline", () => {
    const r = stressedRikishi({ momentum: 0, stress: 40 });
    const impact = phase01_week_rikishi_agency(phaseWorld(r));
    const patch = impact.entities?.rikishiUpdates?.get("r1") as
      | { behavior?: unknown }
      | undefined;
    expect(patch?.behavior).toBeUndefined();
  });
});
