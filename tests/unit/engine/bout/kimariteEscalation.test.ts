/**
 * kimariteEscalation.test.ts — D18.2 contract tests for state-conditional
 * finish selection (the escalation mechanism).
 *
 * Defect class under test: instantaneous-gate composition admits kimedashi /
 * abisetaoshi windows at physically-correct but frequency-flat rates — inside
 * the window, selection is weighted purely by static target frequencies, so a
 * fully-established arm lock produces kimedashi no more often than a marginal
 * inside touch. Real finishes are state-conditional: the deeper the lock, the
 * more the finish dominates the selection competition.
 *
 * Mechanism contract under test:
 *  - strategies may carry an optional `stateEscalation` hook returning a
 *    weight multiplier from live bout state; strategies without it weight
 *    exactly as before (neutral default — pinned exactly);
 *  - escalation applies AFTER the full existing multiplier stack
 *    (division/meta/tone/tactic/favored/archetype/grip);
 *  - a fully-established lock flips kimedashi to dominance over yorikiri
 *    (the inversion the mechanism exists to create); marginal inside states
 *    keep the pre-escalation frequency ordering (no dishonest production);
 *    iteration 4 adds the formation threshold — sub-threshold lock is
 *    exactly neutral — and the quadratic lift of the census-dominant
 *    mid-establishment band;
 *  - abisetaoshi mirrors: deeply-arched victim + forward-invested winner
 *    flips selection from kimetaoshi (the crush-family competitor, which
 *    holds the static edge 40:25);
 *  - hooks never leak: scenarios where no hook-carrying technique applies
 *    are bit-exact invariant to lock state;
 *  - east/west position invariance (documented asymmetry-bug history).
 *
 * RED verification: every test fails pre-implementation — no strategy carries
 * the hook and weightStrategies applies no escalation, so selection shares
 * sit at the flat static ordering (yorikiri outweighs kimedashi ~47x inside
 * makuuchi; kimetaoshi outweighs abisetaoshi 1.6x).
 *
 * Measurement approach: seeded-rng sampling. Each trial uses a fresh
 * SeededRNG(`sweep-N`) — deterministic across runs — while the outcome
 * distribution over N seeds measures true selection shares through the real
 * rng stream with no reversed draw-order algebra. The midfight gate (~0.15)
 * scales all outcomes uniformly, so trials must number in the thousands for
 * statistical power: at 2000 trials expect ~300 selections, share stddev
 * ~2-3% — the 0.7 dominance threshold sits many sigma from both the RED
 * baseline and the inversion target.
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
  KIMEDASHI_ESCALATION_CAP,
  ABISETAOSHI_ESCALATION_CAP,
} from "@/constants/engine/kimarite";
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

interface Scenario {
  east: Rikishi;
  west: Rikishi;
  st: EngineStateV2;
  belt: BeltBattleState;
  push: PushBattleState;
}

/**
 * East attacking west toward −x: west (victim) parked just inside the −x
 * tawara, east deep double-inside with torque dominance. East's applicable
 * set includes both yorikiri (victim at edge + torque advantage) and
 * kimedashi (morozashi inside lock grip, power 80 ≥ 65 tier); `armLock`
 * sets the establishment integrator level. Grip class is parameterizable so
 * the no-leak pin can close kimedashi's window with uwate.
 */
function edgeLockScenario(armLock: number, eastGripClass: "morozashi" | "uwate" = "morozashi"): Scenario {
  const east = strongRikishi("east");
  const west = averageRikishi("west");
  const belt = makeBeltBattleState({
    eastLeft: insideGrip(),
    eastRight: insideGrip(),
    westLeft: outsideGrip(),
    westRight: outsideGrip(),
    eastGripClass,
    westGripClass: "outside",
    eastDepth: "deep",
    westDepth: "standard",
    torqueEast: 20,
    torqueWest: 10,
    eastArmLock: armLock,
    westArmLock: 0,
  });
  const push = makePushBattleState({
    eastLeadFoot: -2.6,
    westLeadFoot: -3.6,
    eastForce: 60,
    westForce: 40,
  });
  const st = makeEngineStateV2({
    tick: 12,
    east: makePhysicalBody({ x: -2.6, leadingFootX: -2.6 }),
    west: makePhysicalBody({ x: -3.6, leadingFootX: -3.6, cogOffset: 0.05 }),
  });
  st.phase = { tag: "belt_battle", state: belt, push };
  return { east, west, st, belt, push };
}

