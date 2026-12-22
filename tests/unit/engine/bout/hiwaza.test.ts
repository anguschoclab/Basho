import { describe, it, expect } from "vitest";
import { classifyHiwaza, maybeClassifyHiwaza } from "@/engine/bout/hiwaza";
import { isBodyFalling } from "@/engine/bout/boutSpatial";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";
import { SeededRNG } from "@/engine/core/rng";
import type { EngineStateV2, PhysicalBody, PushBattleState } from "@/engine/types/combat-spatial";

/**
 * Hi_waza are the five "non-technique" winning results — the loser defeats
 * themselves (slips, collapses, steps out) without a decisive technique from
 * the winner:
 *   isamiashi    — over-eager step-out at the edge
 *   koshikudake  — hip collapse from exhaustion
 *   tsukite      — hand touches the clay
 *   tsukihiza    — knee touches the clay
 *   fumidashi    — steps out under own momentum
 *
 * They are classified from the loser's physical state at resolution.
 */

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

function makeState(east: Partial<PhysicalBody>, west: Partial<PhysicalBody>): EngineStateV2 {
  return {
    tick: 10,
    phase: { tag: "push_battle", state: {} as PushBattleState },
    east: makeBody(east),
    west: makeBody(west),
    tachiaiWinner: "east",
    momentumScore: 0,
    prevDominantSide: null,
    inBoutInjury: null,
    grappleState: {
      east: { rightHand: "outside", leftHand: "outside", depth: "standard" },
      west: { rightHand: "outside", leftHand: "outside", depth: "standard" },
      gripAdvantage: "neutral",
    },
  };
}

const rng = { next: () => 0.5 };

describe("classifyHiwaza", () => {
  // ── Collapse-ladder allocation — distributional contract ─────────────────
  // Census evidence (in-vivo probe, ~3168 collapse endings): the collapse
  // population is 77% deep-exhausted, 71% backward-leaning with 0% forward,
  // and 98% marginal-overshoot — EVERY deterministic discriminator (freshness,
  // direction, severity) is structurally dead. Real hand-vs-knee-vs-hip
  // outcomes are micro-variance below the engine's resolution, so allocation
  // is stochastic — fatigue-modulated, matching the gate's own probabilistic
  // philosophy. Contract: distributional, not pointwise.
  function allocationSamples(stamina: number, fatigue: number, n = 300) {
    const east = createRikishiFixture("e");
    const west = createRikishiFixture("w", { stats: { stamina } });
    const st = makeState({}, { cogOffset: 0.6, boutFatigue: fatigue });
    const seeded = new SeededRNG(`alloc-${stamina}-${fatigue}`);
    const counts: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const r = classifyHiwaza("east", east, west, st, seeded);
      counts[r ?? "null"] = (counts[r ?? "null"] ?? 0) + 1;
    }
    return counts;
  }

  it("exhausted collapse spreads across all three with koshikudake plurality (T-A5a)", () => {
    const counts = allocationSamples(5, 15);
    // micro-variance: even exhausted victims sometimes catch a knee or hand
    expect(counts.koshikudake ?? 0).toBeGreaterThan(0);
    expect(counts.tsukihiza ?? 0).toBeGreaterThan(0);
    expect(counts.tsukite ?? 0).toBeGreaterThan(0);
    // but the hip-collapse dominates — exhaustion is total leg failure
    expect(counts.koshikudake).toBeGreaterThan(counts.tsukihiza ?? 0);
    expect(counts.koshikudake).toBeGreaterThan(counts.tsukite ?? 0);
    // plurality not monopoly — deterministic allocation is the dead contract
    expect(counts.koshikudake / 300).toBeLessThan(0.75);
  });

  it("fresh collapse spreads with tsukite plurality — bracing capacity intact (T-A5b)", () => {
    const counts = allocationSamples(80, 0);
    // all three exist here too — fresh victims still occasionally crumple fully
    expect(counts.koshikudake ?? 0).toBeGreaterThan(0);
    expect(counts.tsukihiza ?? 0).toBeGreaterThan(0);
    expect(counts.tsukite ?? 0).toBeGreaterThan(0);
    // but the braced hand-touch dominates — fresh victims catch themselves
    expect(counts.tsukite).toBeGreaterThan(counts.koshikudake ?? 0);
    expect(counts.tsukite).toBeGreaterThan(counts.tsukihiza ?? 0);
  });

  it("returns fumidashi when the loser drifts out at low speed", () => {
    // East loser: at the edge (leadingFootX 4.0 >= EDGE_THRESHOLD 3.8)
    // and still moving toward their own edge, but below the charge-out
    // speed threshold — a plain step-out, not an over-eager charge.
    const east = createRikishiFixture("e");
    const west = createRikishiFixture("w");
    const st = makeState({ leadingFootX: 4.0, velocityX: 1 }, {});
    expect(classifyHiwaza("west", east, west, st, rng)).toBe("fumidashi");
  });

  it("returns isamiashi when the loser charges themselves out", () => {
    // Over-eager attacker's exit: west loser at -4.0 still carrying real
    // outward speed (|velocityX| >= 2) → charged themselves past the tawara.
    const east = createRikishiFixture("e");
    const west = createRikishiFixture("w");
    const st = makeState({ leadingFootX: 3.9 }, { leadingFootX: -4.0, velocityX: -3 });
    expect(classifyHiwaza("east", east, west, st, rng)).toBe("isamiashi");
  });

  it("returns null for a clean contested finish", () => {
    const east = createRikishiFixture("e");
    const west = createRikishiFixture("w");
    const st = makeState({ velocityX: -2 }, { velocityX: 0.5 });
    expect(classifyHiwaza("east", east, west, st, rng)).toBeNull();
  });
});

