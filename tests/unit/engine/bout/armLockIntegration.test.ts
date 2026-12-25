/**
 * armLockIntegration.test.ts — D18.1 architectural contract tests for the
 * arm-lock quality substrate.
 *
 * Defect class under test: kimedashi/abisetaoshi frequency residuals are
 * mechanism-bound — selection can only key off instantaneous grip class
 * snapshots, so the finishes fire at whatever rate the instantaneous gate
 * admits rather than the rate at which a lock is genuinely *established*
 * over time. Real arm-lock finishes require sustained inside-depth control:
 * the attacker works the lock over tens of ticks, and a broken or degraded
 * grip collapses it quickly. No continuous signal captures that — the
 * substrate under test is a leaky integrator over grip geometry, following
 * the driveCommitment/forwardLean prior art (deterministic, no rng consumed).
 *
 * Contract under test:
 *  - accrual scales with inside-hand count and depth tier — strength-free
 *    since iteration 3 (positional leverage, not squeeze strength);
 *    shallow depth cannot work a lock at all;
 *  - loss is fast relative to establishment (erosion when the inside grip
 *    structure is gone);
 *  - east/west position invariance (mirrored inputs → mirrored outputs) —
 *    the repo has a documented asymmetry-bug history;
 *  - initBeltBattle zero-initializes the channels;
 *  - buildSpatialContext surfaces the scalars with correct side mapping and
 *    a zero fallback when no belt phase is active;
 *  - integration through scripted tickBeltBattle sequences accrues the lock
 *    only while inside-depth geometry persists.
 *
 * RED verification: every test in this file fails before implementation —
 * integrateArmLock does not exist, BeltBattleState has no arm-lock channels,
 * and buildSpatialContext does not surface them.
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("@/engine/bout/kimarite/kimariteStrategies", async (importOriginal) => {
  const orig = await importOriginal<typeof import("@/engine/bout/kimarite/kimariteStrategies")>();
  return { ...orig, KIMARITE_STRATEGIES: [] };
});

import { integrateArmLock } from "@/engine/bout/physics/battleShared";
import { initBeltBattle } from "@/engine/bout/boutGrip";
import { tickBeltBattle } from "@/engine/bout/physics/tickBeltBattle";
import { buildSpatialContext } from "@/engine/bout/kimariteClassifier";
import {
  createRikishiFixture,
  makeBeltBattleState,
  makeEngineStateV2,
  makePhysicalBody,
  makePushBattleState,
} from "@tests/helpers/utils/factoryCore";
import { SeededRNG } from "@/engine/core/rng";
import {
  ARM_LOCK_ACCRUAL_RATE,
  ARM_LOCK_DECAY,
  ARM_LOCK_CAP,
} from "@/constants/engine/physics";
import type { BeltBattleState, HandGrip } from "@/engine/types/combat-spatial";
import type { BoutLogEntry } from "@/engine/types/basho";

const META = { tone: "classic", drift: {} };

function insideGrip(strength = 1): HandGrip {
  return { armReach: 0.3, isInside: true, leverArm: 0.4, gripStrength: strength, isBlocked: false };
}

function outsideGrip(strength = 1): HandGrip {
  return { armReach: 0.08, isInside: false, leverArm: 0.24, gripStrength: strength, isBlocked: false };
}

/** Belt state with east holding both-inside deep grips, west outside. */
function lockedBelt(overrides: Partial<BeltBattleState> = {}): BeltBattleState {
  return makeBeltBattleState({
    eastLeft: insideGrip(),
    eastRight: insideGrip(),
    westLeft: outsideGrip(),
    westRight: outsideGrip(),
    eastGripClass: "morozashi",
    westGripClass: "outside",
    eastDepth: "deep",
    westDepth: "standard",
    ...overrides,
  });
}

