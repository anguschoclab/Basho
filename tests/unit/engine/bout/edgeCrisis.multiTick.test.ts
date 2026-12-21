/**
 * edgeCrisis.multiTick.test.ts — D13 architectural contract tests for the
 * edge-crisis rope phase.
 *
 * Target semantics (validated structural findings, measurement-first plan):
 *  - a crisis is a continuous rope battle, not one-tick sudden death: a failed
 *    escape evaluation must NOT end the bout while the defender remains inside
 *    the forced-out threshold;
 *  - forced exits happen when the toe position genuinely crosses the
 *    forced-out threshold (terminal log carries `forced: true`);
 *  - escapes must be possible at production-scale pressure (momentum 30-100,
 *    not the 5.0 of the legacy bonus tests) — today's hard-gate unit mismatch
 *    makes them literally impossible;
 *  - a successful escape repositions the defender far enough inward that the
 *    next battle tick does not automatically re-enter crisis.
 *
 * RED verification (pre-implementation): every statistical contract below
 * fails on current code because crises are one-tick sudden death and the
 * escape gate is unit-mismatched. Tests are written against stable public
 * entry points (buildEdgeCrisis/tickEdgeCrisis) so they survive the redesign.
 */
import { describe, it, expect } from "vitest";
import { tickEdgeCrisis, buildEdgeCrisis } from "@/engine/bout/physics/edgeCrisis";
import { makeEngineStateV2, makePhysicalBody, makePushBattleState, makeBeltBattleState } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import { SeededRNG } from "@/engine/core/rng";
import { EDGE_THRESHOLD } from "@/engine/types/combat-spatial";
import type { EngineStateV2, BeltBattleState } from "@/engine/types/combat-spatial";
import type { BoutLogEntry } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";
import type { KimariteId } from "@/engine/types/combat";
import type { Side } from "@/engine/types/banzuke";

type CrisisOutcome = { winner?: Side; kimarite?: KimariteId; escaped?: true } | undefined;

interface CrisisOpts {
  attackerMomentum?: number;
  defenderForce?: number;
  defenderAngle?: number;
  defenderStats?: Record<string, number>;
  attackerStats?: Record<string, number>;
  defenderEdgeEscapeBonus?: number;
  attackerEdgeFinishBonus?: number;
  footAtEntry?: number;
  prev?: "push_battle" | "belt_battle";
  belt?: BeltBattleState;
}

function profileOverrides(o: { edgeEscapeBonus?: number; edgeFinishBonus?: number } = {}) {
  return {
    archetypeBehavior: {
      tachiaiSpeedBonus: 0,
      lateralMovementBonus: 0,
      edgeEscapeBonus: o.edgeEscapeBonus ?? 0,
      beltTorqueBonus: 0,
      pushVelocityBonus: 0,
    },
    bodyTypeBehavior: {
      tachiaiSpeedBonus: 0,
      lateralMovementBonus: 0,
      beltTorqueBonus: 0,
      pushVelocityBonus: 0,
      edgeFinishBonus: o.edgeFinishBonus ?? 0,
    },
  };
}

/**
 * West is the crisis-side defender at the west rope (negative x); east is the
 * attacker. Pressure scale is production-realistic by default (momentum 45+).
 */
