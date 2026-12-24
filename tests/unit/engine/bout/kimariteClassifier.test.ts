import { describe, it, expect, beforeEach } from "vitest";
import { evaluateKimariteAttempt } from "@/engine/bout/kimariteClassifier";
import { createRikishiFixture, scriptedRng, makeBeltBattleState } from "@tests/helpers/utils/factoryCore";
import type {
  EngineStateV2,
  PushBattleState,
  BeltBattleState,
  PhysicalBody,
} from "@/engine/types/combat-spatial";
import type { SeededRNG } from "@/engine/core/rng";

// First next() call is the mid-fight attempt gate (rate 0.15) — return a
// passing roll, then 0.5 for the weighted selection roll as before.
// first next() is the mid-fight gate (0.05 passes); every subsequent roll is 0.5 —
// scriptedRng clamps at the final value, matching the original hand-rolled cursor.
// Re-created per test because the cursor is stateful (as was the original rngCall reset).
let mockRng: SeededRNG;
beforeEach(() => {
  mockRng = scriptedRng([0.05, 0.5]);
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeBody(overrides: Partial<PhysicalBody> = {}): PhysicalBody {
  return {
    x: 0,
    z: 0,
    facingAngle: 0,
    mass: 150,
    cogHeight: 0.95,
    cogOffset: 0,
    forwardLean: 0,
    stepPhase: 0,
    stepParity: 0,
    stepLastX: null,
    footSpread: 0.4,
    leadingFootX: 0,
    velocityX: 0,
    velocityZ: 0,
    isFalling: false,
    boutFatigue: 0,
    ...overrides,
  };
}

// Note: velocityX: 0.1 in force-out fixtures is deliberate — a controlled
// drive below PULLDOWN_OVERCOMMIT_MOMENTUM keeps the pulldown counter-window
// physically closed so the force-out selection is what the draw isolates.
function makeEngineState(
  eastOverrides: Partial<PhysicalBody> = {},
  westOverrides: Partial<PhysicalBody> = {},
  phase: "push_battle" | "belt_battle" = "push_battle"
): EngineStateV2 {
  return {
    tick: 10,
    phase:
      phase === "belt_battle"
        ? { tag: "belt_battle", state: makeBeltState(), push: makePushState() }
        : { tag: "push_battle", state: makePushState() },
    east: makeBody({ leadingFootX: 0.7, ...eastOverrides }),
    west: makeBody({ leadingFootX: -0.7, ...westOverrides }),
    grappleState: {
      east: { rightHand: "outside", leftHand: "outside", depth: "standard" },
      west: { rightHand: "outside", leftHand: "outside", depth: "standard" },
      gripAdvantage: "neutral",
    },
    tachiaiWinner: "east",
    momentumScore: 0,
    prevDominantSide: null,
    inBoutInjury: null,
  };
}

function makePushState(overrides: Partial<PushBattleState> = {}): PushBattleState {
  return {
    contestLine: 0,
    eastForce: 60,
    westForce: 55,
    eastLeadFoot: 0.7,
    westLeadFoot: -0.7,
    eastMomentum: 5,
    westMomentum: 5,
    ...overrides,
  } as PushBattleState;
}

function makeBeltState(overrides: Partial<BeltBattleState> = {}): BeltBattleState {
  // Delegates to the canonical factory so newly added required state channels
  // (arm-lock integrators, angular authorities) are always populated — the
  // previous hand-rolled literal hid missing fields behind a terminal cast.
  return makeBeltBattleState({
    eastLeft: null,
    eastRight: {
      armReach: 0.12,
      isInside: true,
      leverArm: 0.28,
      gripStrength: 1.0,
      isBlocked: false,
    },
    westLeft: null,
    westRight: {
      armReach: 0.09,
      isInside: false,
      leverArm: 0.22,
      gripStrength: 0.9,
      isBlocked: false,
    },
    eastGripClass: "shitate",
    westGripClass: "outside",
    eastDepth: "standard",
    westDepth: "standard",
    torqueEast: 20,
    torqueWest: 10,
    ...overrides,
  });
}
// Edge kimarite classification
// ---------------------------------------------------------------------------

describe("evaluateKimariteAttempt — edge conditions", () => {
  it("returns yorikiri when defender near edge and attacker has uwate grip", () => {
    const east = createRikishiFixture("r1");
    const west = createRikishiFixture("r2");
    // East near edge (positive side), west has uwate attacking with forward momentum
    const st = makeEngineState({ leadingFootX: 4.0 }, { leadingFootX: -0.7, velocityX: 0.1 });
    const belt = makeBeltState({ westGripClass: "uwate", eastGripClass: "none" });

    const result = evaluateKimariteAttempt(east, west, null, belt, st, mockRng);

    expect(result).not.toBeNull();
    expect(result?.technique).toBe("yorikiri");
    expect(result?.side).toBe("west"); // west is attacking
    expect(result?.successProbability).toBeGreaterThanOrEqual(0.8);
    expect(result?.successProbability).toBeLessThanOrEqual(0.97); // clamped by technique bonus
  });

  it("returns yorikiri with highest prob when attacker has morozashi", () => {
    const east = createRikishiFixture("r1");
    const west = createRikishiFixture("r2");
    // West attacks east near east edge — morozashi grip, west pushing forward
    const st = makeEngineState({ leadingFootX: 4.0 }, { leadingFootX: -0.7, velocityX: 0.1 });
    const belt = makeBeltState({ westGripClass: "morozashi", eastGripClass: "none" });

    const result = evaluateKimariteAttempt(east, west, null, belt, st, mockRng);

    expect(result?.technique).toBe("yorikiri");
    expect(result?.successProbability).toBeGreaterThanOrEqual(0.8);
    expect(result?.successProbability).toBeLessThanOrEqual(0.97);
  });

  it("returns oshidashi when defender near edge with no belt grip", () => {
    const east = createRikishiFixture("r1");
    const west = createRikishiFixture("r2");
    // East near edge, west pushing forward (no grip)
    const st = makeEngineState({ leadingFootX: 4.1 }, { leadingFootX: -0.7, velocityX: 0.1 });
    const belt = makeBeltState({ eastGripClass: "none", westGripClass: "none" });

    const result = evaluateKimariteAttempt(east, west, null, belt, st, mockRng);

    // No belt grip → oshidashi (west pushes east out)
    expect(result?.technique).toBe("oshidashi");
    expect(result?.side).toBe("west");
  });

  it("returns okuridashi when defender near edge and backing out", () => {
    // yotsu style: oshidashi (requires isPusher/oshi) can't fire, only okuridashi.
    // WS2 honest retreat geometry: the victim's backward velocity must exceed
    // the winner's forward drive (backing out ahead of the pursuit) — a static
    // victim is the frontal force-out state, not the rear push-out.
    const east = createRikishiFixture("r1", { style: "yotsu" });
    const west = createRikishiFixture("r2");
    const st = makeEngineState(
      { leadingFootX: 4.1, velocityX: -0.3 }, // east pressing forward slowly
      // west backpedaling fast-but-controlled: above the retreat exceedance
      // floor yet below the panic-scramble partition (1.0) — a victim at
      // scramble velocity is tumbling, and the controlled send-out no longer
      // physically applies there (the trip/collapse finishes own those states).
      { leadingFootX: -4.1, velocityX: -0.6 }
    );

    const result = evaluateKimariteAttempt(east, west, null, null, st, mockRng);

    expect(result?.technique).toBe("okuridashi");
    expect(result?.side).toBe("east");
  });
});

// ---------------------------------------------------------------------------
// Belt kimarite classification
// ---------------------------------------------------------------------------

describe("evaluateKimariteAttempt — belt battle", () => {
  it("returns uwatenage when attacker has morozashi and defender is falling", () => {
    // power: 65 so w.stats.power (65) > l.balanceResistance (50)
    // cogOffset: 0.6 → west.stats.balance = max(0, 100 - 0.6*200) = 0 → l.stats.balance <= 0
    const east = createRikishiFixture("r1", { stats: { power: 65 },});
    const west = createRikishiFixture("r2");
    const st = makeEngineState({}, { cogOffset: 0.6, footSpread: 0.4 }, "belt_battle");
    const belt = makeBeltState({
      eastGripClass: "morozashi",
      torqueEast: 50,
      torqueWest: 10,
    });

    const result = evaluateKimariteAttempt(east, west, null, belt, st, mockRng);

    expect(result?.technique).toBe("uwatenage");
    expect(result?.side).toBe("east");
    expect(result?.successProbability).toBeGreaterThanOrEqual(0.6);
    expect(result?.successProbability).toBeLessThanOrEqual(0.97);
  });

  it("returns uwatenage with uwate grip when defender is falling", () => {
    const east = createRikishiFixture("r1", { stats: { power: 65 },});
    const west = createRikishiFixture("r2");
    const st = makeEngineState({}, { cogOffset: 0.6, footSpread: 0.4 }, "belt_battle");
    const belt = makeBeltState({
      eastGripClass: "uwate",
      torqueEast: 50,
      torqueWest: 10,
    });

    const result = evaluateKimariteAttempt(east, west, null, belt, st, mockRng);

    expect(result?.technique).toBe("uwatenage");
    expect(result?.successProbability).toBeGreaterThanOrEqual(0.6);
    expect(result?.successProbability).toBeLessThanOrEqual(0.97);
  });

  it("returns shitatenage when west dominates torque and east is falling", () => {
    const east = createRikishiFixture("r1");
    const west = createRikishiFixture("r2", { stats: { power: 65 },}); // west needs power > east.balanceResistance (50)
    const st = makeEngineState(
      { cogOffset: 0.6, footSpread: 0.4 }, // east falling: balance = 0
      {},
      "belt_battle"
    );
    const belt = makeBeltState({
      westGripClass: "shitate",
      torqueEast: 5,
      torqueWest: 40, // west dominates
    });

    const result = evaluateKimariteAttempt(east, west, null, belt, st, mockRng);

    expect(result?.technique).toBe("shitatenage");
    expect(result?.side).toBe("west");
  });

  it("returns yorikiri when belt holder pushes defender near edge", () => {
    const east = createRikishiFixture("r1");
    const west = createRikishiFixture("r2");
    // East near edge, west has uwate + forward velocity
    const st = makeEngineState({ leadingFootX: 3.6 }, { leadingFootX: -0.7, velocityX: 0.1 });
    const belt = makeBeltState({
      eastGripClass: "none",
      westGripClass: "uwate",
      torqueEast: 10,
      torqueWest: 15,
    });

    const result = evaluateKimariteAttempt(east, west, null, belt, st, mockRng);

    expect(result?.technique).toBe("yorikiri");
    expect(result?.side).toBe("west");
  });

  it("returns yoritaoshi when opponent is falling with belt grip", () => {
    const east = createRikishiFixture("r1");
    const west = createRikishiFixture("r2");
    // West falling: cogOffset = 0.6 → balance = max(0, 100 - 120) = 0
    const st = makeEngineState(
      { velocityX: -2 }, // east pushing forward
      { cogOffset: 0.6, footSpread: 0.4 },
      "belt_battle"
    );
    const belt = makeBeltState({
      eastGripClass: "shitate",
      torqueEast: 15,
      torqueWest: 10,
    });

    const result = evaluateKimariteAttempt(east, west, null, belt, st, mockRng);

    expect(result?.technique).toBe("yoritaoshi");
    expect(result?.side).toBe("east");
    expect(result?.successProbability).toBeGreaterThanOrEqual(0.9);
    expect(result?.successProbability).toBeLessThanOrEqual(0.97);
  });

  it("returns null when belt is present but no decisive condition met", () => {
    const east = createRikishiFixture("r1");
    const west = createRikishiFixture("r2");
    const st = makeEngineState(); // both centered, not falling
    const belt = makeBeltState({
      eastGripClass: "shitate",
      westGripClass: "outside",
      torqueEast: 12,
      torqueWest: 10, // low torque diff
    });

    const result = evaluateKimariteAttempt(east, west, null, belt, st, mockRng);

    expect(result).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Push kimarite classification
// ---------------------------------------------------------------------------

describe("evaluateKimariteAttempt — push battle", () => {
  it("returns oshidashi when pusher has momentum advantage and defender near edge", () => {
    const east = createRikishiFixture("r1");
    const west = createRikishiFixture("r2");
    const st = makeEngineState({ leadingFootX: 0.7, velocityX: -5 }, { leadingFootX: -3.6 });
    const push = makePushState({
      eastLeadFoot: 0.7,
      westLeadFoot: -3.6,
      eastMomentum: 20,
      westMomentum: 5, // momentum advantage > 10
    });

    const result = evaluateKimariteAttempt(east, west, push, null, st, mockRng);

    expect(result?.technique).toBe("oshidashi");
    expect(result?.side).toBe("east"); // east is the pusher
    expect(result?.successProbability).toBeGreaterThanOrEqual(0.8);
    expect(result?.successProbability).toBeLessThanOrEqual(0.97);
  });

  it("returns oshitaoshi when opponent is falling with high momentum", () => {
    const east = createRikishiFixture("r1");
    const west = createRikishiFixture("r2");
    // West falling: cogOffset=0.6 → balance=max(0,100-120)=0 ≤ 0; east pushing, nearCenter (edgeDistance=3.85)
    const st = makeEngineState(
      { cogOffset: 0, forwardLean: 0, stepPhase: 0, stepParity: 0, stepLastX: null, velocityX: -5 },
      { cogOffset: 0.6, footSpread: 0.4 }
    );
    const push = makePushState({
      eastMomentum: 20,
      westMomentum: 5,
    });

    const result = evaluateKimariteAttempt(east, west, push, null, st, mockRng);

    expect(result?.technique).toBe("oshitaoshi");
    expect(result?.side).toBe("east");
    // Victim-vulnerability-graduated expectation: at full lean (cog 0.6, past
    // the graduation ceiling) the posture channel is maximal, but the victim's
    // balance stat (50) still resists the press at 1 − 50×0.004 = 0.8 — the
    // honest conversion is 0.97 × 0.8 ≈ 0.776, not the victim-blind flat rate.
    expect(result?.successProbability).toBeGreaterThanOrEqual(0.7);
    expect(result?.successProbability).toBeLessThanOrEqual(0.97);
  });

  it("returns tsukitaoshi when opponent is falling with low momentum", () => {
    // tsukitaoshi (line 118 in strategy array): noBelt && power>=65 && balance<=0 && nearCenter
    // Conditions to isolate tsukitaoshi as the FIRST applicable technique:
    //   - style="oshi" (default) prevents kotenage/koshihineri/sotogake and other style!="oshi" competitors
    //   - velocityX=0 on east prevents oshitaoshi (requires forwardMomentum>0)
    //   - tsukitaoshi (line 118) appears before sukuinage (line 342) in strategy array
    //   - firstRng returns 0 → roll=0 → always selects first applicable technique (tsukitaoshi)
    const east = createRikishiFixture("r1", { stats: { power: 65 },}); // power>=65; style="oshi" by default
    const west = createRikishiFixture("r2");
    // West falling: cogOffset=0.6 → balance=max(0,100-120)=0; nearCenter (edgeDistance=3.85)
    // East has no velocityX (defaults to 0) → forwardMomentum=0 → oshitaoshi won't compete
    const st = makeEngineState({ cogOffset: 0 }, { cogOffset: 0.6, footSpread: 0.4 });
    const push = makePushState({
      eastMomentum: 8,
      westMomentum: 5,
    });

    const firstRng: SeededRNG = scriptedRng([0]); // roll=0 → first applicable strategy wins

    const result = evaluateKimariteAttempt(east, west, push, null, st, firstRng);

    expect(result?.technique).toBe("tsukitaoshi");
    expect(result?.side).toBe("east");
    expect(result?.successProbability).toBeGreaterThanOrEqual(0.7);
    expect(result?.successProbability).toBeLessThanOrEqual(0.97);
  });

  it("returns tsukidashi when pusher has high power and defender near edge", () => {
    // tsukidashi requires noBelt && power >= 65 && atEdge(l)
    const east = createRikishiFixture("r1", { stats: { power: 70 },});
    const west = createRikishiFixture("r2");
    // Isolate tsukidashi under real-share weighting:
    //   - east leadingFootX = 3.6 excludes oshidashi (winner lead < 3.5)
    //   - west velocityX > 0 excludes okuridashi (needs loser momentum ≤ 0)
    // Controlled momenta (|v| < PULLDOWN_OVERCOMMIT_MOMENTUM on both sides)
    // keep the pulldown counter-window physically closed — a hard-driving
    // attacker is legitimately hatakikomi-vulnerable, which is what the
    // unadjusted fixture selected.
    const st = makeEngineState(
      { velocityX: -0.1, leadingFootX: 3.6 },
      { leadingFootX: -3.8, velocityX: 0.1 }
    ); // west near edge
    const push = makePushState({
      contestLine: 3.0,
      eastMomentum: 20,
      westMomentum: 12,
      westLeadFoot: -3.8,
    });

    const result = evaluateKimariteAttempt(east, west, push, null, st, mockRng);

    expect(result?.technique).toBe("tsukidashi");
    expect(result?.side).toBe("east");
    expect(result?.successProbability).toBeGreaterThanOrEqual(0.6);
    expect(result?.successProbability).toBeLessThanOrEqual(0.97);
  });

  it("returns null when no push conditions are met", () => {
    const east = createRikishiFixture("r1");
    const west = createRikishiFixture("r2");
    const st = makeEngineState(); // both centered, not falling
    const push = makePushState({
      contestLine: 0.5, // below threshold
      eastMomentum: 5,
      westMomentum: 4, // low advantage
    });

    const result = evaluateKimariteAttempt(east, west, push, null, st, mockRng);

    expect(result).toBeNull();
  });

  it("returns null when no push or belt state is given and center of ring", () => {
    const east = createRikishiFixture("r1");
    const west = createRikishiFixture("r2");
    const st = makeEngineState();

    const result = evaluateKimariteAttempt(east, west, null, null, st, mockRng);

    expect(result).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Priority: weighted selection among applicable techniques
// ---------------------------------------------------------------------------

describe("evaluateKimariteAttempt — priority ordering", () => {
  it("yorikiri fires when both belt-throw and edge conditions are met (highest weight)", () => {
    const east = createRikishiFixture("r1");
    const west = createRikishiFixture("r2");
    // East near edge AND west has uwate pushing forward
    const st = makeEngineState({ leadingFootX: 4.1 }, { leadingFootX: -0.7, velocityX: 0.1 });
    const belt = makeBeltState({
      westGripClass: "uwate",
      eastGripClass: "none",
      torqueEast: 5,
      torqueWest: 60,
    });

    const result = evaluateKimariteAttempt(east, west, null, belt, st, mockRng);

    // Yorikiri (weight 90) wins over other edge techniques
    expect(result?.technique).toBe("yorikiri");
  });
});

// ---------------------------------------------------------------------------
// KimariteAttempt shape validation
// ---------------------------------------------------------------------------

describe("evaluateKimariteAttempt — result shape", () => {
  it("returned attempt has required fields", () => {
    const east = createRikishiFixture("r1");
    const west = createRikishiFixture("r2");
    // East near edge, west pushing with uwate
    const st = makeEngineState({ leadingFootX: 4.0 }, { leadingFootX: -0.7, velocityX: 0.1 });
    const belt = makeBeltState({ westGripClass: "uwate", eastGripClass: "none" });

    const result = evaluateKimariteAttempt(east, west, null, belt, st, mockRng);

    expect(result).not.toBeNull();
    expect(typeof result?.technique).toBe("string");
    expect(["east", "west"]).toContain(result?.side);
    expect(result?.successProbability).toBeGreaterThan(0);
    expect(result?.successProbability).toBeLessThanOrEqual(1);
    expect(Array.isArray(result?.requiredConditions)).toBe(true);
    expect(result?.requiredConditions.length ?? 0).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Workstream B contract tests — susotori window geometry.
// Defect: noBelt is vacuously true in push battles (grip is always "none"),
// so the window reduced to balance+atEdge — the generic push endgame — and
// overproduced ~5-7x. Real ankle/hem picks require the victim's leg exposed
// laterally — impossible square chest-to-chest, available when the victim
// pivots or slips sideways. engagementAngle is degenerate-zero in push
// battles (facingAngle never changes there); lateralOffsetDiff is the
// maintained signal.
// ---------------------------------------------------------------------------

import { KIMARITE_STRATEGIES } from "@/engine/bout/kimarite/kimariteStrategies";
import type { SpatialBoutContext } from "@/engine/types/combat-spatial";

function makeCtx(overrides: Partial<SpatialBoutContext> = {}): SpatialBoutContext {
  return {
    eastLeadFoot: 0.7,
    westLeadFoot: -0.7,
    eastCoGOffset: 0,
    westCoGOffset: 0,
    eastMomentumX: 0,
    westMomentumX: 0,
    eastGrip: "none",
    westGrip: "none",
    torqueDiff: 0,
    atEdge: false,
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

const susotori = KIMARITE_STRATEGIES.find((s) => s.id === "susotori")!;
const kosotogari = KIMARITE_STRATEGIES.find((s) => s.id === "kosotogari")!;

describe("susotori window geometry — mobile-victim redesign", () => {
  // REDESIGN RATIONALE (v2): the v1 deep-lean+exposure model was empirically
  // falsified — victims in deep-lean states NEVER move laterally (the slip
  // relieves pressure before lean deepens), so the conjunction was vacuous.
  // Real susotori picks a MOBILE retreating victim — the pick causes the
  // collapse rather than finishing an already-collapsed victim. Window:
  // victim near edge + moving (moderate backward retreat or lateral pivot)
  // + winner not chest-locked. Deep collapse anti-selects itself: deeply
  // leaning victims empirically do not move.
  //
  // Edge band: edgeDistance = TAWARA_RADIUS(4.55) - |foot| must be <= 2.0,
  // so |foot| >= 2.55 — use 2.7 to sit clearly inside the band.
  // West victim backward = -x: westMomentumX -0.7 → backwardVelocity 0.7.
  const victimAtEdge = { westLeadFoot: -2.7 };

  // The inversion pin: the OLD window — victim collapsed but immobile — is
  // not susotori. Passes pre AND post (regression pin).
  it("is CLOSED when the victim is deep-leaning but immobile at the edge (T-B1, inversion)", () => {
    const ctx = makeCtx({ ...victimAtEdge, westCoGOffset: 0.25, westMomentumX: 0, westVelocityZ: 0 });
    const st = makeEngineState();
    const w = createRikishiFixture("w");
    const l = createRikishiFixture("l");
    expect(susotori.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  // Core redesign behavior — must FAIL pre-implementation: an UPRIGHT victim
  // retreating at moderate backward speed is the classic ankle-pick scenario.
  it("is OPEN when the victim retreats backward at moderate speed, upright (T-B2)", () => {
    const ctx = makeCtx({ ...victimAtEdge, westCoGOffset: 0.05, westMomentumX: -0.7, westVelocityZ: 0, westStepPhase: 0.5 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { stats: { speed: 80 },});
    const l = createRikishiFixture("l");
    expect(susotori.condition(w, l, ctx, st, "east", "west")).toBe(true);
  });

  // Lateral-pivot channel — must FAIL pre-implementation (no deep lean in
  // fixture, so the v1 base conjunction cannot fire).
  it("is OPEN when the victim pivots laterally at the edge, upright (T-B2b)", () => {
    const ctx = makeCtx({ ...victimAtEdge, westCoGOffset: 0.05, westMomentumX: 0, westVelocityZ: 0.3, westStepPhase: 0.5 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { stats: { speed: 80 },});
    const l = createRikishiFixture("l");
    expect(susotori.condition(w, l, ctx, st, "east", "west")).toBe(true);
  });

  // Agility gate: the pick window is transient — mid-step weight transfer —
  // and only a fast low-diving attacker can exploit it. A slow powerhouse
  // shoving straight ahead never gets the ankle. This is the interim honest
  // volume discriminator until the step-cadence substrate keys the window
  // on the victim's actual foot-light phase.
  it("is CLOSED when the winner is too slow to dive for the pick, even fully open (T-B5)", () => {
    const ctx = makeCtx({ ...victimAtEdge, westCoGOffset: 0.05, westMomentumX: -0.7, westVelocityZ: 0 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { stats: { speed: 40 },});
    const l = createRikishiFixture("l");
    expect(susotori.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  // Niche fence: tumbling backward at panic-scramble speed is okurigake's
  // rear-trip territory — victims in uncontrolled flight don't get ankle-picked.
  it("is CLOSED when the victim is tumbling at panic-scramble speed (T-B1b, niche fence)", () => {
    const ctx = makeCtx({ ...victimAtEdge, westCoGOffset: 0.05, westMomentumX: -1.3, westVelocityZ: 0 });
    const st = makeEngineState();
    const w = createRikishiFixture("w");
    const l = createRikishiFixture("l");
    expect(susotori.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  it("is CLOSED when the victim is mobile but mid-ring (T-B1c)", () => {
    const ctx = makeCtx({ westLeadFoot: -1.0, westCoGOffset: 0.05, westMomentumX: -0.7, westVelocityZ: 0 });
    const st = makeEngineState();
    const w = createRikishiFixture("w");
    const l = createRikishiFixture("l");
    expect(susotori.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  it("is CLOSED when the victim is static-planted at the edge (T-B1e)", () => {
    const ctx = makeCtx({ ...victimAtEdge, westCoGOffset: 0.05, westMomentumX: -0.1, westVelocityZ: 0.05 });
    const st = makeEngineState();
    const w = createRikishiFixture("w");
    const l = createRikishiFixture("l");
    expect(susotori.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  it("stays CLOSED when the winner has a belt grip, even with a mobile victim (T-B4)", () => {
    const ctx = makeCtx({
      ...victimAtEdge,
      westCoGOffset: 0.05,
      westMomentumX: -0.7,
      eastGrip: "uwate",
    });
    const st = makeEngineState();
    const w = createRikishiFixture("w");
    const l = createRikishiFixture("l");
    expect(susotori.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  // Step-phase composition (C3 migration): the ankle is light only mid-swing.
  // Even fully mobile victims are unpickable when the foot has just planted
  // or is completing the step — the weight is on it. This is the per-leg
  // substrate's first consumer: the foot-light timing the velocity channels
  // alone cannot express.
  it("is CLOSED when the victim is mobile but the foot has just planted (T-C3a)", () => {
    const ctx = makeCtx({ ...victimAtEdge, westCoGOffset: 0.05, westMomentumX: -0.7, westVelocityZ: 0, westStepPhase: 0.05 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { stats: { speed: 80 },});
    const l = createRikishiFixture("l");
    expect(susotori.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  it("is CLOSED when the victim is mobile but the step is completing (T-C3b)", () => {
    const ctx = makeCtx({ ...victimAtEdge, westCoGOffset: 0.05, westMomentumX: -0.7, westVelocityZ: 0, westStepPhase: 0.95 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { stats: { speed: 80 },});
    const l = createRikishiFixture("l");
    expect(susotori.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  // Control fence (T-B3): neighboring kake windows must not be affected by
  // the susotori edit — kosotogari still opens in its documented states.
  it("does not disturb neighboring kake windows (T-B3, control)", () => {
    const ctx = makeCtx({
      westCoGOffset: 0.25,
      westLeadFoot: -0.5, // near center — kosotogari's positional gate
    });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { style: "yotsu" });
    const l = createRikishiFixture("l");
    // kosotogari: deep victim lean or drive-overcommit + nearCenter + non-oshi
    expect(kosotogari.condition(w, l, ctx, st, "east", "west")).toBe(true);
  });
});

describe("leg-family step-phase composition — ketaguri/kirikaeshi (C3)", () => {
  // The kick-sweep/twist-back physically land on the victim's advancing foot
  // mid-stride — the moment it is light. overCommitting victims ARE advancing,
  // so the overcommit window composes with the foot-light phase rather than
  // replacing it: same exposure family as susotori, different motion direction.
  const ketaguri = KIMARITE_STRATEGIES.find((s) => s.id === "ketaguri")!;
  const kirikaeshi = KIMARITE_STRATEGIES.find((s) => s.id === "kirikaeshi")!;

  // overcommit fixture: victim driving forward fast (west: momentum -x = forward)
  // west attacks toward +x: forward overcommit momentum is POSITIVE for west.
  // cog 0.25 → balance 50: deep enough for kirikaeshi's EXTREME(60) threshold
  // as well as ketaguri's ADVANCED(68)
  const overcommit = {
    westCoGOffset: 0.25,
    westMomentumX: 0.6,
  };

  it("ketaguri stays OPEN mid-stride (T-C3k1)", () => {
    const ctx = makeCtx({ ...overcommit, westStepPhase: 0.5 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { style: "yotsu" });
    const l = createRikishiFixture("l");
    expect(ketaguri.condition(w, l, ctx, st, "east", "west")).toBe(true);
  });

  it("ketaguri is CLOSED when the advancing foot is planted (T-C3k2)", () => {
    const ctx = makeCtx({ ...overcommit, westStepPhase: 0.05 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { style: "yotsu" });
    const l = createRikishiFixture("l");
    expect(ketaguri.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  it("kirikaeshi stays OPEN mid-stride (T-C3k3)", () => {
    const ctx = makeCtx({ ...overcommit, westStepPhase: 0.5 });
    const st = makeEngineState();
    const w = createRikishiFixture("w");
    const l = createRikishiFixture("l");
    expect(kirikaeshi.condition(w, l, ctx, st, "east", "west")).toBe(true);
  });

  it("kirikaeshi is CLOSED when the advancing foot is planted (T-C3k4)", () => {
    const ctx = makeCtx({ ...overcommit, westStepPhase: 0.9 });
    const st = makeEngineState();
    const w = createRikishiFixture("w");
    const l = createRikishiFixture("l");
    expect(kirikaeshi.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });
});

describe("leg-family load composition — sotogake/uchigake trips (C3)", () => {
  // The reap physically works only against a WEIGHT-BEARING leg — a leg the
  // victim is standing on resists being swept aside, toppling them; an
  // unweighted leg just moves freely and nothing happens. leadLegLoad is the
  // substrate's derivation: weight forward onto the lead leg. Composition is
  // experimental-validation: if production crashes it evidences that prior
  // volume came from geometrically-empty windows.
  const sotogake = KIMARITE_STRATEGIES.find((s) => s.id === "sotogake")!;
  const uchigake = KIMARITE_STRATEGIES.find((s) => s.id === "uchigake")!;

  const tripWindow = {
    westCoGOffset: 0.2,   // balance 60 < KAKE_LEAN_STANDARD
    westLeadFoot: -1.0,   // near center
  };

  it("sotogake stays OPEN when the victim's lead leg is loaded (T-C3t1)", () => {
    const ctx = makeCtx({ ...tripWindow, westLeadLegLoad: 0.75 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { style: "yotsu" });
    const l = createRikishiFixture("l");
    expect(sotogake.condition(w, l, ctx, st, "east", "west")).toBe(true);
  });

  it("sotogake is CLOSED when the victim's weight is off the lead leg (T-C3t2)", () => {
    const ctx = makeCtx({ ...tripWindow, westLeadLegLoad: 0.4 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { style: "yotsu" });
    const l = createRikishiFixture("l");
    expect(sotogake.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  it("uchigake is CLOSED when the victim's weight is off the lead leg (T-C3t3)", () => {
    const ctx = makeCtx({ ...tripWindow, westLeadLegLoad: 0.45 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { style: "yotsu" });
    const l = createRikishiFixture("l");
    expect(uchigake.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });
});

describe("leg-family load composition — omata/chongake (C3)", () => {
  // omata (inner-thigh lift) props the victim's thigh with the attacker's
  // own leg and topples them backward over it — the lift only topples when
  // the thigh BEARS the victim's weight; an unweighted thigh just lifts and
  // the victim re-steps. chongake (instep hook twist) hooks the victim's
  // leg as the pivot of the twist — a pivot must be planted and loaded.
  // Both are the same loaded-leg family as sotogake/uchigake. Composition
  // is NOT vacuous within deep-lean states: balance disruption (cogOffset)
  // and lean direction (forwardLean) are independent channels — a backward-
  // leaning victim with disrupted balance has an UNLOADED lead leg and
  // physically cannot be thigh-lifted.
  const omata = KIMARITE_STRATEGIES.find((s) => s.id === "omata")!;
  const chongake = KIMARITE_STRATEGIES.find((s) => s.id === "chongake")!;

  const deepWindow = {
    westCoGOffset: 0.3,   // balance 40 < KAKE_LEAN_EXTREME(60)
    westLeadFoot: -1.0,   // near center
  };

  it("omata stays OPEN when the victim's lead leg is loaded (T-C3o1)", () => {
    const ctx = makeCtx({ ...deepWindow, westLeadLegLoad: 0.75 });
    const st = makeEngineState();
    const w = createRikishiFixture("w");
    const l = createRikishiFixture("l");
    expect(omata.condition(w, l, ctx, st, "east", "west")).toBe(true);
  });

  it("omata is CLOSED when the victim's weight is off the lead leg (T-C3o2)", () => {
    const ctx = makeCtx({ ...deepWindow, westLeadLegLoad: 0.4 });
    const st = makeEngineState();
    const w = createRikishiFixture("w");
    const l = createRikishiFixture("l");
    expect(omata.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  it("chongake stays OPEN when the victim's lead leg is loaded (T-C3c1)", () => {
    const ctx = makeCtx({ ...deepWindow, westLeadLegLoad: 0.75 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { style: "yotsu" });
    const l = createRikishiFixture("l");
    expect(chongake.condition(w, l, ctx, st, "east", "west")).toBe(true);
  });

  it("chongake is CLOSED when the victim's weight is off the lead leg (T-C3c2)", () => {
    const ctx = makeCtx({ ...deepWindow, westLeadLegLoad: 0.4 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { style: "yotsu" });
    const l = createRikishiFixture("l");
    expect(chongake.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });
});

describe("susoharai/tsumatori — frequency-draw passenger repair", () => {
  // Both techniques rode the bare generic atEdge + deep-lean state with no
  // physical discrimination — pure frequency-draw passengers measuring an
  // order of magnitude over target (10.5x / 10.7x). Physical windows:
  // - susoharai (foot sweep): the attacker sweeps the victim's foot with his
  //   own — requires loose contact (a belt grip pins the bodies chest-to-
  //   chest and the sweeping leg cannot swing free) and the victim's foot
  //   light mid-step (a planted foot cannot be swept)
  // - tsumatori (leg grab): the attacker grabs the victim's leg as they move
  //   past — the victim must be MOBILE (controlled retreat or lateral pivot,
  //   same family as susotori) with the grabbed leg light mid-step
  const susoharai = KIMARITE_STRATEGIES.find((s) => s.id === "susoharai")!;
  const tsumatori = KIMARITE_STRATEGIES.find((s) => s.id === "tsumatori")!;

  const edgeDeep = {
    westCoGOffset: 0.3,     // balance 40 < KAKE_LEAN_EXTREME(60)
    westLeadFoot: -3.0,     // at edge band (|foot| >= 2.55)
  };

  it("susoharai stays OPEN for loose-contact sweep on a foot-light victim (T-SH1)", () => {
    const ctx = makeCtx({ ...edgeDeep, westStepPhase: 0.5 });
    const st = makeEngineState();
    const w = createRikishiFixture("w");
    const l = createRikishiFixture("l");
    expect(susoharai.condition(w, l, ctx, st, "east", "west")).toBe(true);
  });

  it("susoharai is CLOSED when the victim's foot is planted (T-SH2)", () => {
    const ctx = makeCtx({ ...edgeDeep, westStepPhase: 0.9 });
    const st = makeEngineState();
    const w = createRikishiFixture("w");
    const l = createRikishiFixture("l");
    expect(susoharai.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  it("susoharai is CLOSED under belt grip — sweeping leg cannot swing (T-SH3)", () => {
    const ctx = makeCtx({ ...edgeDeep, westStepPhase: 0.5, eastGrip: "uwate" });
    const st = makeEngineState();
    const w = createRikishiFixture("w");
    const l = createRikishiFixture("l");
    expect(susoharai.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  it("tsumatori stays OPEN for a mobile retreating victim, leg light (T-TS1)", () => {
    const ctx = makeCtx({ ...edgeDeep, westStepPhase: 0.5, westMomentumX: -0.5 });
    const st = makeEngineState();
    const w = createRikishiFixture("w");
    const l = createRikishiFixture("l");
    expect(tsumatori.condition(w, l, ctx, st, "east", "west")).toBe(true);
  });

  it("tsumatori is CLOSED when the victim is stationary — no moving leg to grab (T-TS2)", () => {
    const ctx = makeCtx({ ...edgeDeep, westStepPhase: 0.5, westMomentumX: 0 });
    const st = makeEngineState();
    const w = createRikishiFixture("w");
    const l = createRikishiFixture("l");
    expect(tsumatori.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  it("tsumatori is CLOSED when the victim's leg is planted (T-TS3)", () => {
    const ctx = makeCtx({ ...edgeDeep, westStepPhase: 0.9, westMomentumX: -0.5 });
    const st = makeEngineState();
    const w = createRikishiFixture("w");
    const l = createRikishiFixture("l");
    expect(tsumatori.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });
});

describe("nimaigeri — loaded-leg kick-out composition", () => {
  // nimaigeri kicks the victim's SUPPORTING leg out from under them — the
  // kick topples only when the leg bears weight; kicking an unweighted leg
  // just displaces it and the victim re-steps. Same loaded-leg physics as
  // the trip family, inverse of the foot-light sweep family. Repaired from
  // a bare deep-lean frequency-draw passenger (11.8x over target after the
  // susoharai/tsumatori repairs redistributed within the state family).
  const nimaigeri = KIMARITE_STRATEGIES.find((s) => s.id === "nimaigeri")!;

  const deepLean = {
    westCoGOffset: 0.3,   // balance 40 < KAKE_LEAN_EXTREME(60)
  };

  it("nimaigeri stays OPEN when the victim's supporting leg is loaded (T-NM1)", () => {
    const ctx = makeCtx({ ...deepLean, westLeadLegLoad: 0.75 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { style: "yotsu" });
    const l = createRikishiFixture("l");
    expect(nimaigeri.condition(w, l, ctx, st, "east", "west")).toBe(true);
  });

  it("nimaigeri is CLOSED when the victim's leg is unweighted (T-NM2)", () => {
    const ctx = makeCtx({ ...deepLean, westLeadLegLoad: 0.4 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { style: "yotsu" });
    const l = createRikishiFixture("l");
    expect(nimaigeri.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });
});

describe("kimedashi — inside arm-control composition", () => {
  // The arm-lock force-out requires immobilizing the victim's arms — inside
  // grip positions (shitate/morozashi). uwate attacks belt/back, not arms.
  // In-vivo attribution: 2.3x overshoot split evenly terminal/window — both
  // paths were grip-blind. Window composition mirrors the terminal repair.
  const kimedashi = KIMARITE_STRATEGIES.find((s) => s.id === "kimedashi")!;

  const edgeWindow = {
    westLeadFoot: -3.0,    // at edge
    westCoGOffset: 0.05,   // balance 90 — victim NOT collapsed
  };

  it("kimedashi stays OPEN with inside grip at the edge (T-KD1)", () => {
    const ctx = makeCtx({ ...edgeWindow, eastGrip: "shitate" });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { stats: { power: 80 },});
    const l = createRikishiFixture("l");
    expect(kimedashi.condition(w, l, ctx, st, "east", "west")).toBe(true);
  });

  it("kimedashi is CLOSED under uwate grip — overarm cannot lock arms (T-KD2)", () => {
    const ctx = makeCtx({ ...edgeWindow, eastGrip: "uwate" });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { stats: { power: 80 },});
    const l = createRikishiFixture("l");
    expect(kimedashi.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });
});


describe("abisetaoshi — full-body-weight press composition", () => {
  // JSA definition: the victim arched backward like a bow or hips broken low,
  // and the winner pours his ENTIRE body weight over the victim to crush him
  // down. In-vivo census of window-open states: victim weight-back is already
  // near-universal (97.5% — the victim-posture physics is correctly matched),
  // but 38% of opens have the winner's weight neutral/backward — physically
  // incapable of pouring weight over. The winner forward-investment clause is
  // the honest discriminator; in-vivo production was 2.1x over target.
  const abisetaoshi = KIMARITE_STRATEGIES.find((s) => s.id === "abisetaoshi")!;

  const pressWindow = {
    eastGrip: "shitate" as const,  // belt contact
    westCoGOffset: 0.15,           // victim balance 70 — posture broken
    eastLeadLegLoad: 0.8,          // winner weight poured deep forward
    eastArmLock: 0,
    westArmLock: 0,
    westLeadLegLoad: 0.2,          // victim arched backward like a bow
  };

  it("abisetaoshi stays OPEN with the winner's weight poured forward (T-AB1)", () => {
    const ctx = makeCtx({ ...pressWindow });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { stats: { power: 80 } });
    const l = createRikishiFixture("l");
    expect(abisetaoshi.condition(w, l, ctx, st, "east", "west")).toBe(true);
  });

  it("abisetaoshi is CLOSED when the winner's weight is neutral — cannot pour weight he does not commit (T-AB2)", () => {
    const ctx = makeCtx({ ...pressWindow, eastLeadLegLoad: 0.5 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { stats: { power: 80 } });
    const l = createRikishiFixture("l");
    expect(abisetaoshi.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  it("abisetaoshi is CLOSED when the winner's weight is backward — leaning away cannot crush (T-AB3)", () => {
    const ctx = makeCtx({ ...pressWindow, eastLeadLegLoad: 0.3 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { stats: { power: 80 } });
    const l = createRikishiFixture("l");
    expect(abisetaoshi.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  it("abisetaoshi is CLOSED when the victim is NOT arched backward — upright resistance is yorikiri/yoritaoshi territory (T-AB4)", () => {
    const ctx = makeCtx({ ...pressWindow, westLeadLegLoad: 0.5 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { stats: { power: 80 } });
    const l = createRikishiFixture("l");
    expect(abisetaoshi.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  it("abisetaoshi stays OPEN at moderate arch depth — the hips-breaking-low variant (T-AB6)", () => {
    // Census-driven refinement: the 20-basho deep run measured production at
    // 0.5x target with the 0.3 ceiling, and the near-miss joint census showed
    // the rejected mass concentrated at victim load 0.3-0.45 — victims with
    // hips breaking low but not yet full bow-arch. The JSA definition admits
    // both failure modes ("arched backward like a bow OR the hips break").
    const ctx = makeCtx({ ...pressWindow, westLeadLegLoad: 0.4 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { stats: { power: 80 } });
    const l = createRikishiFixture("l");
    expect(abisetaoshi.condition(w, l, ctx, st, "east", "west")).toBe(true);
  });

  it("abisetaoshi is CLOSED when the victim lean is shallow — weight barely back is force-out territory (T-AB7)", () => {
    const ctx = makeCtx({ ...pressWindow, westLeadLegLoad: 0.46 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { stats: { power: 80 } });
    const l = createRikishiFixture("l");
    expect(abisetaoshi.condition(w, l, ctx, st, "east", "west")).toBe(false);
  });

  it("abisetaoshi stays OPEN at the boundary arch depth (T-AB5)", () => {
    const ctx = makeCtx({ ...pressWindow, westLeadLegLoad: 0.29 });
    const st = makeEngineState();
    const w = createRikishiFixture("w", { stats: { power: 80 } });
    const l = createRikishiFixture("l");
    expect(abisetaoshi.condition(w, l, ctx, st, "east", "west")).toBe(true);
  });
});

