/**
 * kimedashiLockConversion.test.ts — D18-tail contract tests for
 * lock-conditional conversion scaling.
 *
 * Defect class under test: conversion-when-selected is flat — priced purely
 * by execution difficulty (tech vs difficulty-5) — regardless of how deeply
 * the arm lock is established. That is physically backwards: the clamp IS
 * what makes the throw high-percentage. A fully-established arm lock pins
 * the victim's arms against their torso; execution difficulty stops being
 * the conversion bottleneck because there is no defense left to beat. A
 * marginal inside touch converts no better than the raw belt drive it
 * physically is. The residual decomposition in d18-lock-census.md isolates
 * this as the conversion gap (kimedashi 79% vs yorikiri 91% in vivo).
 *
 * Mechanism contract under test:
 *  1. Conversion interpolates toward the system success cap as the lock
 *     integrator rises: at full establishment (lock = ARM_LOCK_CAP) the
 *     victim cannot defend, so successProbability reaches exactly
 *     KIMARITE_SUCCESS_MAX regardless of technician skill.
 *  2. Below the lock-formation threshold there is physically no clamp —
 *     conversion is exactly the flat difficulty-priced value (exact-neutrality
 *     pin: no dishonest penalty, no dishonest lift).
 *  3. Monotonic in between: deeper lock converts better.
 *  4. Non-interference: techniques outside the arm-lock finish (yorikiri as
 *     the window-sharing control) are bit-invariant to lock state.
 *  5. East/west mirror symmetry (documented asymmetry-bug history).
 *
 * RED verification: pre-implementation, successProbability is the flat
 * base-formula value at every lock level, so the cap pin, the monotonicity
 * test, and the interpolation pin all fail; only the neutrality and
 * non-interference pins pass (they are regression guards).
 *
 * Methodology mirrors kimariteEscalation.test.ts: seeded-rng sweeps over the
 * real selection path — each trial a fresh SeededRNG(`convsweep-N`), the
 * outcome distribution measuring true behavior through the real rng stream.
 * The escalation mechanism is live in these fixtures, so kimedashi dominates
 * selection at high lock (exactly the production behavior) while low-lock
 * trials still yield a thin but nonzero kimedashi sample for the neutrality
 * pin — 2000 trials x ~15% midfight gate x both-sides evaluation is ample.
 */
import { describe, it, expect } from "vitest";
import { evaluateKimariteAttempt } from "@/engine/bout/kimariteClassifier";
import {
  createRikishiFixture,
  makeBeltBattleState,
  makeEngineStateV2,
  makePhysicalBody,
  makePushBattleState,
} from "@tests/helpers/utils/factoryCore";
import { SeededRNG } from "@/engine/core/rng";
import {
  KIMARITE_SUCCESS_MAX,
  KIMARITE_SUCCESS_BASE_SCALE,
  KIMARITE_MAKUUCHI_BOOST,
  KIMEDASHI_LOCK_FORMATION_THRESHOLD,
  DIFFICULTY_SCALE,
  DEFAULT_DIFFICULTY,
} from "@/constants/engine/kimarite";
import { ARM_LOCK_CAP } from "@/constants/engine/physics";
import type {
  BeltBattleState,
  HandGrip,
  EngineStateV2,
  PushBattleState,
} from "@/engine/types/combat-spatial";
import type { Rikishi } from "@/engine/types/rikishi";

const TRIALS = 2000;

function insideGrip(strength = 1): HandGrip {
  return { armReach: 0.3, isInside: true, leverArm: 0.4, gripStrength: strength, isBlocked: false };
}

function outsideGrip(strength = 1): HandGrip {
  return { armReach: 0.08, isInside: false, leverArm: 0.24, gripStrength: strength, isBlocked: false };
}

/** tech 50 attacker — base successProb exact: (50/(5*10))*0.8 = 0.8, +0.1
 *  makuuchi boost = 0.9 flat. */
function strongRikishi(id: string): Rikishi {
  return createRikishiFixture(id, {
    stats: { power: 80, speed: 50, balance: 50, technique: 50, mental: 50, stamina: 90 },
  });
}

