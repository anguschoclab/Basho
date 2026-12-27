/**
 * cadence.test.ts — L2 red-test gate for review cadence and wakeup triggers
 * (plan-d4440296c7a233a4 §3 C6, §4 L2 item 3).
 *
 * Pins per-heya review scheduling: routine rotation divisor 3 keyed off
 * memory.cognitionState.nextReviewWeek (not positional slicing), full sweeps
 * during active_basho and month boundaries, and the eight exact critical
 * wakeup triggers that force review for a rotation-skipped heya.
 */
import { describe, it, expect } from "vitest";
import {
  evaluateCadence,
  type CadenceContext,
} from "@/engine/npc/cognition/cadence";
import { buildCadenceContext } from "@/engine/npc/cognition/kernel";
import {
  createWorldFixture,
  createHeyaFixture,
  createOyakataFixture,
} from "@tests/helpers/utils/factoryCore";

function ctx(overrides: Partial<CadenceContext> = {}): CadenceContext {
  return {
    week: 10,
    year: 2000,
    cyclePhase: "interim",
    isMonthBoundary: false,
    nextReviewWeek: 12, // rotation-skipped this week (10 < 12)
    runwayBand: "secure",
    funds: 100_000_000,
    activeCrisisPresent: false,
    governanceStatus: "good_standing",
    newSanctionSinceLastReview: false,
    injuredShare: 0,
    anyKadoban: false,
    ozekiPromotionWindow: false,
    successionMandatory: false,
    oyakataAge: 50,
    hasDesignatedSuccessor: true,
    pendingRequestExpiringWithin2Weeks: false,
    foreignMaterializationSlotChange: false,
    ...overrides,
  };
}

describe("evaluateCadence — routine rotation", () => {
  it("week < nextReviewWeek → no review (rotation skip), skipped recorded", () => {
    const decision = evaluateCadence(ctx({ week: 10, nextReviewWeek: 12 }));
    expect(decision.review).toBe(false);
    expect(decision.wakeup).toBe(false);
    expect(decision.rotationSkipped).toBe(true);
  });

  it("week === nextReviewWeek → scheduled review", () => {
    const decision = evaluateCadence(ctx({ week: 12, nextReviewWeek: 12 }));
    expect(decision.review).toBe(true);
    expect(decision.wakeup).toBe(false);
    expect(decision.rotationSkipped).toBe(false);
  });

  it("week > nextReviewWeek → scheduled review (lateness does not skip)", () => {
    const decision = evaluateCadence(ctx({ week: 13, nextReviewWeek: 12 }));
    expect(decision.review).toBe(true);
    expect(decision.rotationSkipped).toBe(false);
  });

  it("no nextReviewWeek recorded (fresh memory) → review (first-ever review)", () => {
    const decision = evaluateCadence(ctx({ nextReviewWeek: undefined }));
    expect(decision.review).toBe(true);
  });

  it("scheduled review re-anchors nextReviewWeek to week + 3", () => {
    const decision = evaluateCadence(ctx({ week: 12, nextReviewWeek: 12 }));
    expect(decision.nextReviewWeekAfter).toBe(15);
  });

  it("full sweep during active_basho regardless of rotation position", () => {
    const decision = evaluateCadence(ctx({ cyclePhase: "active_basho" }));
    expect(decision.review).toBe(true);
  });

  it("full sweep on month boundary regardless of rotation position", () => {
    const decision = evaluateCadence(ctx({ isMonthBoundary: true }));
    expect(decision.review).toBe(true);
  });
});

