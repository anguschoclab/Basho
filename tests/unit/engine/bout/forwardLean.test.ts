/**
 * forwardLean.test.ts — contract tests for the signed forward-lean substrate.
 *
 * The substrate gives PhysicalBody a signed lean channel (positive = toward the
 * opponent in each fighter's own attack frame) that cogOffset — an unsigned
 * instability magnitude — structurally cannot express. Without it the engine
 * cannot distinguish forward over-extension (pulldown vulnerability, front-
 * loaded legs) from backward overwhelm (push-out vulnerability, rear-loaded
 * legs), which is the prerequisite for per-leg weight modeling.
 *
 * Integration spec these tests pin:
 *  - push battle: dominant side integrates +|forceDiff| × rate (forward
 *    investment into the drive); victim integrates −|forceDiff| × rate
 *    (backward displacement under net incoming force — bracing effectiveness
 *    is already implicit in the net imbalance itself)
 *  - belt battle: same shape keyed on torque advantage
 *  - edge crisis: defender integrates backward lean ∝ pressure margin
 *  - uncontested ticks decay lean toward zero
 *  - magnitude clamped to ±KIMARITE-ish cap constant both directions
 *
 * rng-consumption: the integration is pure arithmetic over already-sampled
 * quantities (the jittered force diff, torque, pressure) — it must consume no
 * draws of its own. The pin for that is the byte-identical distribution
 * measurement, not a unit test: any added draw decorrelates the entire
 * downstream stream and shifts every technique count observably.
 */
import { describe, it, expect } from "vitest";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";
import { initEngineStateV2 } from "@/engine/bout/physics/initState";
import { tickPushBattle } from "@/engine/bout/physics/tickPushBattle";
import { tickBeltBattle } from "@/engine/bout/physics/tickBeltBattle";
import { initBeltBattle } from "@/engine/bout/boutGrip";
import { tickEdgeCrisis, buildEdgeCrisis } from "@/engine/bout/physics/edgeCrisis";
import { SeededRNG } from "@/engine/core/rng";
import { FORWARD_LEAN_CAP } from "@/constants/engine/physics";
import type {
  EngineStateV2,
  PushBattleState,
} from "@/engine/types/combat-spatial";

const BOUT = { id: "fl-1", day: 1, rikishiEastId: "e1", rikishiWestId: "w1" };
const DIVISION = "makuuchi" as const;
const META = { tone: "standard", drift: {} };

function pushPhase(
  eastForce: number,
  westForce: number
): Extract<EngineStateV2["phase"], { tag: "push_battle" }> {
  return {
    tag: "push_battle",
    state: {
      contestLine: 0,
      eastForce,
      westForce,
      eastLeadFoot: 0,
      westLeadFoot: 0,
      eastMomentum: 0,
      westMomentum: 0,
      eastLateral: 0,
      westLateral: 0,
      eastLateralMomentum: 0,
      westLateralMomentum: 0,
      eastDriveCommitment: 0,
      westDriveCommitment: 0,
    } as PushBattleState,
  };
}

function makePushState(eastForce: number, westForce: number) {
  const east = createRikishiFixture("e1");
  const west = createRikishiFixture("w1");
  const st = initEngineStateV2(BOUT, east, west);
  st.phase = pushPhase(eastForce, westForce);
  // mid-ring start so nothing resolves to rope exits during the probe ticks
  st.east.x = -0.5;
  st.west.x = 0.5;
  return { east, west, st };
}

function runPushTicks(
  east: ReturnType<typeof createRikishiFixture>,
  west: ReturnType<typeof createRikishiFixture>,
  st: EngineStateV2,
  ticks: number,
  seed = "lean-test"
) {
  const rng = new SeededRNG(seed);
  for (let i = 0; i < ticks; i++) {
    if (st.phase.tag !== "push_battle") break;
    const out = tickPushBattle(rng, east, west, st, [], DIVISION, META);
    if (out?.winner) break;
  }
}

describe("forwardLean substrate — push battle integration", () => {
  it("T-C1a: dominant east leans forward, victim west leans backward", () => {
    const { east, west, st } = makePushState(80, 40);
    runPushTicks(east, west, st, 5);
    expect(st.east.forwardLean).toBeGreaterThan(0);
    expect(st.west.forwardLean).toBeLessThan(0);
  });

  it("T-C1b: side symmetry — dominant west flips both signs", () => {
    const { east, west, st } = makePushState(40, 80);
    runPushTicks(east, west, st, 5);
    expect(st.west.forwardLean).toBeGreaterThan(0);
    expect(st.east.forwardLean).toBeLessThan(0);
  });

  it("T-C1c: uncontested ticks decay preset lean toward zero", () => {
    const { east, west, st } = makePushState(50, 50);
    st.east.forwardLean = 0.25;
    runPushTicks(east, west, st, 5);
    expect(Math.abs(st.east.forwardLean)).toBeLessThan(0.21);
  });

  it("T-C1d: sustained extreme imbalance produces lean that is nonzero but clamped", () => {
    const { east, west, st } = makePushState(100, 10);
    runPushTicks(east, west, st, 30);
    expect(Math.abs(st.west.forwardLean)).toBeGreaterThan(0);
    expect(Math.abs(st.west.forwardLean)).toBeLessThanOrEqual(FORWARD_LEAN_CAP);
    expect(Math.abs(st.east.forwardLean)).toBeLessThanOrEqual(FORWARD_LEAN_CAP);
  });
});

describe("forwardLean substrate — belt battle integration", () => {
  it("T-C1e: torque advantage leans the victim backward", () => {
    const east = createRikishiFixture("e1");
    const west = createRikishiFixture("w1");
    const st = initEngineStateV2(BOUT, east, west);
    const rng = new SeededRNG("lean-belt");
    const belt = initBeltBattle(rng, east, west, "east");
    st.phase = {
      tag: "belt_battle",
      state: belt,
      push: pushPhase(50, 50).state,
    };
    st.east.x = -0.5;
    st.west.x = 0.5;
    // force a decisive torque advantage for east
    belt.torqueEast = 80;
    belt.torqueWest = 30;
    for (let i = 0; i < 5; i++) {
      if (st.phase.tag !== "belt_battle") break;
      const out = tickBeltBattle(rng, east, west, st, [], DIVISION, META);
      if (out?.winner) break;
    }
    expect(st.west.forwardLean).toBeLessThan(0);
    expect(st.east.forwardLean).toBeGreaterThan(0);
  });
});

describe("forwardLean substrate — edge crisis integration", () => {
  it("T-C1f: pressured defender leans backward under crisis pressure", () => {
    const east = createRikishiFixture("e1");
    const west = createRikishiFixture("w1");
    const st = initEngineStateV2(BOUT, east, west);
    st.phase = pushPhase(60, 50);
    const push = st.phase.state;
    // west is the defender driven to the rope
    st.west.x = 3.9;
    st.east.x = 3.3;
    st.phase = buildEdgeCrisis("west", push, undefined, "push_battle", st);
    const rng = new SeededRNG("lean-crisis");
    for (let i = 0; i < 4; i++) {
      if (st.phase.tag !== "edge_crisis") break;
      const out = tickEdgeCrisis(rng, east, west, st, []);
      if (out?.winner) break;
    }
    expect(st.west.forwardLean).toBeLessThan(0);
  });
});
