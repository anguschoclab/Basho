/**
 * legSubstrate.test.ts — contract tests for the leg-load derivation and the
 * discrete step cadence (per-leg substrate layer C2).
 *
 * The step cycle gives the engine locomotion timing — which foot is light,
 * when — that the ankle/leg-pick family (susotori, ketaguri, kirikashi)
 * physically keys on. The leg-load derivation splits weight across the
 * lead/trailing legs from signed lean geometry, the prerequisite for the
 * loaded-leg trips (sotogake, uchigake) whose targets must be weight-bearing
 * to be attackable.
 *
 * Neutrality: both channels are derivations/accumulations over state that
 * already exists — no rng consumption, no consumers until C3 — so production
 * behavior is invariant by construction (the distribution measurement is the
 * empirical backstop, not a unit test).
 */
import { describe, it, expect } from "vitest";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";
import { initEngineStateV2 } from "@/engine/bout/physics/initState";
import { initPhysicalBody, leadLegLoad } from "@/engine/bout/boutSpatial";
import { integrateLateralClampDecaySync } from "@/engine/bout/physics/battleShared";
import { buildSpatialContext } from "@/engine/bout/kimariteClassifier";
import type {
  EngineStateV2,
  PushBattleState,
} from "@/engine/types/combat-spatial";

const BOUT = { id: "leg-1", day: 1, rikishiEastId: "e1", rikishiWestId: "w1" };

function makeState() {
  const east = createRikishiFixture("e1");
  const west = createRikishiFixture("w1");
  const st = initEngineStateV2(BOUT, east, west);
  const push = {
    contestLine: 0,
    eastForce: 50,
    westForce: 50,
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
  } as PushBattleState;
  return { east, west, st, push };
}

describe("leadLegLoad — analytic derivation from lean geometry", () => {
  it("T-C2a-i: upright body (zero lean) splits weight evenly", () => {
    const body = initPhysicalBody(createRikishiFixture("e1"), "east");
    body.forwardLean = 0;
    expect(leadLegLoad(body)).toBeCloseTo(0.5, 6);
  });

  it("T-C2a-ii: forward lean loads the leading leg — linear across the spread", () => {
    const body = initPhysicalBody(createRikishiFixture("e1"), "east");
    body.footSpread = 0.4;
    body.forwardLean = 0.1;
    // 0.5 + 0.1/0.4 = 0.75
    expect(leadLegLoad(body)).toBeCloseTo(0.75, 6);
  });

  it("T-C2a-iii: monotonic in lean", () => {
    const body = initPhysicalBody(createRikishiFixture("e1"), "east");
    body.footSpread = 0.4;
    const loads = [-0.15, -0.05, 0, 0.05, 0.15].map((lean) => {
      body.forwardLean = lean;
      return leadLegLoad(body);
    });
    for (let i = 1; i < loads.length; i++) {
      expect(loads[i]).toBeGreaterThan(loads[i - 1]);
    }
  });

  it("T-C2a-iv: clamps at the falling edges — full lead load forward, zero backward", () => {
    const body = initPhysicalBody(createRikishiFixture("e1"), "east");
    body.footSpread = 0.4;
    body.forwardLean = 0.2; // half-spread — the forward falling edge
    expect(leadLegLoad(body)).toBeCloseTo(1.0, 6);
    body.forwardLean = 0.5; // beyond the edge — still clamped
    expect(leadLegLoad(body)).toBe(1);
    body.forwardLean = -0.2;
    expect(leadLegLoad(body)).toBeCloseTo(0, 6);
    body.forwardLean = -0.5;
    expect(leadLegLoad(body)).toBe(0);
  });
});

