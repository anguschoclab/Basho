import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { tickWeekTalentPool } from "@/engine/generation/TalentPoolMaintenance";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { RNGRegistry } from "@/engine/core/RNGRegistry";
import type { WorldState } from "@/engine/types/world";
import type { TalentPoolWorldState } from "@/engine/types/talent";
import type { Id } from "@/engine/types/common";
import { logger } from "@/engine/utils/Logger";

function buildWorldWithHiddenPool(opts: {
  activeCount: number;
  populationTarget: number;
  hiddenPerPool: number;
}): WorldState {
  const activeIds = new Set<string>();
  for (let i = 0; i < opts.activeCount; i++) activeIds.add(`r-${i}`);

  // Build talent pool with all candidates hidden, none visible
  const candidates: Record<string, ReturnType<typeof MockFactory.createCandidate>> = {};
  const hiddenHs: string[] = [];
  const hiddenUni: string[] = [];
  const hiddenFor: string[] = [];

  for (let i = 0; i < opts.hiddenPerPool; i++) {
    const cId = `cand-hs-${i}`;
    candidates[cId] = MockFactory.createCandidate(cId as Id, {
      candidateId: cId as Id,
      availabilityState: "available",
      birthYear: 2010, // recruit-aged — the withdrawal channel (19+) must not fire mid-tick
    });
    hiddenHs.push(cId);
  }
  for (let i = 0; i < opts.hiddenPerPool; i++) {
    const cId = `cand-uni-${i}`;
    candidates[cId] = MockFactory.createCandidate(cId as Id, {
      candidateId: cId as Id,
      availabilityState: "available",
      birthYear: 2010,
    });
    hiddenUni.push(cId);
  }
  for (let i = 0; i < opts.hiddenPerPool; i++) {
    const cId = `cand-for-${i}`;
    candidates[cId] = MockFactory.createCandidate(cId as Id, {
      candidateId: cId as Id,
      availabilityState: "available",
      birthYear: 2008, // foreign recruits generate 18+
    });
    hiddenFor.push(cId);
  }

  const pool: TalentPoolWorldState = MockFactory.createTalentPool({ candidates });
  pool.pools.high_school.candidatesVisible = [];
  pool.pools.high_school.candidatesHidden = hiddenHs;
  pool.pools.university.candidatesVisible = [];
  pool.pools.university.candidatesHidden = hiddenUni;
  pool.pools.foreign.candidatesVisible = [];
  pool.pools.foreign.candidatesHidden = hiddenFor;

  return MockFactory.createWorld({
    seed: "talent-supply-test",
    cyclePhase: "pre_basho",
    week: 10,
    dayIndexGlobal: 70,
    activeRikishiIds: activeIds,
    recruitment: { talentPool: pool },
    economy: {},
    runtime: { populationTarget: opts.populationTarget },
  });
}

function countVisibleCandidates(world: WorldState): number {
  const tp = world.recruitment.talentPool;
  if (!tp) return 0;
  let count = 0;
  for (const pt of ["high_school", "university", "foreign"] as const) {
    count += tp.pools[pt].candidatesVisible.length;
  }
  return count;
}

describe("tickWeekTalentPool — gap-aware supply", () => {
  it("reveals enough candidates to cover the gap when below target (above 700)", () => {
    // active=800, target=950 → gap=150. active > 700 so full-dump doesn't fire.
    // Baseline: 20-30 per pool × 3 = 60-90 max, which can't cover 150.
    // All candidates hidden. After tick, visible ≥ 150.
    const world = buildWorldWithHiddenPool({
      activeCount: 800,
      populationTarget: 950,
      hiddenPerPool: 200,
    });

    expect(world.activeRikishiIds.size).toBe(800);
    expect(countVisibleCandidates(world)).toBe(0);

    const impact = tickWeekTalentPool(world);
    const resolved = resolveImpacts(world, [impact]);

    const visible = countVisibleCandidates(resolved);
    expect(visible).toBeGreaterThanOrEqual(150);
  });

  it("still reveals at least 20-30 per pool when at target (baseline)", () => {
    const world = buildWorldWithHiddenPool({
      activeCount: 860,
      populationTarget: 860,
      hiddenPerPool: 100,
    });

    const impact = tickWeekTalentPool(world);
    const resolved = resolveImpacts(world, [impact]);

    // At target, gap=0, so baseline 20-30 per pool → at least 20*3=60
    expect(countVisibleCandidates(resolved)).toBeGreaterThanOrEqual(60);
  });
});

