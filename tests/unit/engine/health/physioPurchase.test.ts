import { describe, it, expect } from "vitest";
import { createRikishiFixture, createHeyaFixture, createWorldFixture, createBashoFixture } from "@tests/helpers/utils/factoryCore";
import { buyPhysioSession, PHYSIO_SESSION_COST } from "@/engine/health/physioPurchase";
import { clearedInjuryStatus } from "@/engine/health/BodyDefinitions";
import { resolveImpacts } from "@/engine/core/ImpactResolver";

function mk(opts: { injured?: boolean; weeks?: number; funds?: number } = {}) {
  const heya = createHeyaFixture("h1", { funds: opts.funds ?? 1_000_000 });
  const r = createRikishiFixture("r1", { heyaId: "h1" });
  r.injured = opts.injured ?? true;
  r.injuryWeeksRemaining = opts.weeks ?? 3;
  r.injuryStatus = {
    // "muscle_strain" was never a valid InjuryType — "strain" is the muscle-injury member.
    type: "strain",
    isInjured: r.injured,
    severity: "moderate",
    location: "knee",
    weeksRemaining: r.injuryWeeksRemaining,
    weeksToHeal: r.injuryWeeksRemaining,
  };
  const world = createWorldFixture({
    heyas: new Map([["h1", heya]]),
    rikishi: new Map([["r1", r]]),
    activeRikishiIds: new Set(["r1"]),
    playerHeyaId: "h1",
  });
  return { world };
}

describe("BUY_PHYSIO (P6)", () => {
  it("reduces injuryWeeksRemaining by 1 and charges the session cost", () => {
    const { world } = mk({ weeks: 3 });
    const impact = buyPhysioSession(world, "r1");
    const heyaUp = impact.entities?.heyaUpdates?.get("h1") as { funds?: number };
    expect(heyaUp?.funds).toBe(1_000_000 - PHYSIO_SESSION_COST);
    const rUp = impact.entities?.rikishiUpdates?.get("r1") as { injuryWeeksRemaining?: number };
    expect(rUp?.injuryWeeksRemaining).toBe(2);
  });

  it("clears injury when the last week is bought out", () => {
    const { world } = mk({ weeks: 1 });
    const impact = buyPhysioSession(world, "r1");
    const rUp = impact.entities?.rikishiUpdates?.get("r1") as {
      injuryWeeksRemaining?: number;
      injured?: boolean;
    };
    expect(rUp?.injuryWeeksRemaining).toBe(0);
    expect(rUp?.injured).toBe(false);
  });

  it("refuses when not injured", () => {
    const { world } = mk({ injured: false, weeks: 0 });
    const impact = buyPhysioSession(world, "r1");
    expect(impact.entities?.heyaUpdates).toBeUndefined();
    expect(impact.entities?.rikishiUpdates).toBeUndefined();
  });

  it("refuses when the heya cannot afford it — no free healing", () => {
    const { world } = mk({ funds: PHYSIO_SESSION_COST - 1 });
    const impact = buyPhysioSession(world, "r1");
    expect(impact.entities?.rikishiUpdates).toBeUndefined();
  });
});