/**
 * Center-ring crush scenario: victim mid-ring but backward-arched (negative
 * forwardLean pours weight onto the trailing leg), winner forward-invested.
 * Victim cogOffset 0.17 → derived balance 66, inside both crush gates
 * (kimetaoshi ≤ 70, abisetaoshi ≤ 74) but below the fall threshold. Both
 * kimetaoshi and abisetaoshi apply whenever the winner/victim load clauses
 * admit the latter.
 */
function crushScenario(opts: { winnerLean: number; victimLean: number }): Scenario {
  const east = strongRikishi("east");
  const west = averageRikishi("west");
  const belt = makeBeltBattleState({
    eastLeft: insideGrip(),
    eastRight: insideGrip(),
    westLeft: outsideGrip(),
    westRight: outsideGrip(),
    eastGripClass: "morozashi",
    westGripClass: "outside",
    eastDepth: "deep",
    westDepth: "standard",
    torqueEast: 18,
    torqueWest: 10,
  });
  const push = makePushBattleState({
    eastLeadFoot: -0.5,
    westLeadFoot: -1.3,
    eastForce: 60,
    westForce: 40,
  });
  const st = makeEngineStateV2({
    tick: 12,
    east: makePhysicalBody({ x: -0.5, leadingFootX: -0.5, forwardLean: opts.winnerLean }),
    west: makePhysicalBody({
      x: -1.3,
      leadingFootX: -1.3,
      forwardLean: opts.victimLean,
      cogOffset: 0.17,
    }),
  });
  st.phase = { tag: "belt_battle", state: belt, push };
  return { east, west, st, belt, push };
}

/**
 * Outcome distribution over seeded trials. Counts keyed by technique id for
 * EAST-attacker outcomes; west-attacker outcomes are counted under
 * "west:<id>" so conditioning on the attacker is explicit.
 */
