import { describe, it, expect } from "vitest";
import { advanceOneDay, advanceDaysFast } from "@/engine/tick/tickDaily";
import { createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";

/**
 * Batch preflight (B1.1) — advanceDaysFast ≡ N × advanceOneDay equivalence.
 *
 * THE CONTRACT under test, stated precisely because the predecessor test in
 * tests/slow/ mis-specified it: inside non-`active_basho` phases
 * `advanceDaysFast` unconditionally skips daily micro-phases (the caller's
 * `skipDailyMicroPhases` option is overridden — see tickDaily.ts), so the
 * equivalence is
 *
 *   advanceDaysFast(world, N) ≡ N × advanceOneDay(world, { skipDailyMicroPhases: true })
 *
 * for calendar state. In `active_basho` the contract is vacuous: every basho
 * day is a pipeline boundary (`safeBatch` is always 1), fast advance runs
 * daily micro there by design, and fast ≡ sequential by construction.
 *
 * The old generated-world comparison was retired because it compared unlike
 * execution semantics: sequential ticks with micro skipped EVERYWHERE vs fast
 * advance running micro inside active_basho. Fatigue/condition feed bout
 * physics, so the worlds diverged in bout outcomes → crisis timing →
 * gate-blocking histories → currentWeek. That divergence is expected
 * semantics, not an engine defect — the like-for-like pure-interim control
 * converges exactly, and the matrix below pins it.
 *
 * Fixture strategy: bare createWorldFixture worlds in a long uninterrupted
 * interim (interimDaysRemaining 90 — high enough that no phase transition
 * fires inside the window, while still exercising the batch-vs-sequential
 * decrement arithmetic). Cheap enough for the unit tier: empty maps make
 * each weekly pipeline a no-op scan.
 */

function makeInterimWorld(overrides: Parameters<typeof createWorldFixture>[0] = {}): WorldState {
  return createWorldFixture({
    runtime: { interimDaysRemaining: 90 },
    ...overrides,
  });
}

function advanceSequentially(world: WorldState, n: number): WorldState {
  let w = world;
  for (let i = 0; i < n; i++) {
    w = advanceOneDay(w, { skipDailyMicroPhases: true });
  }
  return w;
}

function expectCalendarEquivalence(fast: WorldState, seq: WorldState): void {
  expect(fast.calendar).toEqual(seq.calendar);
  expect(fast.week).toBe(seq.week);
  expect(fast.dayIndexGlobal).toBe(seq.dayIndexGlobal);
  expect(fast.runtime.daysSinceLastWeeklyTick).toBe(seq.runtime.daysSinceLastWeeklyTick);
  expect(fast.runtime.interimDaysRemaining).toBe(seq.runtime.interimDaysRemaining);
  expect(fast.cyclePhase).toBe(seq.cyclePhase);
}

function expectEquivalenceRow(startWorld: () => WorldState, n: number): void {
  const fast = advanceDaysFast(startWorld(), n);
  const seq = advanceSequentially(startWorld(), n);
  expectCalendarEquivalence(fast, seq);
}

describe("advanceDaysFast ≡ N × advanceOneDay (batch preflight equivalence)", () => {
  it("exact weekly crossing (N=7) rolls the week exactly once and resets the counter", () => {
    expectEquivalenceRow(() => makeInterimWorld(), 7);
    const fast = advanceDaysFast(makeInterimWorld(), 7);
    // Counter evidence of exactly one weekly tick: reset to 0 on the gate day,
    // never re-incremented inside the window.
    expect(fast.runtime.daysSinceLastWeeklyTick).toBe(0);
    expect(fast.calendar!.currentWeek).toBe(2);
  });

  it("multi-week batch (N=30) crosses four weekly gates", () => {
    expectEquivalenceRow(() => makeInterimWorld(), 30);
  });

  it("mid-week counter start batches the partial week correctly", () => {
    expectEquivalenceRow(
      () => makeInterimWorld({ runtime: { interimDaysRemaining: 90, daysSinceLastWeeklyTick: 4 } }),
      12
    );
  });

  it("month-boundary crossing defers monthly work into the weekly gate identically", () => {
    expectEquivalenceRow(
      () =>
        makeInterimWorld({
          calendar: { year: 2026, month: 1, currentDay: 28, currentWeek: 1 },
        }),
      12
    );
  });

  it("year-boundary crossing folds the deferred year boundary into the same weekly tick", () => {
    expectEquivalenceRow(
      () =>
        makeInterimWorld({
          calendar: { year: 2026, month: 12, currentDay: 27, currentWeek: 50 },
          week: 50,
        }),
      14
    );
  });

  it("blocked gate: chronic crisis pins the counter at the threshold and the week rolls exactly once", () => {
    // A blocking pendingCrisis swallows every tick after preflight
    // (shouldBlockTick): the day is consumed, the weekly pipeline never runs,
    // and haltBlockedTick pins daysSinceLastWeeklyTick at the threshold so the
    // first unblocked tick still fires the gate — without re-rolling the week
    // per blocked day (the historical runaway-week bug this design fixed).
    const startWorld = () =>
      makeInterimWorld({
        runtime: { interimDaysRemaining: 90, daysSinceLastWeeklyTick: 3 },
        decisions: {
          pendingCrisis: {
            id: "test-blocking-crisis",
            title: "Blocking crisis",
            description: "pins the weekly gate open",
            options: [],
          },
        },
      });
    const n = 10;
    const fast = advanceDaysFast(startWorld(), n);
    const seq = advanceSequentially(startWorld(), n);

    expectCalendarEquivalence(fast, seq);
    // Blocking invariants on both paths: exactly one week roll (the single
    // exact === threshold crossing), counter pinned at 7, gate never fired
    // (counter never reset to 0).
    for (const w of [fast, seq]) {
      expect(w.calendar!.currentWeek).toBe(2);
      expect(w.runtime.daysSinceLastWeeklyTick).toBe(7);
    }
  });

  it("advanceDaysFast(1) is exactly advanceOneDay with skipped micro", () => {
    const fast = advanceDaysFast(makeInterimWorld(), 1);
    const seq = advanceSequentially(makeInterimWorld(), 1);
    expectCalendarEquivalence(fast, seq);
  });
});