describe("integrateArmLock — accrual arithmetic pins", () => {
  it("accrues at exactly ARM_LOCK_ACCRUAL_RATE per tick at full quality (deep, two inside, full strength)", () => {
    const belt = lockedBelt();
    integrateArmLock(belt);
    expect(belt.eastArmLock).toBeCloseTo(ARM_LOCK_ACCRUAL_RATE, 10);
  });

  it("accrues at the same rate in maemitsu as in deep", () => {
    const belt = lockedBelt({ eastDepth: "maemitsu" });
    integrateArmLock(belt);
    expect(belt.eastArmLock).toBeCloseTo(ARM_LOCK_ACCRUAL_RATE, 10);
  });

  it("accrues at quarter rate in standard depth", () => {
    const belt = lockedBelt({ eastDepth: "standard" });
    integrateArmLock(belt);
    expect(belt.eastArmLock).toBeCloseTo(ARM_LOCK_ACCRUAL_RATE * 0.25, 10);
  });

  it("does not accrue at all in shallow depth — a shallow touch cannot work a lock", () => {
    const belt = lockedBelt({ eastDepth: "shallow" });
    integrateArmLock(belt);
    expect(belt.eastArmLock).toBe(0);
  });

  it("accrues at half rate with only one inside hand", () => {
    const belt = lockedBelt({ eastLeft: outsideGrip() });
    integrateArmLock(belt);
    expect(belt.eastArmLock).toBeCloseTo(ARM_LOCK_ACCRUAL_RATE / 2, 10);
  });

  it("accrual is independent of grip-strength reserve — the clamp is positional leverage", () => {
    // D18.4 iteration 3: strength scaling was removed on measurement evidence.
    // In-vivo census showed 58% of window ticks at weak grip reserve — the
    // multiplicative strength factor throttled accrual to iteration-1 rates
    // exactly when the drive reaches the edge. Physically the double-count was
    // wrong: grip-strength reserve already prices into whether inside position
    // can be HELD (grips break through the grip system); once held, the
    // arm-lock clamp is skeletal leverage pinning the victim's arm against
    // their torso, not squeeze strength. Weak and strong grips accrue
    // identically given the position exists.
    const weak = lockedBelt({
      eastLeft: insideGrip(0.3),
      eastRight: insideGrip(0.3),
    });
    const strong = lockedBelt({
      eastLeft: insideGrip(1),
      eastRight: insideGrip(1),
    });
    integrateArmLock(weak);
    integrateArmLock(strong);
    expect(weak.eastArmLock).toBeCloseTo(ARM_LOCK_ACCRUAL_RATE, 10);
    expect(strong.eastArmLock).toBeCloseTo(ARM_LOCK_ACCRUAL_RATE, 10);
    expect(weak.eastArmLock).toBe(strong.eastArmLock);
  });

  it("saturates at ARM_LOCK_CAP rather than growing without bound", () => {
    const belt = lockedBelt();
    for (let i = 0; i < 200; i++) integrateArmLock(belt);
    expect(belt.eastArmLock).toBe(ARM_LOCK_CAP);
  });

  it("treats absent (null) hands as non-inside without crashing", () => {
    const belt = lockedBelt({ eastLeft: null, eastRight: null });
    integrateArmLock(belt);
    expect(belt.eastArmLock).toBe(0);
  });
});

describe("integrateArmLock — erosion pins", () => {
  it("erodes an established lock at ARM_LOCK_DECAY per tick while the grip degrades to shallow — depth loss bleeds the clamp even with inside structure intact", () => {
    // Mutation-gate remediation (D20 first live cycle): stryker survivors
    // proved this branch unpinned — depthFactor === 0 with inside grips
    // present. The state is reachable in vivo: a lock accrues while depth is
    // standard/deep, then the victim twists partway out and depth degrades
    // to shallow before the inside structure itself breaks. Without the pin,
    // deleting the decay branch entirely survived the suite.
    const belt = lockedBelt({ eastDepth: "shallow" });
    belt.eastArmLock = 0.6;
    integrateArmLock(belt);
    expect(belt.eastArmLock).toBeCloseTo(0.6 - ARM_LOCK_DECAY, 10);
  });

  it("decays at exactly ARM_LOCK_DECAY per tick once the inside structure is gone", () => {
    const belt = lockedBelt({ eastLeft: outsideGrip(), eastRight: outsideGrip() });
    belt.eastArmLock = 0.6;
    integrateArmLock(belt);
    expect(belt.eastArmLock).toBeCloseTo(0.6 - ARM_LOCK_DECAY, 10);
  });

  it("erodes a full lock to zero in ceil(ARM_LOCK_CAP / ARM_LOCK_DECAY) ticks — fast relative to establishment", () => {
    const belt = lockedBelt({ eastLeft: outsideGrip(), eastRight: outsideGrip() });
    belt.eastArmLock = ARM_LOCK_CAP;
    const expected = Math.ceil(ARM_LOCK_CAP / ARM_LOCK_DECAY);
    for (let i = 0; i < expected; i++) integrateArmLock(belt);
    expect(belt.eastArmLock).toBe(0);
    // …but not faster: one tick fewer must leave residue.
    const belt2 = lockedBelt({ eastLeft: outsideGrip(), eastRight: outsideGrip() });
    belt2.eastArmLock = ARM_LOCK_CAP;
    for (let i = 0; i < expected - 1; i++) integrateArmLock(belt2);
    expect(belt2.eastArmLock).toBeGreaterThan(0);
  });

  it("establishment is slow relative to erosion — realistic-quality accrual vs decay", () => {
    // Structural asymmetry pin in the census-validated realistic frame:
    // in-vivo windows are universally single-inside (morozashi never occurs
    // near the edge) — realistic accrual is roughly
    // RATE x 1 depth x 0.5 inside-factor = RATE/2. The
    // asymmetry claim: even realistic establishment takes multiples of the
    // erosion time — breaking the clamp undoes in a few beats what
    // positioning spent tens of ticks building. Constants-relationship
    // guard, not a behavior test — fails if someone rebalances the ratio.
    const realisticRate = ARM_LOCK_ACCRUAL_RATE * 0.5;
    const ticksToCap = Math.ceil(ARM_LOCK_CAP / realisticRate);
    const ticksToErode = Math.ceil(ARM_LOCK_CAP / ARM_LOCK_DECAY);
    expect(ticksToCap).toBeGreaterThan(ticksToErode * 2);
  });
});