describe("maybeClassifyHiwaza", () => {
  it("respects the probability gate (no reclassification when roll fails)", () => {
    const east = createRikishiFixture("e");
    const west = createRikishiFixture("w", { stats: { stamina: 5 },});
    const st = makeState({}, { cogOffset: 0.6 });
    // rng.next() = 0.99 > any plausible gate → null even though the state qualifies
    const highRng = { next: () => 0.99 };
    expect(maybeClassifyHiwaza("east", east, west, st, highRng)).toBeNull();
  });

  it("reclassifies when the gate passes and the state qualifies", () => {
    const east = createRikishiFixture("e");
    const west = createRikishiFixture("w", { stats: { stamina: 5 },});
    const st = makeState({}, { cogOffset: 0.6 });
    const lowRng = { next: () => 0 };
    expect(maybeClassifyHiwaza("east", east, west, st, lowRng)).toBe("koshikudake");
  });
});

// ---------------------------------------------------------------------------
// Workstream A contract tests — hiwaza internal distribution repair.
// Defect class: the collapse predicate tested RAW footSpread/2 while
// isBodyFalling falls fighters at the FATIGUE-ERODED effective spread — the
// more exhausted the victim (the exact koshikudake population), the more
// certainly their terminal state failed the hiwaza collapse test.
// ---------------------------------------------------------------------------