describe("tickWeekTalentPool — unsigned-candidate withdrawal", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("withdraws aged unsigned candidates and purges them from pool indices", () => {
    const world = buildWorldWithHiddenPool({
      activeCount: 500,
      populationTarget: 500,
      hiddenPerPool: 0,
    });
    const tp = world.recruitment.talentPool!;

    // Aged residue: unsigned at 24 — past NEW_APPRENTICE_MAX_AGE → hard band.
    const oldId = "cand-old-24";
    tp.candidates[oldId] = MockFactory.createCandidate(oldId as Id, {
      candidateId: oldId as Id,
      birthYear: 2002, // age 24 in 2026
      availabilityState: "available",
    });
    // Young recruit: age 16 — below the soft band, must stay.
    const youngId = "cand-young-16";
    tp.candidates[youngId] = MockFactory.createCandidate(youngId as Id, {
      candidateId: youngId as Id,
      birthYear: 2010,
      availabilityState: "available",
    });
    tp.pools.high_school.candidatesVisible = [oldId, youngId];

    // Force the scouting withdrawal roll to fire — other pool systems get the
    // real RNG (they need uuid() etc.).
    const realGetSystemRNG = RNGRegistry.getSystemRNG.bind(RNGRegistry);
    vi.spyOn(RNGRegistry, "getSystemRNG").mockImplementation(
      (w, system, cadence) =>
        cadence?.startsWith("withdraw_")
          ? ({ next: () => 0.0001, bool: () => true } as unknown as ReturnType<
              typeof RNGRegistry.getSystemRNG
            >)
          : realGetSystemRNG(w, system, cadence)
    );

    const impact = tickWeekTalentPool(world);
    const resolved = resolveImpacts(world, [impact]);

    // Withdrawn candidates are deleted, not retained as residue — the aging-drift
    // fix removes the record entirely (indices were already the discoverability truth).
    expect(resolved.recruitment.talentPool!.candidates[oldId]).toBeUndefined();
    for (const pt of ["high_school", "university", "foreign"] as const) {
      expect(resolved.recruitment.talentPool!.pools[pt].candidatesVisible).not.toContain(oldId);
      expect(resolved.recruitment.talentPool!.pools[pt].candidatesHidden).not.toContain(oldId);
    }
    expect(resolved.recruitment.talentPool!.candidates[youngId].availabilityState).toBe("available");
    expect(resolved.recruitment.talentPool!.pools.high_school.candidatesVisible).toContain(youngId);
  });

  it("foreign candidates withdraw on a +3 shifted curve — a 20yo foreigner stays", () => {
    const world = buildWorldWithHiddenPool({
      activeCount: 500,
      populationTarget: 500,
      hiddenPerPool: 0,
    });
    const tp = world.recruitment.talentPool!;

    // Foreign recruits generate at 18-22 by design — a 20yo foreigner must
    // not drain on the domestic curve (eff age 17 < soft 19 → never rolls).
    const foreignId = "cand-foreign-20";
    tp.candidates[foreignId] = MockFactory.createCandidate(foreignId as Id, {
      candidateId: foreignId as Id,
      birthYear: 2006,
      availabilityState: "available",
      poolType: "foreign",
      nationality: "Mongolia",
    });
    // Same-age domestic at 20 → mid band — withdraws on the forced roll.
    const domesticId = "cand-domestic-20";
    tp.candidates[domesticId] = MockFactory.createCandidate(domesticId as Id, {
      candidateId: domesticId as Id,
      birthYear: 2006,
      availabilityState: "available",
      poolType: "high_school",
    });
    tp.pools.foreign.candidatesVisible = [foreignId];
    tp.pools.high_school.candidatesVisible = [domesticId];

    const realGetSystemRNG = RNGRegistry.getSystemRNG.bind(RNGRegistry);
    vi.spyOn(RNGRegistry, "getSystemRNG").mockImplementation(
      (w, system, cadence) =>
        cadence?.startsWith("withdraw_")
          ? ({ next: () => 0.0001, bool: () => true } as unknown as ReturnType<
              typeof RNGRegistry.getSystemRNG
            >)
          : realGetSystemRNG(w, system, cadence)
    );

    const impact = tickWeekTalentPool(world);
    const resolved = resolveImpacts(world, [impact]);

    expect(resolved.recruitment.talentPool!.candidates[domesticId]).toBeUndefined();
    expect(resolved.recruitment.talentPool!.candidates[foreignId].availabilityState).toBe("available");
    expect(resolved.recruitment.talentPool!.pools.foreign.candidatesVisible).toContain(foreignId);
  });
});

describe("tickWeekTalentPool - emergency logging", () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it("warns via Logger when emergency demographic floor triggers and moves candidates", () => {
    // gap=0 keeps the passive reveal at its 20–30/pool baseline, leaving
    // hidden candidates for the emergency dump to move — the warn fires only
    // when the dump actually moved candidates.
    const world = buildWorldWithHiddenPool({
      activeCount: 300, // below TOTAL_ACTIVE_THRESHOLD (450)
      populationTarget: 300, // gap=0 → baseline reveal only; emergency does the moving
      hiddenPerPool: 50,
    });

    tickWeekTalentPool(world);

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("Emergency"),
      "Recruitment",
      undefined
    );
  });

  it("does not warn when the hidden pools are already drained", () => {
    // Below-threshold population but nothing to move — the warn is gated on
    // moved > 0, so an exhausted hidden pool must not spam the log.
    const world = buildWorldWithHiddenPool({
      activeCount: 300,
      populationTarget: 300,
      hiddenPerPool: 10, // drained entirely by the 20–30 baseline reveal
    });

    tickWeekTalentPool(world);

    expect(warnSpy).not.toHaveBeenCalledWith(expect.stringContaining("Emergency"), "Recruitment");
  });

  it("does not warn when population is above emergency threshold", () => {
    const world = buildWorldWithHiddenPool({
      activeCount: 600, // above TOTAL_ACTIVE_THRESHOLD (450) — no emergency
      populationTarget: 950,
      hiddenPerPool: 50,
    });

    tickWeekTalentPool(world);

    expect(warnSpy).not.toHaveBeenCalledWith(expect.stringContaining("Emergency"), "Recruitment");
  });
});