function crisisFixture(o: CrisisOpts = {}): {
  st: EngineStateV2;
  east: Rikishi;
  west: Rikishi;
} {
  const west = mockRikishi("west", {
    stats: {
      power: 50, speed: 50, balance: 50, mental: 50, technique: 50, stamina: 90,
      ...(o.defenderStats ?? {}),
    },
    combatProfile: profileOverrides({ edgeEscapeBonus: o.defenderEdgeEscapeBonus }),
  });
  const east = mockRikishi("east", {
    stats: {
      power: 50, speed: 50, balance: 50, mental: 50, technique: 50, stamina: 90,
      ...(o.attackerStats ?? {}),
    },
    combatProfile: profileOverrides({ edgeFinishBonus: o.attackerEdgeFinishBonus }),
  });
  const foot = o.footAtEntry ?? EDGE_THRESHOLD + 0.05;
  const westBody = makePhysicalBody({
    x: -foot,
    leadingFootX: -foot,
    facingAngle: o.defenderAngle ?? 0,
  });
  const eastBody = makePhysicalBody({ x: 2.4, leadingFootX: 2.4 });
  const st = makeEngineStateV2({ tick: 5, east: eastBody, west: westBody });
  const push = makePushBattleState({
    eastForce: 50,
    westForce: o.defenderForce ?? 50,
    eastLeadFoot: 2.4,
    westLeadFoot: -foot,
    eastMomentum: o.attackerMomentum ?? 50,
    westMomentum: 50,
  });
  st.phase = buildEdgeCrisis("west", push, o.belt, o.prev ?? "push_battle", st);
  return { st, east, west };
}

/** Drive a crisis until it resolves (winner), escapes, or hits the tick cap. */
function driveCrisis(
  st: EngineStateV2,
  east: Rikishi,
  west: Rikishi,
  rng: SeededRNG,
  log: BoutLogEntry[],
  maxTicks = 20
): { outcome: CrisisOutcome; ticks: number } {
  let outcome: CrisisOutcome;
  let ticks = 0;
  for (let t = 0; t < maxTicks; t++) {
    outcome = tickEdgeCrisis(rng, east, west, st, log);
    ticks++;
    if (outcome?.winner || outcome?.escaped) break;
  }
  return { outcome, ticks };
}

/** Extract the live push state after an escape — must be a battle phase. */
function pushStateAfterEscape(st: EngineStateV2) {
  if (st.phase.tag === "belt_battle") return st.phase.push;
  if (st.phase.tag === "push_battle") return st.phase.state;
  throw new Error(`unexpected phase after escape: ${st.phase.tag}`);
}

describe("edge crisis — no sub-threshold sudden death", () => {
  it("does not end the bout while the defender remains inside the forced-out threshold", () => {
    // Entry barely past the edge trigger: initial toe ≈ 0. Moderate pressure so
    // the toe cannot cross 1.5 in a single tick under any sane coefficient set.
    const { st, east, west } = crisisFixture({
      attackerMomentum: 35,
      defenderForce: 35,
      footAtEntry: EDGE_THRESHOLD + 0.01,
    });
    const rng = new SeededRNG("mt-no-sudden-death");
    const log: BoutLogEntry[] = [];
    const result = tickEdgeCrisis(rng, east, west, st, log);
    // Contract: the crisis continues (undefined) or the defender escapes — a
    // winner is never produced while the toe is far inside the forced-out line.
    expect(result?.winner).toBeUndefined();
  });
});

describe("edge crisis — forced exits are genuine rope crossings", () => {
  it("dominant pressure ends most rope battles through the forced-out threshold", () => {
    let resolved = 0;
    let forcedEndings = 0;
    for (let i = 0; i < 20; i++) {
      const { st, east, west } = crisisFixture({
        attackerMomentum: 70,
        defenderForce: 35,
        footAtEntry: EDGE_THRESHOLD + 0.01,
      });
      const log: BoutLogEntry[] = [];
      const rng = new SeededRNG(`fo-${i}`);
      const { outcome } = driveCrisis(st, east, west, rng, log);
      if (outcome?.winner) {
        resolved++;
        const forced = log.some(
          (e) => e.phase === "edge_crisis" && e.data?.forced === true
        );
        if (forced) forcedEndings++;
      }
    }
    expect(resolved).toBeGreaterThan(0);
    // An overmatched defender carried backward should cross the bales, not
    // simply give up — the large majority of endings are genuine forced-outs.
    expect(forcedEndings / resolved).toBeGreaterThan(0.5);
  });
});