function averageRikishi(id: string): Rikishi {
  return createRikishiFixture(id, {
    stats: { power: 50, speed: 50, balance: 50, technique: 50, mental: 50, stamina: 90 },
  });
}

/** The exact flat conversion the base formula prices for the fixture's
 *  tech-50 difficulty-5 makuuchi kimedashi attempt. */
const FLAT_BASE =
  Math.min(
    KIMARITE_SUCCESS_MAX,
    (50 / (DEFAULT_DIFFICULTY * DIFFICULTY_SCALE)) * KIMARITE_SUCCESS_BASE_SCALE
  ) + KIMARITE_MAKUUCHI_BOOST;

interface Scenario {
  east: Rikishi;
  west: Rikishi;
  st: EngineStateV2;
  belt: BeltBattleState;
  push: PushBattleState;
}

/** Mirror of the escalation test's edge-lock scenario: east attacking west
 *  toward −x, victim parked just inside the tawara, east deep double-inside
 *  morozashi with torque dominance. `armLock` sets the attacker's
 *  establishment integrator; `mirror` flips the attack to west-attacking-
 *  east for the symmetry pin. */
function edgeLockScenario(armLock: number, mirror = false): Scenario {
  const east = mirror ? averageRikishi("east") : strongRikishi("east");
  const west = mirror ? strongRikishi("west") : averageRikishi("west");
  const belt = mirror
    ? makeBeltBattleState({
        eastLeft: outsideGrip(),
        eastRight: outsideGrip(),
        westLeft: insideGrip(),
        westRight: insideGrip(),
        eastGripClass: "outside",
        westGripClass: "morozashi",
        eastDepth: "standard",
        westDepth: "deep",
        torqueEast: 10,
        torqueWest: 20,
        eastArmLock: 0,
        westArmLock: armLock,
      })
    : makeBeltBattleState({
        eastLeft: insideGrip(),
        eastRight: insideGrip(),
        westLeft: outsideGrip(),
        westRight: outsideGrip(),
        eastGripClass: "morozashi",
        westGripClass: "outside",
        eastDepth: "deep",
        westDepth: "standard",
        torqueEast: 20,
        torqueWest: 10,
        eastArmLock: armLock,
        westArmLock: 0,
      });
  const push = mirror
    ? makePushBattleState({
        eastLeadFoot: 3.6,
        westLeadFoot: 2.6,
        eastForce: 40,
        westForce: 60,
      })
    : makePushBattleState({
        eastLeadFoot: -2.6,
        westLeadFoot: -3.6,
        eastForce: 60,
        westForce: 40,
      });
  const st = mirror
    ? makeEngineStateV2({
        tick: 12,
        east: makePhysicalBody({ x: 3.6, leadingFootX: 3.6, cogOffset: 0.05 }),
        west: makePhysicalBody({ x: 2.6, leadingFootX: 2.6 }),
      })
    : makeEngineStateV2({
        tick: 12,
        east: makePhysicalBody({ x: -2.6, leadingFootX: -2.6 }),
        west: makePhysicalBody({ x: -3.6, leadingFootX: -3.6, cogOffset: 0.05 }),
      });
  st.phase = { tag: "belt_battle", state: belt, push };
  return { east, west, st, belt, push };
}

interface Sample {
  technique: string;
  side: string;
  successProbability: number;
}

/** Sweep the real selection path over seeded trials; collect every attempt. */
function collectAttempts(scenario: () => Scenario, trials = TRIALS): Sample[] {
  const out: Sample[] = [];
  for (let i = 0; i < trials; i++) {
    const fx = scenario();
    const rng = new SeededRNG(`convsweep-${i}`);
    const result = evaluateKimariteAttempt(
      fx.east,
      fx.west,
      fx.push,
      fx.belt,
      fx.st,
      rng,
      "makuuchi",
      { tone: "classic", drift: {} }
    );
    if (result) {
      out.push({
        technique: result.technique,
        side: result.side,
        successProbability: result.successProbability,
      });
    }
  }
  return out;
}

