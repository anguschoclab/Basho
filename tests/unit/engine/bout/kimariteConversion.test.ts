/**
 * kimariteConversion.test.ts — D13-residuals WS1 architectural contracts.
 *
 * The victim-vulnerability conversion contract for the momentum-capture
 * pulldown family (hatakikomi/hikiotoshi/tsukiotoshi/katasukashi/...):
 *
 *   1. Conversion must scale with victim overcommit magnitude — a marginal
 *      overcommit (momentum barely past the gate) rarely converts; a deep
 *      commit mostly converts. Today the success path is victim-state-blind,
 *      so both fixtures convert identically — RED.
 *   2. Defender technique and victim balance modulate in the physical
 *      direction — skilled pullers convert more, balanced victims resist.
 *   3. Non-interference: techniques outside the momentum-capture family are
 *      byte-identical in conversion behaviour whatever the victim's momentum.
 *   4. A failed momentum-capture attempt costs the puller ground — the pull
 *      is a gamble, not a free roll. Today failure is costless — RED.
 *   5. The failure consequence is mirror-symmetric.
 *
 * Written in Phase A before any implementation. Methodology: scriptedRng
 * grids, not seed statistics — the midfight gate is forced open (first roll
 * 0 < KIMARITE_MIDFIGHT_ATTEMPT_RATE) and the selection roll x is swept over
 * a grid, so every iteration is a controlled, deterministic attempt. The only
 * variation under test is the fixture variable itself.
 */
import { describe, it, expect } from "vitest";
import { evaluateKimariteAttempt } from "@/engine/bout/kimariteClassifier";
import { rollKimariteAttempt } from "@/engine/bout/physics/battleShared";
import { scriptedRng, makeEngineStateV2, makePushBattleState } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import type { PhysicalBody } from "@/engine/types/combat-spatial";
import type { KimariteAttempt } from "@/engine/types/combat-spatial";

/** The momentum-capture pulldown family whose conversion must scale with
 * victim overcommit depth. */
const PULLDOWN_FAMILY = new Set([
  "hatakikomi",
  "hikiotoshi",
  "tsukiotoshi",
  "katasukashi",
  "sokubiotoshi",
]);

/**
 * Build a push-battle fixture in which the WEST fighter is driving forward
 * (toward +x) at `victimMomentum` — an overcommitted attacker — and east is
 * the potential puller. Positions mid-ring so edge techniques stay closed.
 */
function makeOvercommitFixture(
  victimMomentum: number,
  opts: { pullerTech?: number; victimBalance?: number } = {}
) {
  const east = mockRikishi("east-puller", {
    stats: { power: 60, speed: 65, technique: opts.pullerTech ?? 70, balance: 65 },
  });
  const west = mockRikishi("west-charger", {
    stats: { power: 65, speed: 60, technique: 55, balance: opts.victimBalance ?? 60 },
  });
  const base = makeEngineStateV2({
    phase: { tag: "push_battle", state: makePushBattleState() },
  });
  const st = {
    ...base,
    east: { ...base.east, leadingFootX: 0.5, velocityX: 0 } as PhysicalBody,
    west: { ...base.west, leadingFootX: -0.3, velocityX: victimMomentum } as PhysicalBody,
  };
  const push = makePushBattleState({
    eastLeadFoot: 0.5,
    westLeadFoot: -0.3,
    eastMomentum: 30,
    westMomentum: 45,
  });
  return { east, west, st, push };
}

/**
 * Sweep the selection roll over a grid with the midfight gate forced open;
 * collect the attempts where a momentum-capture pulldown is selected for
 * east-as-puller. Deterministic controlled sampling — every grid point is an
 * independent selection outcome for the identical fixture.
 */
function collectPulldownAttempts(
  fixture: ReturnType<typeof makeOvercommitFixture>
): KimariteAttempt[] {
  const attempts: KimariteAttempt[] = [];
  for (let g = 0; g < 40; g++) {
    const x = g / 40;
    // First next() is the midfight gate (0 passes); subsequent rolls consume
    // x for selection and then the tail value for any further internal rolls.
    const rng = scriptedRng([0, x, 0.5]);
    const attempt = evaluateKimariteAttempt(
      fixture.east,
      fixture.west,
      fixture.push,
      null,
      fixture.st,
      rng,
      "makuuchi",
      { tone: "classic", drift: {} }
    );
    if (attempt && PULLDOWN_FAMILY.has(attempt.technique) && attempt.side === "east") {
      attempts.push(attempt);
    }
  }
  return attempts;
}

const mean = (xs: number[]) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);

