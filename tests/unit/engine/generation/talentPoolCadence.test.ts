/**
 * talentPoolCadence.test.ts
 * =========================
 * T5/T7 — fortnightly talent-pool refresh cadence.
 *
 * The refresh must follow the *rolling weekly-tick cadence* (elapsed weeks
 * since the last refresh), never the absolute calendar (`dayIndex % 14`).
 * Interactive decision halts displace weekly ticks off the pristine
 * day-7/14/21 phase permanently — blocked days still consume dayIndexGlobal
 * while the weekly counter holds at threshold — so an absolute divisibility
 * gate can never fire again after a single displacement (observed e2e:
 * search-oyakata pools empty forever, world frozen at the senshuraku wall).
 *
 * These tests pin:
 *  T5a — refresh fires when >= 2 weeks elapsed even on a non-%14 dayIndex
 *  T5b — refresh does NOT fire when < 2 weeks elapsed, even on a %14 dayIndex
 *  T5c — pristine-play parity: week 3 / day 14 / last refresh week 1 fires
 *        (the legacy aligned case — behavior must not change in halt-free play)
 *  T7  — empty-pipeline self-heal: a fully drained pipeline reseeds
 *        immediately regardless of cadence
 */

import { describe, it, expect } from "vitest";
import { tickWeekTalentPool } from "@/engine/generation/TalentPoolMaintenance";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import { MockFactory } from "@tests/helpers/utils/MockFactory";
import { createWorldFixture as makeMockWorld, createCandidate } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { TalentPoolWorldState } from "@/engine/types/talent";
import type { Id } from "@/engine/types/common";

function candidateCount(world: WorldState): number {
  return Object.keys(world.recruitment.talentPool?.candidates ?? {}).length;
}

/** Pool state whose every pool carries the same lastRefreshWeek stamp. */
function poolWithStamp(
  lastRefreshWeek: number,
  opts: { seedOneCandidate?: boolean } = {}
): TalentPoolWorldState {
  const tp = MockFactory.createTalentPool();
  for (const pt of ["high_school", "university", "foreign"] as const) {
    tp.pools[pt].lastRefreshWeek = lastRefreshWeek;
  }
  if (opts.seedOneCandidate) {
    // A single young recruit keeps the pipeline non-empty (self-heal must not
    // fire) without interacting with withdrawal bands (age 14 in 2026).
    const id = "cand-seed-1";
    tp.candidates[id] = createCandidate(id as Id, {
      candidateId: id as Id,
      birthYear: 2012,
      availabilityState: "available",
    });
    tp.pools.high_school.candidatesHidden = [id];
  }
  return tp;
}

function buildWorld(
  week: number,
  dayIndexGlobal: number,
  talentPool: TalentPoolWorldState
): WorldState {
  // activeRikishiIds empty → the emergency demographic floor dumps hidden to
  // visible. That only moves ids between indices; it never creates candidate
  // records, so candidate-count assertions are unaffected.
  return makeMockWorld({
    week,
    dayIndexGlobal,
    cyclePhase: "interim",
    recruitment: { talentPool },
  });
}

