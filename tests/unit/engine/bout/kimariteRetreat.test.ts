/**
 * kimariteRetreat.test.ts — D13-residuals WS2 architectural contracts for the
 * okuri- (rear) technique family: okuridashi (rear push-out) and okuritaoshi
 * (rear push-down).
 *
 * Validated physics constraint behind these contracts: the 1.75D model has no
 * voluntary-retreat/turning state — backward velocity during domination is
 * passive, not flight. The honest production channels are therefore:
 *
 *   1. The mid-fight attempt window must NOT fire for a static dominated
 *      victim — today's conditions accept exactly that state, duplicating the
 *      base force-outs (starving okuridashi through leakage) and inflating
 *      okuritaoshi 4.5x over target.
 *   2. Terminal exit classification carries the family's frequency — the
 *      victim-backing-out ending physically culminates at the rope, where the
 *      weighted tables are the architecture's intended frequency mechanism.
 *      okuridashi is entirely absent from the push-exit table today — RED.
 *
 * Written in Phase A before any implementation.
 */
import { describe, it, expect } from "vitest";
import { KIMARITE_STRATEGIES } from "@/engine/bout/kimarite/kimariteStrategies";
import { classifyPushExitKimarite } from "@/engine/bout/terminalKimarite";
import { SeededRNG } from "@/engine/core/rng";
import { createRikishiFixture, makeEngineStateV2, makePushBattleState } from "@tests/helpers/utils/factoryCore";
import type { SpatialBoutContext } from "@/engine/types/combat-spatial";
import { TAWARA_RADIUS } from "@/engine/types/combat-spatial";

/** Build a spatial context with explicit control over the geometry inputs
 * the okuri- conditions read. Defaults: west victim at the rope, static. */
function makeCtx(overrides: Partial<SpatialBoutContext> = {}): SpatialBoutContext {
  return {
    eastLeadFoot: 0.6,
    westLeadFoot: -(TAWARA_RADIUS - 0.5), // west hard at their rope
    eastCoGOffset: 0,
    westCoGOffset: 0,
    eastMomentumX: -0.5, // east driving forward (toward -x)
    westMomentumX: 0, // west static — passive, dominated
    eastGrip: "none",
    westGrip: "none",
    torqueDiff: 0,
    atEdge: true,
    lateralOffsetDiff: 0,
    eastStepPhase: 0,
    westStepPhase: 0,
    eastStepParity: 0,
    westStepParity: 0,
    eastLeadLegLoad: 0.5,
    eastArmLock: 0,
    westArmLock: 0,
    westLeadLegLoad: 0.5,
    engagementAngle: 0,
    angularAdvantage: 0,
    ...overrides,
  };
}

const strategy = (id: string) => {
  const s = KIMARITE_STRATEGIES.find((k) => k.id === id);
  if (!s) throw new Error(`strategy ${id} missing`);
  return s;
};

describe("okuri- family attempt windows reject static victims (WS2)", () => {
  it("okuridashi attempt condition rejects a static dominated victim at the rope", () => {
    // The victim standing passively at the edge being pushed is the yorikiri/
    // oshidashi geometry, not the rear push-out. Today's condition accepts
    // exactly this state (atEdge + loser momentum <= 0) — RED.
    const east = createRikishiFixture("east", { stats: { power: 70 } });
    const west = createRikishiFixture("west", { stats: { power: 55 } });
    const st = makeEngineStateV2({ phase: { tag: "push_battle", state: makePushBattleState() } });
    const ctx = makeCtx();
    const holds = strategy("okuridashi").condition(east, west, ctx, st, "east", "west");
    expect(holds).toBe(false);
  });

  it("okuridashi attempt condition accepts genuine retreat geometry", () => {
    // The victim moving backward faster than the drive — backing out — with
    // the winner in pursuit. After the redesign this window exists; today no
    // retreat key exists at all — RED (fails because the static-rejection
    // repair and the retreat acceptance are two halves of one condition).
    const east = createRikishiFixture("east", { stats: { power: 70 } });
    const west = createRikishiFixture("west", { stats: { power: 55 } });
    const st = makeEngineStateV2({ phase: { tag: "push_battle", state: makePushBattleState() } });
    // West retreating backward: west's backward direction is -x, so a strong
    // negative momentumX magnitude beyond passive shared-drive values.
    const ctx = makeCtx({ westMomentumX: -0.9 });
    const holds = strategy("okuridashi").condition(east, west, ctx, st, "east", "west");
    expect(holds).toBe(true);
  });

  it("okuritaoshi attempt condition rejects a static dominated victim at the rope", () => {
    // Same defect inverted in volume — the static victim + victim-lean state
    // is the common dominated ending, inflating the technique 4.5x — RED.
    const east = createRikishiFixture("east", { stats: { power: 70 } });
    const west = createRikishiFixture("west", { stats: { power: 55 } });
    const st = makeEngineStateV2({ phase: { tag: "push_battle", state: makePushBattleState() } });
    const ctx = makeCtx({ westCoGOffset: 0.18 }); // victim leaning, passive
    const holds = strategy("okuritaoshi").condition(east, west, ctx, st, "east", "west");
    expect(holds).toBe(false);
  });
});

describe("okuri- family terminal production (WS2)", () => {
  it("push-exit terminal classification produces okuridashi at nonzero rate", () => {
    // The victim-backing-out push exit is a real, common ending (~4.5% target
    // across all exits). okuridashi is absent from the push-exit candidate
    // table today — zero production — RED.
    const counts = new Map<string, number>();
    const N = 3000;
    for (let i = 0; i < N; i++) {
      const rng = new SeededRNG(`push-exit:${i}`);
      const k = classifyPushExitKimarite(rng);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    expect(counts.get("okuridashi") ?? 0).toBeGreaterThan(0);
  });

  it("push-exit terminal distribution stays dominated by oshidashi-family", () => {
    // Guard: the okuri- addition must not invert the table — frontal push-outs
    // remain the large majority. Passes today, must stay green after.
    const counts = new Map<string, number>();
    const N = 3000;
    for (let i = 0; i < N; i++) {
      const rng = new SeededRNG(`push-exit-guard:${i}`);
      const k = classifyPushExitKimarite(rng);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const oshi = (counts.get("oshidashi") ?? 0) + (counts.get("tsukidashi") ?? 0);
    expect(oshi / N).toBeGreaterThan(0.5);
  });
});