function kimedashiSamples(samples: Sample[], side: "east" | "west"): Sample[] {
  return samples.filter((s) => s.technique === "kimedashi" && s.side === side);
}

describe("D18-tail lock-conditional conversion scaling", () => {
  it("full establishment converts at exactly the system cap regardless of difficulty", () => {
    const samples = kimedashiSamples(collectAttempts(() => edgeLockScenario(ARM_LOCK_CAP)), "east");
    // Escalation dominance at full lock makes the sample ample.
    expect(samples.length).toBeGreaterThan(50);
    for (const s of samples) {
      expect(s.successProbability).toBe(KIMARITE_SUCCESS_MAX);
    }
  });

  it("sub-threshold lock conversion is exactly the flat difficulty-priced base", () => {
    const samples = kimedashiSamples(collectAttempts(() => edgeLockScenario(0)), "east");
    // Thin but nonzero — selection is frequency-flat at zero lock.
    expect(samples.length).toBeGreaterThan(0);
    for (const s of samples) {
      expect(s.successProbability).toBeCloseTo(FLAT_BASE, 10);
    }
  });

  it("half establishment interpolates exactly halfway to the cap (linear control-quality)", () => {
    const lock = KIMEDASHI_LOCK_FORMATION_THRESHOLD + (ARM_LOCK_CAP - KIMEDASHI_LOCK_FORMATION_THRESHOLD) / 2;
    const samples = kimedashiSamples(collectAttempts(() => edgeLockScenario(lock)), "east");
    expect(samples.length).toBeGreaterThan(20);
    const expected = FLAT_BASE + (KIMARITE_SUCCESS_MAX - FLAT_BASE) * 0.5;
    for (const s of samples) {
      expect(s.successProbability).toBeCloseTo(expected, 10);
    }
  });

  it("conversion is monotonic in lock establishment", () => {
    const mean = (lock: number) => {
      const samples = kimedashiSamples(collectAttempts(() => edgeLockScenario(lock), 1200), "east");
      expect(samples.length).toBeGreaterThan(10);
      return samples.reduce((a, s) => a + s.successProbability, 0) / samples.length;
    };
    const low = mean(0.25);
    const mid = mean(0.55);
    const high = mean(0.9);
    // Margins well above float-summation dust (~1e-15): the interpolation
    // deltas are 0.012 / 0.027 at these lock levels — flat conversion must
    // fail by orders of magnitude, not by rounding noise.
    expect(mid - low).toBeGreaterThan(0.005);
    expect(high - mid).toBeGreaterThan(0.01);
  });

  it("yorikiri conversion is invariant to the attacker's lock state", () => {
    // Selection FREQUENCY shifts with lock (escalation crowds yorikiri out),
    // so the populations differ in size — the pin is on the conversion VALUE
    // of every yorikiri attempt: same fixture, same deterministic difficulty
    // pricing, whatever the lock state. yorikiri carries no lock hook at all.
    const values = (lock: number) => {
      const samples = collectAttempts(() => edgeLockScenario(lock), 1200).filter(
        (s) => s.technique === "yorikiri" && s.side === "east"
      );
      return new Set(samples.map((s) => s.successProbability));
    };
    const atZero = values(0);
    const atFull = values(ARM_LOCK_CAP);
    // Deterministic fixture pricing — exactly one conversion value at zero
    // lock. At full lock yorikiri may be crowded out entirely (escalation
    // dominance); any sample that IS selected must price identically.
    expect(atZero.size).toBe(1);
    const flatValue = [...atZero][0];
    for (const v of atFull) expect(v).toBe(flatValue);
  });

  it("mirror symmetry: west-attacking east reaches the same cap at full lock", () => {
    const samples = kimedashiSamples(collectAttempts(() => edgeLockScenario(ARM_LOCK_CAP, true)), "west");
    expect(samples.length).toBeGreaterThan(50);
    for (const s of samples) {
      expect(s.successProbability).toBe(KIMARITE_SUCCESS_MAX);
    }
  });
});