describe("edge crisis — multi-tick rope battles exist", () => {
  it("force-parity crises produce multi-tick stands in a substantial share of cases", () => {
    let crises = 0;
    let multiTick = 0;
    for (let i = 0; i < 20; i++) {
      const { st, east, west } = crisisFixture({
        attackerMomentum: 45,
        defenderForce: 45,
        defenderAngle: 0.1,
      });
      const log: BoutLogEntry[] = [];
      const rng = new SeededRNG(`par-${i}`);
      const { ticks } = driveCrisis(st, east, west, rng, log);
      crises++;
      if (ticks >= 2) multiTick++;
    }
    expect(multiTick / crises).toBeGreaterThanOrEqual(0.3);
  });

  it("crisis length is bounded — stands resolve or escape within a hard tick cap", () => {
    for (let i = 0; i < 10; i++) {
      const { st, east, west } = crisisFixture({
        attackerMomentum: 50,
        defenderForce: 50,
        defenderStats: { balance: 85, mental: 85 },
      });
      const log: BoutLogEntry[] = [];
      const rng = new SeededRNG(`cap-${i}`);
      const { outcome, ticks } = driveCrisis(st, east, west, rng, log, 25);
      // Every crisis terminates one way or another well inside the bout clock.
      expect(outcome?.winner !== undefined || outcome?.escaped === true).toBe(true);
      expect(ticks).toBeLessThanOrEqual(25);
    }
  });
});

describe("edge crisis — escapes exist at production-scale pressure", () => {
  it("a resilient defender escapes some force-parity crises", () => {
    let escapes = 0;
    const N = 40;
    for (let i = 0; i < N; i++) {
      const { st, east, west } = crisisFixture({
        attackerMomentum: 45,
        defenderForce: 45,
        defenderAngle: 0.15,
        defenderStats: { balance: 80, mental: 80, technique: 70 },
      });
      const log: BoutLogEntry[] = [];
      const rng = new SeededRNG(`esc-${i}`);
      const { outcome } = driveCrisis(st, east, west, rng, log);
      if (outcome?.escaped) escapes++;
    }
    // Rare but real: nonzero, and far from automatic.
    expect(escapes).toBeGreaterThan(0);
    expect(escapes).toBeLessThan(N * 0.95);
  });

  it("defender mental+balance quality increases escape frequency at production pressure", () => {
    const countEscapes = (stats: Record<string, number>, seedStem: string) => {
      let escapes = 0;
      for (let i = 0; i < 40; i++) {
        const { st, east, west } = crisisFixture({
          attackerMomentum: 45,
          defenderForce: 45,
          defenderAngle: 0.12,
          defenderStats: stats,
        });
        const log: BoutLogEntry[] = [];
        const rng = new SeededRNG(`${seedStem}-${i}`);
        const { outcome } = driveCrisis(st, east, west, rng, log);
        if (outcome?.escaped) escapes++;
      }
      return escapes;
    };
    const strong = countEscapes({ balance: 85, mental: 85, technique: 75 }, "strong");
    const weak = countEscapes({ balance: 25, mental: 25, technique: 30 }, "weak");
    expect(strong).toBeGreaterThan(weak);
  });

  it("defensive-archetype edgeEscapeBonus increases escapes at production-scale pressure", () => {
    const countEscapes = (bonus: number, seedStem: string) => {
      let escapes = 0;
      for (let i = 0; i < 40; i++) {
        const { st, east, west } = crisisFixture({
          attackerMomentum: 45,
          defenderForce: 45,
          defenderAngle: 0.12,
          defenderStats: { balance: 70, mental: 70, technique: 65 },
          defenderEdgeEscapeBonus: bonus,
        });
        const log: BoutLogEntry[] = [];
        const rng = new SeededRNG(`${seedStem}-${i}`);
        const { outcome } = driveCrisis(st, east, west, rng, log);
        if (outcome?.escaped) escapes++;
      }
      return escapes;
    };
    const defensive = countEscapes(15, "arch-def");
    const neutral = countEscapes(0, "arch-neu");
    expect(defensive).toBeGreaterThan(neutral);
  });

  it("attacker edgeFinishBonus suppresses escapes at production-scale pressure", () => {
    const countEscapes = (bonus: number, seedStem: string) => {
      let escapes = 0;
      for (let i = 0; i < 40; i++) {
        const { st, east, west } = crisisFixture({
          attackerMomentum: 45,
          defenderForce: 45,
          defenderAngle: 0.12,
          defenderStats: { balance: 70, mental: 70, technique: 65 },
          attackerEdgeFinishBonus: bonus,
        });
        const log: BoutLogEntry[] = [];
        const rng = new SeededRNG(`${seedStem}-${i}`);
        const { outcome } = driveCrisis(st, east, west, rng, log);
        if (outcome?.escaped) escapes++;
      }
      return escapes;
    };
    const strongFinisher = countEscapes(12, "fin-strong");
    const weakFinisher = countEscapes(-12, "fin-weak");
    expect(weakFinisher).toBeGreaterThan(strongFinisher);
  });
});