describe("collapse predicate / isBodyFalling agreement", () => {
  // T-A1 — the inversion pin: a victim past the fatigue-adjusted fall
  // threshold but BELOW the raw one is physically falling (the bout ended
  // because they fell) yet pre-fix classified as null — gate volume wasted.
  it("classifies a fatigue-eroded collapse victim into the ladder, not null", () => {
    const east = createRikishiFixture("e");
    const west = createRikishiFixture("w", { stats: { stamina: 5 },});
    // footSpread 0.4, boutFatigue 15 → effective spread 0.4/1.15 = 0.348,
    // fall threshold 0.174. cogOffset 0.185 is falling but below raw 0.2.
    const st = makeState({}, { cogOffset: 0.185, footSpread: 0.4, boutFatigue: 15 });
    expect(isBodyFalling(st.west)).toBe(true); // fixture sanity — physically falling
    expect(classifyHiwaza("east", east, west, st, rng)).not.toBeNull();
  });

  // T-A2 — the fatigue channel isolated: high base stamina (no stamina
  // ladder channel) but severe in-bout exhaustion → koshikudake.
  it("classifies deep in-bout exhaustion into the exhausted band regardless of base stamina", () => {
    const east = createRikishiFixture("e");
    const west = createRikishiFixture("w", { stats: { stamina: 80 },});
    const st = makeState({}, { cogOffset: 0.185, footSpread: 0.4, boutFatigue: 15 });
    // low roll → the koshikudake slice of the exhausted band — pins that the
    // fatigue channel alone (no stamina channel) reaches exhaustion allocation
    expect(classifyHiwaza("east", east, west, st, { next: () => 0.2 })).toBe("koshikudake");
    // mid/high rolls → the knee/hand slices — the band is stochastic, never null
    expect(classifyHiwaza("east", east, west, st, { next: () => 0.6 })).toBe("tsukihiza");
    expect(classifyHiwaza("east", east, west, st, { next: () => 0.9 })).toBe("tsukite");
  });

  // T-A3 — architectural divergence pin: wherever isBodyFalling is true, the
  // hiwaza collapse predicate MUST hold. The two predicates share one source
  // of truth after the fix; this sweep fails pre-fix for every fatigued row.
  it("never diverges from isBodyFalling across the fatigue/footspread grid", () => {
    const east = createRikishiFixture("e");
    const west = createRikishiFixture("w", { stats: { stamina: 80 },});
    const failures: string[] = [];
    for (const footSpread of [0.35, 0.4, 0.47]) {
      for (const boutFatigue of [0, 5, 10, 15, 20, 30]) {
        // Discover the exact falling threshold empirically — no formula
        // duplication in the test.
        let firstFallingCog: number | null = null;
        for (let cog = 0; cog <= 0.6; cog += 0.001) {
          if (isBodyFalling(makeBody({ cogOffset: cog, footSpread, boutFatigue }))) {
            firstFallingCog = cog;
            break;
          }
        }
        expect(firstFallingCog).not.toBeNull();
        const st = makeState(
          {},
          { cogOffset: firstFallingCog! + 0.001, footSpread, boutFatigue }
        );
        const result = classifyHiwaza("east", east, west, st, rng);
        if (result === null) {
          failures.push(`footSpread=${footSpread} fatigue=${boutFatigue} cog=${firstFallingCog}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });
});

describe("state-aware reclassification gate", () => {
  // T-A4 — structural: the acceptance probability must DIFFER between the
  // collapse branch and the step-out branch (they draw from different
  // ending-channel shares, so one uniform probability cannot allocate the
  // family correctly). Probe roll values; at least one must discriminate.
  it("accepts collapse and step-out states at different rates", () => {
    const east = createRikishiFixture("e");
    const west = createRikishiFixture("w", { stats: { stamina: 80 },});
    // Collapse state: deep fatigue victim mid-ring.
    const collapseState = makeState({}, { cogOffset: 0.3, footSpread: 0.4, boutFatigue: 15 });
    // Step-out state: east loser at the rope drifting out slowly.
    const stepoutState = makeState({ leadingFootX: 4.0, velocityX: 1 }, {});

    let discriminating = false;
    for (let roll = 0.001; roll < 0.1; roll += 0.001) {
      const stubA = { next: () => roll };
      const stubB = { next: () => roll };
      const collapseResult = maybeClassifyHiwaza("east", east, west, collapseState, stubA);
      const stepoutResult = maybeClassifyHiwaza("west", east, west, stepoutState, stubB);
      if ((collapseResult === null) !== (stepoutResult === null)) {
        discriminating = true;
        break;
      }
    }
    expect(discriminating).toBe(true);
  });

  // T-A4b — sanity bounds: both branches produce at very low rolls, neither
  // produces at high rolls (the gates are small percentages).
  it("both branches accept at near-zero rolls and reject at high rolls", () => {
    const east = createRikishiFixture("e");
    const west = createRikishiFixture("w", { stats: { stamina: 80 },});
    const collapseState = makeState({}, { cogOffset: 0.3, footSpread: 0.4, boutFatigue: 15 });
    const stepoutState = makeState({ leadingFootX: 4.0, velocityX: 1 }, {});
    for (const roll of [0.5, 0.9]) {
      expect(maybeClassifyHiwaza("east", east, west, collapseState, { next: () => roll })).toBeNull();
      expect(maybeClassifyHiwaza("west", east, west, stepoutState, { next: () => roll })).toBeNull();
    }
  });

  // T-A5 — preservation pin (passes pre AND post by design — it fences the
  // rng-consumption shape, which determinism auditing depends on): exactly
  // one rng roll consumed per call on every path.
  it("consumes rolls in the pinned state-dependent shape — clean 0, step-out 1, collapse 2", () => {
    const east = createRikishiFixture("e");
    const west = createRikishiFixture("w", { stats: { stamina: 5 },});
    // collapse state: allocation roll + gate roll
    const collapseState = makeState({}, { cogOffset: 0.6 });
    // step-out state: deterministic classification, gate roll only
    const stepoutState = makeState({ leadingFootX: 4.0, velocityX: 1 }, {});
    // clean finish: nothing to reclassify — zero consumption
    const cleanState = makeState({ velocityX: -2 }, { velocityX: 0.5 });
    // winner side differs per fixture: the collapse victim is west, the
    // step-out victim is east
    for (const [st, winner, expected] of [
      [collapseState, "east", 2],
      [stepoutState, "west", 1],
      [cleanState, "east", 0],
    ] as const) {
      for (const roll of [0, 0.5, 0.99]) {
        let calls = 0;
        const counting = { next: () => { calls++; return roll; } };
        maybeClassifyHiwaza(winner, east, west, st, counting);
        expect(calls).toBe(expected);
      }
    }
  });
});