describe("step cadence — displacement accumulation in the shared sync", () => {
  it("T-C2b-i: a step completes after STEP_LENGTH (0.5m) of accumulated displacement", () => {
    const { st, push } = makeState();
    // baseline-establishing first sync accumulates nothing
    integrateLateralClampDecaySync(st, push);
    expect(st.east.stepParity).toBe(0);
    // advance the lead foot 0.125m per tick (binary-exact — 0.1 would hit
    // float accumulation noise exactly at the crossing boundary) — crossing
    // after 4 ticks
    for (let i = 0; i < 3; i++) {
      push.eastLeadFoot += 0.125;
      integrateLateralClampDecaySync(st, push);
      expect(st.east.stepParity).toBe(0);
    }
    push.eastLeadFoot += 0.125;
    integrateLateralClampDecaySync(st, push);
    expect(st.east.stepParity).toBe(1);
  });

  it("T-C2b-ii: parity alternates on successive steps", () => {
    const { st, push } = makeState();
    integrateLateralClampDecaySync(st, push);
    const stepOnce = () => {
      for (let i = 0; i < 4; i++) {
        push.eastLeadFoot += 0.125;
        integrateLateralClampDecaySync(st, push);
      }
    };
    stepOnce();
    expect(st.east.stepParity).toBe(1);
    stepOnce();
    expect(st.east.stepParity).toBe(0);
    stepOnce();
    expect(st.east.stepParity).toBe(1);
  });

  it("T-C2b-iii: fast drives (displacement >= step length per tick) still track parity — no degenerate saturation", () => {
    const { st, push } = makeState();
    integrateLateralClampDecaySync(st, push);
    // 0.6m per tick — more than one step length per tick
    push.eastLeadFoot += 0.6;
    integrateLateralClampDecaySync(st, push);
    expect(st.east.stepParity).toBe(1);
    push.eastLeadFoot += 0.6;
    integrateLateralClampDecaySync(st, push);
    expect(st.east.stepParity).toBe(0);
    // phase must stay in [0,1) regardless of rate
    expect(st.east.stepPhase).toBeGreaterThanOrEqual(0);
    expect(st.east.stepPhase).toBeLessThan(1);
  });

  it("T-C2b-iv: backward displacement steps too — cadence is direction-agnostic", () => {
    const { st, push } = makeState();
    integrateLateralClampDecaySync(st, push);
    for (let i = 0; i < 4; i++) {
      push.eastLeadFoot -= 0.125; // retreating
      integrateLateralClampDecaySync(st, push);
    }
    expect(st.east.stepParity).toBe(1);
  });

  it("T-C2b-v: the initial placement jump does not count as locomotion", () => {
    const { st, push } = makeState();
    // bodies initialize at x=0 but tachiai placement puts feet at ±0.7 —
    // the first sync must establish the baseline, not accumulate a phantom step
    push.eastLeadFoot = -0.7;
    push.westLeadFoot = 0.7;
    integrateLateralClampDecaySync(st, push);
    expect(st.east.stepPhase).toBe(0);
    expect(st.east.stepParity).toBe(0);
    expect(st.west.stepPhase).toBe(0);
  });
});

describe("SpatialBoutContext plumbing", () => {
  it("T-C2c: step phase/parity and leg load propagate into the window-eval context", () => {
    const { st, push } = makeState();
    push.eastLeadFoot = -0.7;
    push.westLeadFoot = 0.7;
    integrateLateralClampDecaySync(st, push);
    for (let i = 0; i < 3; i++) {
      push.eastLeadFoot -= 0.1;
      integrateLateralClampDecaySync(st, push);
    }
    st.east.forwardLean = 0.1;
    const ctx = buildSpatialContext(st, push, null);
    expect(ctx.eastStepPhase).toBeCloseTo(st.east.stepPhase, 6);
    expect(ctx.eastStepParity).toBe(st.east.stepParity);
    expect(ctx.eastLeadLegLoad).toBeCloseTo(leadLegLoad(st.east), 6);
    expect(ctx.westStepPhase).toBe(st.west.stepPhase);
    expect(ctx.westLeadLegLoad).toBeCloseTo(leadLegLoad(st.west), 6);
  });
});