describe("evaluateCadence — wakeup triggers", () => {
  it("trigger 1a: runway critical forces review for a rotation-skipped heya", () => {
    const decision = evaluateCadence(ctx({ runwayBand: "critical" }));
    expect(decision.review).toBe(true);
    expect(decision.wakeup).toBe(true);
  });

  it("trigger 1b: runway desperate forces review", () => {
    expect(evaluateCadence(ctx({ runwayBand: "desperate" })).review).toBe(true);
  });

  it("trigger 1c: negative funds force review even with a comfortable band", () => {
    const decision = evaluateCadence(ctx({ funds: -1 }));
    expect(decision.review).toBe(true);
    expect(decision.wakeup).toBe(true);
  });

  it("trigger 1 negative: tight runway with positive funds does NOT wake", () => {
    const decision = evaluateCadence(ctx({ runwayBand: "tight", funds: 5_000_000 }));
    expect(decision.review).toBe(false);
  });

  it("trigger 2: activeCrisis present forces review", () => {
    const decision = evaluateCadence(ctx({ activeCrisisPresent: true }));
    expect(decision.review).toBe(true);
    expect(decision.wakeup).toBe(true);
  });

  it("a trigger firing during a full-sweep week is NOT a wakeup — the review would happen anyway", () => {
    // Regression pin: wakeup means "trigger-forced review that would not
    // otherwise happen". Sweep weeks review every heya regardless of
    // rotation, so triggers inside them are ordinary sweep business.
    const sweepDecision = evaluateCadence(ctx({ runwayBand: "critical", cyclePhase: "active_basho" }));
    expect(sweepDecision.review).toBe(true);
    expect(sweepDecision.wakeup).toBe(false);

    const monthDecision = evaluateCadence(ctx({ runwayBand: "critical", isMonthBoundary: true }));
    expect(monthDecision.review).toBe(true);
    expect(monthDecision.wakeup).toBe(false);
  });

  it("trigger 3a: sanctioned governance status forces review", () => {
    expect(evaluateCadence(ctx({ governanceStatus: "sanctioned" })).wakeup).toBe(true);
  });

  it("trigger 3b: probation forces review", () => {
    expect(evaluateCadence(ctx({ governanceStatus: "probation" })).wakeup).toBe(true);
  });

  it("trigger 3c: new sanction since last review forces review even in warning status", () => {
    const decision = evaluateCadence(ctx({ governanceStatus: "warning", newSanctionSinceLastReview: true }));
    expect(decision.wakeup).toBe(true);
  });

  it("trigger 3 negative: warning status without new sanction does NOT wake", () => {
    expect(evaluateCadence(ctx({ governanceStatus: "warning" })).review).toBe(false);
  });

  it("trigger 4: injured share ≥ 0.30 forces review (boundary exact)", () => {
    expect(evaluateCadence(ctx({ injuredShare: 0.3 })).wakeup).toBe(true);
    expect(evaluateCadence(ctx({ injuredShare: 0.299 })).review).toBe(false);
  });

  it("trigger 5a: any kadoban rikishi forces review", () => {
    expect(evaluateCadence(ctx({ anyKadoban: true })).wakeup).toBe(true);
  });

  it("trigger 5b: ozeki in yokozuna-promotion window forces review", () => {
    expect(evaluateCadence(ctx({ ozekiPromotionWindow: true })).wakeup).toBe(true);
  });

  it("trigger 6a: mandatory succession readiness forces review", () => {
    expect(evaluateCadence(ctx({ successionMandatory: true })).wakeup).toBe(true);
  });

  it("trigger 6b: oyakata age ≥ 64 without designated successor forces review (boundary exact)", () => {
    expect(evaluateCadence(ctx({ oyakataAge: 64, hasDesignatedSuccessor: false })).wakeup).toBe(true);
    expect(evaluateCadence(ctx({ oyakataAge: 63, hasDesignatedSuccessor: false })).review).toBe(false);
    expect(evaluateCadence(ctx({ oyakataAge: 64, hasDesignatedSuccessor: true })).review).toBe(false);
  });

  it("trigger 7: pending rikishi request expiring within 2 weeks forces review", () => {
    expect(evaluateCadence(ctx({ pendingRequestExpiringWithin2Weeks: true })).wakeup).toBe(true);
  });

  it("trigger 8: foreign materialization during slot-rule change forces review", () => {
    expect(evaluateCadence(ctx({ foreignMaterializationSlotChange: true })).wakeup).toBe(true);
  });
});

describe("evaluateCadence — wakeup scheduling", () => {
  it("wakeup review re-anchors the schedule to the wakeup week + 3", () => {
    // Rotation-skipped at week 10 (next scheduled 12), woken by crisis — the
    // review runs NOW, so the routine schedule re-anchors: 10 + 3 = 13.
    const decision = evaluateCadence(ctx({ week: 10, nextReviewWeek: 12, activeCrisisPresent: true }));
    expect(decision.review).toBe(true);
    expect(decision.wakeup).toBe(true);
    expect(decision.nextReviewWeekAfter).toBe(13);
  });

  it("rotation skip is recorded as context for attribution when a wakeup later occurs", () => {
    const skipped = evaluateCadence(ctx({ week: 10, nextReviewWeek: 12 }));
    expect(skipped.rotationSkipped).toBe(true);
  });
});

describe("buildCadenceContext — expiring-request derivation", () => {
  // The wakeup trigger means requests EXPIRING soon — mere existence is not
  // urgency. Fresh same-week creations must not wake: upstream generates
  // requests weekly immediately before this phase, so counting them meant
  // every restless rikishi instantly bypassed the rotation (measured live:
  // ~87% of skip situations woke, rotation effectively dead).
  it("a same-week pending request does NOT count as expiring", () => {
    const heya = createHeyaFixture("heya-req");
    const oya = createOyakataFixture("oya-req");
    const world = createWorldFixture({
      week: 20,
      pendingRikishiRequests: [
        { id: "req-1", rikishiId: "rk-1", heyaId: "heya-req", type: "request_rest", createdWeek: 20, reason: "tired" },
      ],
    });
    world.heyas.set(heya.id, heya);
    world.oyakata.set(oya.id, oya);
    const ctx = buildCadenceContext(world, heya, oya);
    expect(ctx.pendingRequestExpiringWithin2Weeks).toBe(false);
  });

  it("a request pending for a full week counts as expiring", () => {
    const heya = createHeyaFixture("heya-req");
    const oya = createOyakataFixture("oya-req");
    const world = createWorldFixture({
      week: 20,
      pendingRikishiRequests: [
        { id: "req-1", rikishiId: "rk-1", heyaId: "heya-req", type: "request_rest", createdWeek: 19, reason: "tired" },
      ],
    });
    world.heyas.set(heya.id, heya);
    world.oyakata.set(oya.id, oya);
    const ctx = buildCadenceContext(world, heya, oya);
    expect(ctx.pendingRequestExpiringWithin2Weeks).toBe(true);
  });

  it("requests belonging to other heyas never wake this one", () => {
    const heya = createHeyaFixture("heya-req");
    const oya = createOyakataFixture("oya-req");
    const world = createWorldFixture({
      week: 20,
      pendingRikishiRequests: [
        { id: "req-1", rikishiId: "rk-1", heyaId: "heya-other", type: "request_rest", createdWeek: 10, reason: "tired" },
      ],
    });
    world.heyas.set(heya.id, heya);
    world.oyakata.set(oya.id, oya);
    const ctx = buildCadenceContext(world, heya, oya);
    expect(ctx.pendingRequestExpiringWithin2Weeks).toBe(false);
  });
});