describe("integrateArmLock — east/west position invariance", () => {
  it("mirrored inputs produce mirrored outputs", () => {
    const eastLocked = lockedBelt();
    integrateArmLock(eastLocked);

    // Mirror construction: west holds what east held, east holds what west held.
    const westLocked = makeBeltBattleState({
      westLeft: insideGrip(),
      westRight: insideGrip(),
      eastLeft: outsideGrip(),
      eastRight: outsideGrip(),
      westGripClass: "morozashi",
      eastGripClass: "outside",
      westDepth: "deep",
      eastDepth: "standard",
    });
    integrateArmLock(westLocked);

    expect(westLocked.westArmLock).toBeCloseTo(eastLocked.eastArmLock, 12);
    expect(westLocked.eastArmLock).toBeCloseTo(eastLocked.westArmLock, 12);
  });

  it("both sides can establish simultaneously — integrators are independent", () => {
    const belt = makeBeltBattleState({
      eastLeft: insideGrip(),
      eastRight: insideGrip(),
      westLeft: insideGrip(),
      westRight: insideGrip(),
      eastGripClass: "morozashi",
      westGripClass: "morozashi",
      eastDepth: "deep",
      westDepth: "deep",
    });
    integrateArmLock(belt);
    expect(belt.eastArmLock).toBeCloseTo(ARM_LOCK_ACCRUAL_RATE, 10);
    expect(belt.westArmLock).toBeCloseTo(ARM_LOCK_ACCRUAL_RATE, 10);
  });
});

describe("initBeltBattle — zero-init pin", () => {
  it("initializes both arm-lock channels to zero", () => {
    const rng = new SeededRNG("armlock-init");
    const east = createRikishiFixture("east", {});
    const west = createRikishiFixture("west", {});
    const belt = initBeltBattle(rng, east, west, "east");
    expect(belt.eastArmLock).toBe(0);
    expect(belt.westArmLock).toBe(0);
  });
});

describe("makeBeltBattleState factory — canonical construction pin", () => {
  it("zero-initializes arm-lock channels so physics pins stay honest", () => {
    const belt = makeBeltBattleState();
    expect(belt.eastArmLock).toBe(0);
    expect(belt.westArmLock).toBe(0);
  });
});

describe("buildSpatialContext — plumbing pins", () => {
  function contextFixture(beltOverrides: Partial<BeltBattleState> = {}) {
    const belt = makeBeltBattleState(beltOverrides);
    const push = makePushBattleState();
    const st = makeEngineStateV2({
      east: makePhysicalBody({ x: 0.7, leadingFootX: 0.7 }),
      west: makePhysicalBody({ x: -0.7, leadingFootX: -0.7 }),
    });
    st.phase = { tag: "belt_battle", state: belt, push };
    return { st, push, belt };
  }

  it("surfaces eastArmLock/westArmLock with correct side mapping", () => {
    const { st, push, belt } = contextFixture();
    belt.eastArmLock = 0.42;
    belt.westArmLock = 0.17;
    const ctx = buildSpatialContext(st, push, belt);
    expect(ctx.eastArmLock).toBeCloseTo(0.42, 10);
    expect(ctx.westArmLock).toBeCloseTo(0.17, 10);
  });

  it("falls back to zero when no belt state is active", () => {
    const { st, push } = contextFixture();
    const ctx = buildSpatialContext(st, push, null);
    expect(ctx.eastArmLock).toBe(0);
    expect(ctx.westArmLock).toBe(0);
  });
});