describe("tickWeekTalentPool — rolling fortnightly cadence (T5)", () => {
  it("T5a: refreshes when 2+ weeks elapsed even on a non-%14 dayIndex (halt-displaced gate)", () => {
    // The displaced-tick case: the weekly pipeline runs on day 15 (15 % 14 = 1)
    // because a blocking decision suppressed the day-14 gate. The absolute
    // divisibility gate never fires here — the regression this test pins.
    const world = buildWorld(3, 15, poolWithStamp(1, { seedOneCandidate: true }));

    const before = candidateCount(world);
    const resolved = resolveImpacts(world, [tickWeekTalentPool(world)]);

    expect(
      candidateCount(resolved),
      "week 3 with lastRefreshWeek 1 (gap 2) must refresh even though dayIndex 15 % 14 !== 0"
    ).toBeGreaterThan(before);
  });

  it("T5b: does not refresh when fewer than 2 weeks elapsed, even on a %14 dayIndex", () => {
    // Inverse guard: day 14 IS divisible by 14 — the legacy gate fires here —
    // but only one week elapsed since the last refresh. The cadence must be
    // elapsed-weeks, not calendar divisibility.
    const world = buildWorld(2, 14, poolWithStamp(1, { seedOneCandidate: true }));

    const before = candidateCount(world);
    const resolved = resolveImpacts(world, [tickWeekTalentPool(world)]);

    expect(
      candidateCount(resolved),
      "week 2 with lastRefreshWeek 1 (gap 1) must not refresh, even though dayIndex 14 % 14 === 0"
    ).toBe(before);
  });

  it("T5c: pristine-play parity — week 3 / day 14 / last refresh week 1 still refreshes", () => {
    // The legacy aligned case: in halt-free play the week-3 weekly tick lands
    // exactly on day 14. Both gates fire here; the fix must preserve it.
    const world = buildWorld(3, 14, poolWithStamp(1, { seedOneCandidate: true }));

    const before = candidateCount(world);
    const resolved = resolveImpacts(world, [tickWeekTalentPool(world)]);

    expect(candidateCount(resolved)).toBeGreaterThan(before);
  });

  it("stamps lastRefreshWeek on every pool when the refresh fires", () => {
    const world = buildWorld(3, 15, poolWithStamp(1, { seedOneCandidate: true }));

    const resolved = resolveImpacts(world, [tickWeekTalentPool(world)]);

    for (const pt of ["high_school", "university", "foreign"] as const) {
      expect(resolved.recruitment.talentPool!.pools[pt].lastRefreshWeek).toBe(3);
    }
  });
});

describe("tickWeekTalentPool — empty-pipeline self-heal (T7)", () => {
  it("reseeds immediately when every pool index is empty at week >= 3, regardless of cadence", () => {
    // Pathological mid-game drain: the cadence is not due (lastRefreshWeek ==
    // current week) yet the pipeline holds zero candidates anywhere — e.g.
    // the emergency floor dumped all hidden into a visible pool that then
    // withdrew en masse. A recruitment pipeline that can never produce
    // candidates again is a dead save; the weekly tick must reseed.
    // The week >= 3 gate keeps the virgin pre-first-refresh pipeline on the
    // legacy cadence, so pristine-play refresh timing is exactly preserved.
    // dayIndex 22 % 14 !== 0 — the legacy gate cannot fire here, so this is
    // RED pre-fix for the right reason.
    const world = buildWorld(4, 22, poolWithStamp(4)); // no seeded candidate — fully empty

    const resolved = resolveImpacts(world, [tickWeekTalentPool(world)]);

    expect(
      candidateCount(resolved),
      "fully empty pipeline at week >= 3 must reseed even when the fortnightly cadence is not due"
    ).toBeGreaterThan(0);
  });

  it("does not reseed the virgin pipeline before week 3 (pristine-play parity)", () => {
    // Pre-first-refresh emptiness is the legitimate genesis state, not a
    // pathological drain: firing here would shift the entire refresh stream
    // off the legacy week-3/5/7 parity. The cadence alone governs seeding.
    const world = buildWorld(2, 8, poolWithStamp(1)); // empty, cadence gap 1

    const resolved = resolveImpacts(world, [tickWeekTalentPool(world)]);

    expect(candidateCount(resolved)).toBe(0);
  });

  it("does not reseed off-cadence while any candidate remains in the pipeline", () => {
    const world = buildWorld(4, 22, poolWithStamp(4, { seedOneCandidate: true }));

    const before = candidateCount(world);
    const resolved = resolveImpacts(world, [tickWeekTalentPool(world)]);

    expect(candidateCount(resolved)).toBe(before);
  });
});