describe("BUY_PHYSIO zero-crossing — canonical post-recovery shape (W2)", () => {
  /**
   * Failing-first pins for the physio zero-crossing defect class (same class
   * as S7/v18InjuryCleanup): buying out the final recovery week must leave
   * the rikishi in the exact state the canonical heal paths (clearInjury /
   * treatInjury full-recovery / tickRikishiRecovery) produce. Entity patches
   * deep-merge, so a partial injuryStatus write leaves stale type/severity/
   * location/isInjured surviving from the injured base — the healed rikishi
   * keeps reading as injured to every injuryStatus consumer (welfare
   * pressure, kyujo evaluation, UI projections).
   */
  function mkFullyInstrumented() {
    const heya = createHeyaFixture("h1", { funds: 1_000_000 });
    const r = createRikishiFixture("r1", {
      heyaId: "h1",
      injured: true,
      injuryWeeksRemaining: 1,
      isKyujo: true,
      kyujoReason: "injury",
      medicalCertificate: { injury: "tear", severity: "serious", treatmentWeeks: 3, submittedDate: 1 },
      injuryStatus: {
        type: "tear",
        isInjured: true,
        severity: "serious",
        location: "knee",
        weeksRemaining: 1,
        weeksToHeal: 4,
        isEmergentProdigy: true,
        consecutiveExtremeWeeks: 2,
      },
      currentInjury: {
        id: "ij-1",
        severity: "serious",
        area: "knee",
        type: "tear",
        weeksOut: 3,
        weekOccurred: 1,
      },
    });
    const world = createWorldFixture({
      heyas: new Map([["h1", heya]]),
      rikishi: new Map([["r1", r]]),
      activeRikishiIds: new Set(["r1"]),
      playerHeyaId: "h1",
    });
    return { world };
  }

  it("writes the canonical clearedInjuryStatus shape at the zero-crossing", () => {
    const { world } = mkFullyInstrumented();
    const impact = buyPhysioSession(world, "r1");
    const patch = impact.entities?.rikishiUpdates?.get("r1") as Record<string, unknown>;
    expect(patch.injuryStatus).toEqual(clearedInjuryStatus());
    expect(patch.injured).toBe(false);
    expect(patch.isKyujo).toBe(false);
    expect(patch.injuryWeeksRemaining).toBe(0);
  });

  it("clears kyujo paraphernalia and sets the return marker like treatInjury does", () => {
    const { world } = mkFullyInstrumented();
    const impact = buyPhysioSession(world, "r1");
    const patch = impact.entities?.rikishiUpdates?.get("r1") as Record<string, unknown>;
    // Explicit-undefined keys must be present in the patch — deletion by
    // omission does not exist in entity patches.
    expect("kyujoReason" in patch && patch.kyujoReason === undefined).toBe(true);
    expect("medicalCertificate" in patch && patch.medicalCertificate === undefined).toBe(true);
    expect("currentInjury" in patch && patch.currentInjury === undefined).toBe(true);
    expect(patch.recentlyReturnedFromInjury).toBe(true);
  });

  it("resolved entity keeps burnout counters but reads fully healed", () => {
    const { world } = mkFullyInstrumented();
    const impact = buyPhysioSession(world, "r1");
    const resolved = resolveImpacts(world, [impact]);
    const r = resolved.rikishi.get("r1");
    // Burnout/overtraining counters track training load, not injury state —
    // clearedInjuryStatus omits them deliberately and the deep-merge
    // preserves them from the injured base object.
    expect(r?.injuryStatus?.consecutiveExtremeWeeks).toBe(2);
    expect(r?.injuryStatus?.isEmergentProdigy).toBe(true);
    // …while every injury-state leaf reads cleared.
    expect(r?.injuryStatus?.type).toBe("none");
    expect(r?.injuryStatus?.isInjured).toBe(false);
    expect(r?.injuryStatus?.location).toBeUndefined();
    expect(r?.injuryStatus?.weeksToHeal).toBeUndefined();
    expect(r?.currentInjury).toBeUndefined();
    expect(r?.kyujoReason).toBeUndefined();
    expect(r?.medicalCertificate).toBeUndefined();
  });

  it("mid-recovery sessions keep injury identity — still injured", () => {
    const { world } = mk({ weeks: 3 });
    const impact = buyPhysioSession(world, "r1");
    const patch = impact.entities?.rikishiUpdates?.get("r1") as {
      injuryStatus?: { type?: string; severity?: string; isInjured?: boolean; weeksRemaining?: number };
    };
    expect(patch.injuryStatus?.type).toBe("strain");
    expect(patch.injuryStatus?.severity).toBe("moderate");
    expect(patch.injuryStatus?.isInjured).toBe(true);
    expect(patch.injuryStatus?.weeksRemaining).toBe(2);
  });

  it("active-basho zero-crossing preserves reenteredOnDay bookkeeping", () => {
    const heya = createHeyaFixture("h1", { funds: 1_000_000 });
    const r = createRikishiFixture("r1", {
      heyaId: "h1",
      injured: true,
      injuryWeeksRemaining: 1,
      isKyujo: true,
      injuryStatus: {
        type: "strain",
        isInjured: true,
        severity: "minor",
        location: "ankle",
        weeksRemaining: 1,
        weeksToHeal: 2,
      },
    });
    const world = createWorldFixture({
      heyas: new Map([["h1", heya]]),
      rikishi: new Map([["r1", r]]),
      activeRikishiIds: new Set(["r1"]),
      playerHeyaId: "h1",
    });
    world.cyclePhase = "active_basho";
    world.competition = {
      ...world.competition,
      basho: createBashoFixture({ bashoName: "haru", day: 8 }),
    };
    const impact = buyPhysioSession(world, "r1");
    const bashoPatch = impact.competitionUpdates?.basho as {
      reenteredOnDay?: Record<string, number>;
    };
    expect(bashoPatch?.reenteredOnDay?.["r1"]).toBe(8);
  });
});