describe("tickBeltBattle integration — multi-tick scripted sequences", () => {
  function battleFixture(beltOverrides: Partial<BeltBattleState> = {}) {
    const east = createRikishiFixture("east", {
      stats: { power: 50, speed: 50, balance: 50, technique: 50, mental: 50, stamina: 90 },
    });
    const west = createRikishiFixture("west", {
      stats: { power: 50, speed: 50, balance: 50, technique: 50, mental: 50, stamina: 90 },
    });
    const belt = lockedBelt(beltOverrides);
    const push = makePushBattleState({
      eastForce: 50,
      westForce: 50,
      eastLeadFoot: 0.7,
      westLeadFoot: -0.7,
      eastMomentum: 50,
      westMomentum: 50,
    });
    const st = makeEngineStateV2({
      tick: 5,
      east: makePhysicalBody({ x: 0.7, leadingFootX: 0.7 }),
      west: makePhysicalBody({ x: -0.7, leadingFootX: -0.7 }),
    });
    st.phase = { tag: "belt_battle", state: belt, push };
    return { st, east, west, belt, push };
  }

  function tickN(fx: ReturnType<typeof battleFixture>, n: number): void {
    const rng = new SeededRNG("armlock-integration");
    const log: BoutLogEntry[] = [];
    for (let i = 0; i < n; i++) {
      const outcome = tickBeltBattle(rng, fx.east, fx.west, fx.st, log, "makuuchi", META);
      if (outcome) break;
      fx.st.tick++;
    }
  }

  it("accrues the attacker's lock over sustained inside-depth geometry", () => {
    const fx = battleFixture();
    // evolveGripGeometry mutates grips stochastically — run a short window
    // and require strict monotonic-ish accrual evidence: after 3 ticks the
    // integrator must have moved off zero if inside geometry survived. The
    // exact value is geometry-dependent, so the pin is directional plus a
    // hard upper bound at the full-quality rate.
    tickN(fx, 3);
    expect(fx.belt.eastArmLock).toBeGreaterThan(0);
    expect(fx.belt.eastArmLock).toBeLessThanOrEqual(ARM_LOCK_ACCRUAL_RATE * 3);
  });

  it("west's lock stays at zero while west holds outside grips", () => {
    const fx = battleFixture();
    tickN(fx, 3);
    expect(fx.belt.westArmLock).toBe(0);
  });

  it("integration is deterministic — identical seeds produce identical lock states", () => {
    const a = battleFixture();
    const b = battleFixture();
    const rngA = new SeededRNG("det-pin");
    const rngB = new SeededRNG("det-pin");
    const logA: BoutLogEntry[] = [];
    const logB: BoutLogEntry[] = [];
    for (let i = 0; i < 5; i++) {
      tickBeltBattle(rngA, a.east, a.west, a.st, logA, "makuuchi", META);
      tickBeltBattle(rngB, b.east, b.west, b.st, logB, "makuuchi", META);
      a.st.tick++;
      b.st.tick++;
    }
    expect(a.belt.eastArmLock).toBe(b.belt.eastArmLock);
    expect(a.belt.westArmLock).toBe(b.belt.westArmLock);
  });
});

describe("type-honesty pins", () => {
  it("BeltBattleState carries the channels as required numeric fields", () => {
    // Compile-level contract: the factory must produce them without casts.
    // Runtime echo so the test is not vacuous under esbuild type-stripping.
    const belt: BeltBattleState = makeBeltBattleState();
    expect(typeof belt.eastArmLock).toBe("number");
    expect(typeof belt.westArmLock).toBe("number");
  });

  it("integrateArmLock consumes no rng — the signature admits none", () => {
    // The integrator is a pure function of belt geometry by construction:
    // determinism is enforced structurally by the arity. Pin the arity so a
    // future refactor that threads rng through it fails loudly here.
    expect(integrateArmLock.length).toBe(1);
  });
});