describe("edge crisis — log shape supports downstream consumers", () => {
  it("a rope-ending crisis produces exactly one terminal entry with monotonic tick progression", () => {
    let checked = 0;
    for (let i = 0; i < 30 && checked < 8; i++) {
      const { st, east, west } = crisisFixture({
        attackerMomentum: 65,
        defenderForce: 35,
      });
      const log: BoutLogEntry[] = [];
      const rng = new SeededRNG(`shape-${i}`);
      const { outcome } = driveCrisis(st, east, west, rng, log);
      if (!outcome?.winner) continue; // escapes don't test the terminal-entry shape
      checked++;
      const entries = log.filter((e) => e.phase === "edge_crisis");
      expect(entries.length).toBeGreaterThan(0);
      // Terminal entries are distinguishable and unique — downstream officiating
      // (monoii, missedCall) keys on exactly one rope-ending entry per crisis.
      const terminals = entries.filter((e) => e.data?.forced === true);
      expect(terminals.length).toBe(1);
      // Tick progression is monotonic — intermediate entries never masquerade
      // as repeated independent finishes.
      const ticks = entries.map((e) => (e.data?.ticksInCrisis as number) ?? 0);
      for (let t = 1; t < ticks.length; t++) {
        expect(ticks[t]).toBeGreaterThan(ticks[t - 1]);
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe("edge crisis — escape aftermath", () => {
  function firstEscapeDrive(prev: "push_battle" | "belt_battle") {
    const escapes: Array<{ st: EngineStateV2 }> = [];
    for (let i = 0; i < 60 && escapes.length < 4; i++) {
      const { st, east, west } = crisisFixture({
        attackerMomentum: 45,
        defenderForce: 45,
        defenderAngle: 0.15,
        defenderStats: { balance: 80, mental: 80, technique: 70 },
        prev,
        belt: prev === "belt_battle" ? makeBeltBattleState() : undefined,
      });
      const log: BoutLogEntry[] = [];
      const rng = new SeededRNG(`after-${prev}-${i}`);
      const { outcome } = driveCrisis(st, east, west, rng, log);
      if (outcome?.escaped) escapes.push({ st });
    }
    return escapes;
  }

  it("escape moves the defender far enough inward to avoid instant re-entry", () => {
    const escapes = firstEscapeDrive("push_battle");
    // At least one escape must exist to evaluate — zero escapes is itself the failure.
    expect(escapes.length).toBeGreaterThan(0);
    for (const { st } of escapes) {
      expect(st.phase.tag).not.toBe("edge_crisis");
      const push = pushStateAfterEscape(st);
      expect(Math.abs(push.westLeadFoot)).toBeLessThan(EDGE_THRESHOLD);
    }
  });

  it("escape restores the correct prior phase with reduced attacker momentum", () => {
    for (const prev of ["push_battle", "belt_battle"] as const) {
      const escapes = firstEscapeDrive(prev);
      expect(escapes.length).toBeGreaterThan(0);
      for (const { st } of escapes) {
        expect(st.phase.tag).toBe(prev);
        const push = pushStateAfterEscape(st);
        // Entry momentum was 45 — the attacker must lose drive through the escape.
        expect(push.eastMomentum).toBeLessThan(45);
      }
    }
  });
});