function outcomeDistribution(scenario: () => Scenario, trials = TRIALS): Record<string, number> {
  const counts: Record<string, number> = {};
  for (let i = 0; i < trials; i++) {
    const fx = scenario();
    const rng = new SeededRNG(`sweep-${i}`);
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
    if (!result) {
      counts["none"] = (counts["none"] ?? 0) + 1;
      continue;
    }
    const key = result.side === "east" ? result.technique : `west:${result.technique}`;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

function share(counts: Record<string, number>, a: string, b: string): number {
  const na = counts[a] ?? 0;
  const nb = counts[b] ?? 0;
  if (na + nb === 0) return 0;
  return na / (na + nb);
}

describe("kimedashi escalation — dominance inversion", () => {
  it("a fully-established lock flips kimedashi to dominance over yorikiri", () => {
    const counts = outcomeDistribution(() => edgeLockScenario(1.0));
    expect(counts["kimedashi"] ?? 0).toBeGreaterThan(0);
    expect(share(counts, "kimedashi", "yorikiri")).toBeGreaterThan(0.7);
  });

  it("a marginal lock state preserves the pre-escalation frequency ordering — no dishonest production", () => {
    const counts = outcomeDistribution(() => edgeLockScenario(0.15));
    expect(counts["yorikiri"] ?? 0).toBeGreaterThan(0);
    expect(share(counts, "kimedashi", "yorikiri")).toBeLessThan(0.5);
  });

  it("zero establishment is exactly neutral — the flat static ordering holds", () => {
    const counts = outcomeDistribution(() => edgeLockScenario(0));
    expect(share(counts, "kimedashi", "yorikiri")).toBeLessThan(0.15);
  });

  it("escalation dominance is monotonic in establishment depth", () => {
    const low = outcomeDistribution(() => edgeLockScenario(0.3));
    const mid = outcomeDistribution(() => edgeLockScenario(0.6));
    const full = outcomeDistribution(() => edgeLockScenario(1.0));
    const sLow = share(low, "kimedashi", "yorikiri");
    const sMid = share(mid, "kimedashi", "yorikiri");
    const sFull = share(full, "kimedashi", "yorikiri");
    expect(sMid).toBeGreaterThan(sLow);
    expect(sFull).toBeGreaterThan(sMid);
  });
});

describe("kimedashi escalation — position invariance", () => {
  it("west-attacker mirror of the fully-established lock produces the same dominance", () => {
    // Mirror construction: west is the strong deep double-inside locker,
    // east the victim parked at the +x edge. Stats must mirror too —
    // kimedashi's power tier (≥65) is winner-side.
    const mirror = (): Scenario => {
      const east = averageRikishi("east");
      const west = strongRikishi("west");
      const belt = makeBeltBattleState({
        westLeft: insideGrip(),
        westRight: insideGrip(),
        eastLeft: outsideGrip(),
        eastRight: outsideGrip(),
        westGripClass: "morozashi",
        eastGripClass: "outside",
        westDepth: "deep",
        eastDepth: "standard",
        torqueWest: 20,
        torqueEast: 10,
        westArmLock: 1.0,
        eastArmLock: 0,
      });
      const push = makePushBattleState({
        westLeadFoot: 2.6,
        eastLeadFoot: 3.6,
        westForce: 60,
        eastForce: 40,
      });
      const st = makeEngineStateV2({
        tick: 12,
        west: makePhysicalBody({ x: 2.6, leadingFootX: 2.6 }),
        east: makePhysicalBody({ x: 3.6, leadingFootX: 3.6, cogOffset: 0.05 }),
      });
      st.phase = { tag: "belt_battle", state: belt, push };
      return { east, west, st, belt, push };
    };
    const counts = outcomeDistribution(mirror);
    const westKimedashi = counts["west:kimedashi"] ?? 0;
    const westYorikiri = counts["west:yorikiri"] ?? 0;
    expect(westKimedashi + westYorikiri).toBeGreaterThan(0);
    expect(westKimedashi / (westKimedashi + westYorikiri)).toBeGreaterThan(0.7);
  });
});

describe("abisetaoshi escalation — crush-family inversion", () => {
  it("deeply-arched victim + forward-invested winner flips abisetaoshi over kimetaoshi", () => {
    // Winner forward load: 0.5 + 0.12/0.4 = 0.8 (≥ 0.65 clause). Victim deep
    // arch: 0.5 − 0.1/0.4 = 0.25 (≤ 0.45 clause) — arched backward like a bow.
    const counts = outcomeDistribution(() =>
      crushScenario({ winnerLean: 0.12, victimLean: -0.1 })
    );
    expect(counts["abisetaoshi"] ?? 0).toBeGreaterThan(0);
    expect(share(counts, "abisetaoshi", "kimetaoshi")).toBeGreaterThan(0.6);
  });

  it("a victim barely inside the arch window keeps the kimetaoshi ordering — the curve stays honest at the margin", () => {
    // Victim load 0.5 − 0.03/0.4 = 0.425 — inside the ≤0.45 clause but at
    // its edge: the crush-window composition admits abisetaoshi yet the arch
    // is marginal, so escalation must stay modest and kimetaoshi's static
    // edge (40:25) preserved.
    const counts = outcomeDistribution(() =>
      crushScenario({ winnerLean: 0.12, victimLean: -0.03 })
    );
    expect(share(counts, "abisetaoshi", "kimetaoshi")).toBeLessThan(0.5);
  });
});

describe("kimedashi escalation — iteration-4 threshold curve", () => {
  it("sub-threshold lock is bit-exact neutral — a barely-forming clamp is no clamp at all", () => {
    // D18.4 iteration 4 curve shape: below the formation threshold the arm
    // still moves freely — physically there is no clamp — so the escalation
    // multiplier must be exactly 1 (neutral). Anything else produces
    // dishonest kimedashi off marginal inside touches. Bit-exact invariance
    // between lock 0.05 and lock 0 pins it through the public surface.
    const run = (lock: number): (string | null)[] => {
      const out: (string | null)[] = [];
      for (let i = 0; i < 400; i++) {
        const fx = edgeLockScenario(lock);
        const rng = new SeededRNG(`threshold-${i}`);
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
        out.push(result ? `${result.side}:${result.technique}` : null);
      }
      return out;
    };
    expect(run(0.05)).toEqual(run(0));
  });

  it("pairwise share is strictly ordered across the escalation band — curve shape pin", () => {
    // Curve-shape pin: the thresholded quadratic must produce strictly
    // increasing pairwise competitiveness as establishment deepens. Exact
    // share magnitudes are deliberately NOT pinned — the side-pick filter
    // (high-difficulty techniques lose the setup-time race more often) is
    // mechanism-real and suppresses kimedashi outcomes below naive weight
    // algebra in a way unit arithmetic cannot cleanly predict; in-vivo
    // production ratios are the convergence arbiter per the measurement
    // campaign. What must hold structurally: strict monotonic ordering with
    // meaningful separation — sub-threshold domination, marginal competition
    // at third-formation, and the deep band pulling clearly away.
    const sub = outcomeDistribution(() => edgeLockScenario(0.05));
    const third = outcomeDistribution(() => edgeLockScenario(0.3));
    const deep = outcomeDistribution(() => edgeLockScenario(0.6));
    const sSub = share(sub, "kimedashi", "yorikiri");
    const sThird = share(third, "kimedashi", "yorikiri");
    const sDeep = share(deep, "kimedashi", "yorikiri");
    // sub-threshold: exactly neutral — yorikiri dominates at the static ratio
    expect(sSub).toBeLessThan(0.15);
    // strict separation between adjacent bands — the lift is real, not noise
    expect(sThird).toBeGreaterThan(sSub + 0.1);
    expect(sDeep).toBeGreaterThan(sThird + 0.1);
    // deep band: kimedashi at least even in the two-way — half-plus-formed
    // clamp physically compromises the victim's power base
    expect(sDeep).toBeGreaterThan(0.5);
  });
});

describe("escalation mechanism — structural pins", () => {
  it("no leak: lock-state variation is bit-exact invariant when no hook-carrying technique applies", () => {
    // uwate grips the belt/back — kimedashi's inside-arm-lock condition
    // fails, so no escalation-carrying technique is in either side's
    // applicable set. Varying the lock integrator must then change NOTHING:
    // identical outcomes seed-by-seed. This is the exact neutral-default
    // pin — escalation can never leak outside the hook.
    const run = (lock: number): (string | null)[] => {
      const out: (string | null)[] = [];
      for (let i = 0; i < 400; i++) {
        const fx = edgeLockScenario(lock, "uwate");
        const rng = new SeededRNG(`leak-${i}`);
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
        out.push(result ? `${result.side}:${result.technique}` : null);
      }
      return out;
    };
    expect(run(1.0)).toEqual(run(0));
  });

  it("escalation applies after the existing multiplier stack — favored-kimarite interaction", () => {
    // Multiplicative-ordering pin (V27d): yorikiri favored boosts its weight
    // 1.5x BEFORE the kimedashi escalation applies — the behavioral pin:
    // even with yorikiri favored, full establishment still dominates because
    // the cap magnitude is sized to overcome realistic stacked multipliers
    // (yorikiri favored: 2368 × 1.5 = 3552 vs kimedashi cap escalation).
    const favored = (): Scenario => {
      const fx = edgeLockScenario(1.0);
      fx.east.favoredKimarite = ["yorikiri"];
      return fx;
    };
    const counts = outcomeDistribution(favored);
    expect(share(counts, "kimedashi", "yorikiri")).toBeGreaterThan(0.5);
  });

  it("both-sides-established interaction: no cross-contamination of side-keyed escalation", () => {
    // V27c: west ALSO fully established. East's escalation must key on
    // east's lock only — east's kimedashi dominance is unchanged by west's
    // lock state. (West's own outcomes are conditioned out of the share.)
    const both = (): Scenario => {
      const fx = edgeLockScenario(1.0);
      fx.belt.westArmLock = 1.0;
      return fx;
    };
    const counts = outcomeDistribution(both);
    expect(share(counts, "kimedashi", "yorikiri")).toBeGreaterThan(0.7);
  });

  it("escalation constants are sized per the V21 arithmetic — cap magnitude dominates realistic multiplier stacks", () => {
    // Constants-relationship guard: yorikiri's static weight advantage over
    // kimedashi inside makuuchi is ~47x (2960 × 0.8 kihon-penalty vs 50);
    // ~90% dominance needs an order of magnitude beyond it — cap order
    // ~500x. Abisetaoshi's crush-family gap is 1.6x, so its cap sits an
    // order below. This guards the arithmetic, not behavior — it fails if
    // someone rebalances the caps away from the census-derived sizing.
    expect(KIMEDASHI_ESCALATION_CAP).toBeGreaterThanOrEqual(200);
    expect(ABISETAOSHI_ESCALATION_CAP).toBeGreaterThanOrEqual(20);
    expect(ABISETAOSHI_ESCALATION_CAP).toBeLessThan(KIMEDASHI_ESCALATION_CAP);
  });
});
