/**
 * phase01_week_health.recovery.test.ts
 * =====================================
 * Failing-first regression pin for the phantom-injury defect: when the weekly
 * recovery tick completes an injury, `tickRikishiRecovery` writes the cleared
 * injuryStatus shape `{ type: "none", severity: "none", weeksRemaining: 0 }`
 * — which omits `isInjured`, `location`, and `weeksToHeal`. Entity patches
 * deep-merge at resolution (impactMerge.ts), so those omitted keys survive
 * from the injured base object: a fully healed rikishi keeps
 * `injuryStatus.isInjured === true` forever.
 *
 * `computeInjuryPressure` reads `rikishi.injured || status.isInjured` — every
 * once-injured rikishi contributes permanent phantom injury pressure to their
 * heya's welfare risk. In long sims this is the dominant input to the
 * sanction ratchet (probe: minor-injury prevalence grows monotonically to
 * 60% of the roster over 2 years and never declines).
 *
 * The doctor-clearance path (`clearInjury`) and the medical-intervention path
 * (HealthActions) already write the complete cleared shape — including
 * explicit `isInjured: false` and `undefined` clears — precisely because of
 * this deep-merge semantic (see v18InjuryCleanup.test.ts). The canonical
 * weekly healing path was missed.
 *
 * These tests exercise the REAL composition path — phase → minimal patch →
 * deep-merge resolution — not the pure function output, which is where the
 * defect hides.
 */
import { describe, it, expect } from "vitest";
import {
  createRikishiFixture,
  createHeyaFixture,
  createWorldFixture,
} from "@tests/helpers/utils/factoryCore";
import { phase01_week_health } from "@/engine/tick/phases/phase01_week_health";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { computeInjuryPressure } from "@/engine/welfare/WelfareCalculations";

const ID = "r-healing";
const HEYA_ID = "heya-1";

function healingRikishi() {
  return createRikishiFixture(ID, {
    heyaId: HEYA_ID,
    injured: true,
    injuryWeeksRemaining: 1,
    isKyujo: true,
    kyujoReason: "injury",
    injuryStatus: {
      type: "tear",
      isInjured: true,
      severity: "minor",
      location: "knee",
      weeksRemaining: 1,
      weeksToHeal: 2,
    },
    currentInjury: {
      id: "ij-1",
      severity: "minor",
      area: "knee",
      type: "tear",
      weeksOut: 2,
      weekOccurred: 1,
    },
  });
}

function runRecoveryWeek() {
  const world = createWorldFixture({
    rikishi: new Map([[ID, healingRikishi()]]),
    heyas: new Map([[HEYA_ID, createHeyaFixture(HEYA_ID, { rikishiIds: [ID] })]]),
  });
  const impact = phase01_week_health(world);
  const next = resolveImpacts(world, [impact]);
  return { world, next, r: next.rikishi.get(ID)! };
}

describe("phase01_week_health — completed recovery fully clears injury state", () => {
  it("clears the scalar injury flags when the last recovery week elapses (control: proves recovery ran)", () => {
    const { r } = runRecoveryWeek();
    expect(r.injured).toBe(false);
    expect(r.injuryWeeksRemaining).toBe(0);
    expect(r.isKyujo).toBe(false);
  });

  it("PIN (RED): injuryStatus deep-merge must not retain isInjured/location/weeksToHeal", () => {
    const { r } = runRecoveryWeek();
    // The cleared shape overwrites type/severity/weeksRemaining — but
    // deep-merge preserves every omitted optional key from the injured base.
    expect(r.injuryStatus?.type).toBe("none");
    expect(r.injuryStatus?.severity).toBe("none");
    expect(r.injuryStatus?.weeksRemaining).toBe(0);
    // These are the defect pins — phantom keys surviving the merge:
    expect(r.injuryStatus?.isInjured ?? false).toBe(false);
    expect(r.injuryStatus?.location).toBeUndefined();
    expect(r.injuryStatus?.weeksToHeal).toBeUndefined();
  });

  it("PIN (RED): a healed rikishi contributes zero welfare injury pressure", () => {
    const { next } = runRecoveryWeek();
    const heya = next.heyas.get(HEYA_ID)!;
    expect(heya).toBeDefined();
    const { pressure, seriousCount, negligenceCount } = computeInjuryPressure(next, heya);
    expect(seriousCount).toBe(0);
    expect(negligenceCount).toBe(0);
    expect(pressure).toBe(0);
  });
});
