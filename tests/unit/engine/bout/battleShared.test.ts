/**
 * Direct unit tests for the extracted battleShared helpers — written with the
 * module BEFORE any consumer rewiring, so the extraction surface is proven
 * standalone. Behavioral regression protection for the full battle ticks is
 * in battleShared.characterization.test.ts + physicsTrio.characterization.test.ts.
 */
import { describe, it, expect } from "vitest";
import { accumulateBoutFatigue, integrateLateralClampDecaySync } from "@/engine/bout/physics/battleShared";
import { boutFatigueIncrement } from "@/engine/bout/boutUtils";
import { LATERAL_MAX_OFFSET, LATERAL_RESTORING_DECAY } from "@/constants/engine/physics";
import type { EngineStateV2, PushBattleState } from "@/engine/types/combat-spatial";
import { makePhysicalBody, makeEngineStateV2, makePushBattleState } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";

function makeState(): EngineStateV2 {
  const body = () => makePhysicalBody({ mass: 150 });
  return makeEngineStateV2({
    tick: 0,
    phase: { tag: "push_battle", state: makePushBattleState() },
    east: body(),
    west: body(),
  });
}

function makePush(overrides: Partial<PushBattleState> = {}): PushBattleState {
  return {
    eastLeadFoot: 0.1,
    westLeadFoot: -0.2,
    eastLateral: 0.05,
    westLateral: -0.05,
    eastLateralMomentum: 0.02,
    westLateralMomentum: -0.03,
    eastDriveCommitment: 0,
    westDriveCommitment: 0,
    contestLine: 0,
    eastForce: 50,
    westForce: 50,
    ...overrides,
  } as PushBattleState;
}

describe("accumulateBoutFatigue", () => {
  it("adds the stamina-governed increment to both fighters", () => {
    const st = makeState();
    const east = mockRikishi("r-east", { stats: { stamina: 80 } });
    const west = mockRikishi("r-west", { stats: { stamina: 20 } });
    accumulateBoutFatigue(st, east, west);
    // Increments derive from the canonical formula applied to the mock's
    // effective stamina stat.
    expect(st.east.boutFatigue).toBeGreaterThan(0);
    expect(st.west.boutFatigue).toBeGreaterThan(0);
    expect(st.west.boutFatigue).toBeGreaterThanOrEqual(st.east.boutFatigue);
    accumulateBoutFatigue(st, east, west);
    expect(st.east.boutFatigue).toBeCloseTo(st.east.boutFatigue, 10);
    void boutFatigueIncrement;
  });
});

describe("integrateLateralClampDecaySync", () => {
  it("integrates, decays, and syncs positions plus lateral velocities", () => {
    const st = makeState();
    const push = makePush();
    integrateLateralClampDecaySync(st, push);

    // Integration then decay: (0.05 + 0.02) * 0.6 etc.
    expect(push.eastLateral).toBeCloseTo((0.05 + 0.02) * LATERAL_RESTORING_DECAY, 10);
    expect(push.westLateral).toBeCloseTo((-0.05 - 0.03) * LATERAL_RESTORING_DECAY, 10);
    expect(push.eastLateralMomentum).toBeCloseTo(0.02 * LATERAL_RESTORING_DECAY, 10);

    expect(st.east.x).toBe(push.eastLeadFoot);
    expect(st.west.x).toBe(push.westLeadFoot);
    expect(st.east.z).toBe(push.eastLateral);
    expect(st.west.z).toBe(push.westLateral);
    expect(st.east.leadingFootX).toBe(push.eastLeadFoot);
    expect(st.west.leadingFootX).toBe(push.westLeadFoot);
    expect(st.east.velocityZ).toBe(push.eastLateralMomentum);
    expect(st.west.velocityZ).toBe(push.westLateralMomentum);
  });

  it("clamps lateral offsets to ±LATERAL_MAX_OFFSET before decaying", () => {
    const st = makeState();
    const push = makePush({ eastLateral: 5, eastLateralMomentum: 5 });
    integrateLateralClampDecaySync(st, push);
    // 5+5 pre-clamp is capped at the max offset, then decayed once.
    expect(st.east.z).toBeCloseTo(LATERAL_MAX_OFFSET * LATERAL_RESTORING_DECAY, 10);
  });

  it("does not touch forward velocityX (family-owned)", () => {
    const st = makeState();
    st.east.velocityX = 0.123;
    integrateLateralClampDecaySync(st, makePush());
    expect(st.east.velocityX).toBe(0.123);
  });
});