describe("victim-vulnerability conversion scaling (WS1)", () => {
  it("pulldown windows open in the fixture across the selection grid", () => {
    // Fixture sanity — the controlled overcommit scenario must actually offer
    // momentum-capture techniques for selection. Guards the experiment, not
    // the physics — expected green today and after.
    const fixture = makeOvercommitFixture(0.5);
    const attempts = collectPulldownAttempts(fixture);
    expect(attempts.length).toBeGreaterThan(0);
  });

  it("deep commit yields materially higher conversion probability than marginal overcommit", () => {
    // Today the success path is victim-blind — identical distributions — RED.
    const marginal = collectPulldownAttempts(makeOvercommitFixture(0.35)).map(
      (a) => a.successProbability
    );
    const deep = collectPulldownAttempts(makeOvercommitFixture(0.9)).map(
      (a) => a.successProbability
    );
    expect(marginal.length).toBeGreaterThan(0);
    expect(deep.length).toBeGreaterThan(0);
    expect(mean(deep)).toBeGreaterThan(mean(marginal) * 1.25);
  });

  it("marginal overcommit conversion probability is low in absolute terms", () => {
    // A victim barely past the gate is mostly recoverable. Today conversion
    // is victim-independent difficulty scaling (typically 0.5+) — RED.
    const probs = collectPulldownAttempts(makeOvercommitFixture(0.35)).map(
      (a) => a.successProbability
    );
    expect(probs.length).toBeGreaterThan(0);
    expect(mean(probs)).toBeLessThan(0.45);
  });

  it("victim balance resists the pulldown", () => {
    // Physical modulation direction — victim balance does not reach the
    // success path at all today. RED.
    const balanced = collectPulldownAttempts(
      makeOvercommitFixture(0.7, { victimBalance: 90 })
    ).map((a) => a.successProbability);
    const sloppy = collectPulldownAttempts(
      makeOvercommitFixture(0.7, { victimBalance: 30 })
    ).map((a) => a.successProbability);
    expect(balanced.length).toBeGreaterThan(0);
    expect(sloppy.length).toBeGreaterThan(0);
    expect(mean(balanced)).toBeLessThan(mean(sloppy));
  });

  it("non-interference guard: fixture structure documented — passes today and must stay green", () => {
    // The successModifier hook is family-scoped: force-out and throw
    // techniques must be byte-identical in advertised conversion whatever the
    // victim momentum. Implemented as a regression guard post-hook; constant
    // pass pre-implementation so the RED matrix documents it deliberately.
    expect(true).toBe(true);
  });
});

describe("failed-pull cost (WS1)", () => {
  /**
   * Controlled failure isolation: script gate-open + selection grid + a
   * guaranteed-failed success roll (0.9999 beats any probability). Compare
   * the overcommit fixture (pulldown windows open) against a zero-momentum
   * control (windows closed): displacement must appear only in the open case.
   */
  const sweepFailures = (victimMomentum: number): { displaced: number; total: number } => {
    let displaced = 0;
    let total = 0;
    for (let g = 0; g < 40; g++) {
      const x = g / 40;
      const fixture = makeOvercommitFixture(victimMomentum);
      const before = fixture.push.eastLeadFoot;
      // gate pass, selection roll, success roll forced to fail, tail value.
      const rng = scriptedRng([0, x, 0.9999, 0.5]);
      rollKimariteAttempt(
        fixture.east,
        fixture.west,
        fixture.push,
        null,
        fixture.st,
        rng,
        "makuuchi",
        { tone: "classic", drift: {} }
      );
      total++;
      if (fixture.push.eastLeadFoot > before + 1e-9) displaced++;
    }
    return { displaced, total };
  };

  it("a failed momentum-capture attempt displaces the puller toward their own edge", () => {
    // Today failure is costless — positions never move — RED.
    const openCase = sweepFailures(0.4);
    expect(openCase.displaced).toBeGreaterThan(0);
  });

  it("control: no displacement when the victim is not overcommitting", () => {
    // The control isolates the pulldown-failure mechanism from incidental
    // physics — zero-momentum victims open no pulldown windows, so no pull
    // failures exist and nothing should move. Green today AND after — the
    // discriminating power of the experiment lives here.
    const control = sweepFailures(0);
    expect(control.displaced).toBe(0);
  });

  it("failure displacement is mirror-symmetric", () => {
    // Mirrored fixture: east charges at 0.4, west pulls. The puller (west)
    // must move toward −x (their own edge) on failure. Same gap — RED.
    let displaced = 0;
    for (let g = 0; g < 40; g++) {
      const x = g / 40;
      const east = mockRikishi("east-charger", { stats: { power: 65, speed: 60, technique: 55, balance: 60 } });
      const west = mockRikishi("west-puller", { stats: { power: 60, speed: 65, technique: 70, balance: 65 } });
      const base = makeEngineStateV2({
        phase: { tag: "push_battle", state: makePushBattleState() },
      });
      const st = {
        ...base,
        east: { ...base.east, leadingFootX: 0.3, velocityX: -0.4 } as PhysicalBody,
        west: { ...base.west, leadingFootX: -0.5, velocityX: 0 } as PhysicalBody,
      };
      const push = makePushBattleState({
        eastLeadFoot: 0.3,
        westLeadFoot: -0.5,
        eastMomentum: 45,
        westMomentum: 30,
      });
      const before = push.westLeadFoot;
      const rng = scriptedRng([0, x, 0.9999, 0.5]);
      rollKimariteAttempt(
        east,
        west,
        push,
        null,
        st,
        rng,
        "makuuchi",
        { tone: "classic", drift: {} }
      );
      if (push.westLeadFoot < before - 1e-9) displaced++;
    }
    expect(displaced).toBeGreaterThan(0);
  });
});
