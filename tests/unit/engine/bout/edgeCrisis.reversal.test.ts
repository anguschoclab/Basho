/**
 * edgeCrisis.reversal.test.ts — D13 architectural contract tests for edge
 * reversal (utchari) semantics.
 *
 * Target semantics:
 *  - real utchari is the edge defender WINNING by pivot throw at the rope —
 *    a genuine reversal path must exist in which the crisis-side defender
 *    becomes the winner;
 *  - a FAILED defensive stand is never labeled utchari (the legacy branch in
 *    classifyEdgeExitKimarite inverts the meaning);
 *  - reversal techniques are edge-bound: a center-ring belt collapse must
 *    never produce utchari/yobimodoshi/ushiromotare merely because the winner
 *    is off balance (today the desperation gate opens at 2.275m — mid-ring);
 *  - edge-proximate desperation still unlocks the reversal tail (guard).
 *
 * RED verification: defender-side crisis wins are impossible today (the
 * winner is always the attacker), the failed-escape branch deterministically
 * returns utchari once ticksInCrisis >= 3, and the mid-ring desperation gate
 * admits utchari — all three core tests fail on current code.
 */
import { describe, it, expect } from "vitest";
import { tickEdgeCrisis, buildEdgeCrisis } from "@/engine/bout/physics/edgeCrisis";
import {
  classifyEdgeExitKimarite,
  classifyBeltFallKimarite,
} from "@/engine/bout/boutSpatial";
import { makeEngineStateV2, makePhysicalBody, makePushBattleState, makeBeltBattleState } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import { SeededRNG } from "@/engine/core/rng";
import { EDGE_THRESHOLD } from "@/engine/types/combat-spatial";
import type { EngineStateV2 } from "@/engine/types/combat-spatial";
import type { BoutLogEntry } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";
import type { KimariteId } from "@/engine/types/combat";
import type { Side } from "@/engine/types/banzuke";

function profileOverrides() {
  return {
    archetypeBehavior: {
      tachiaiSpeedBonus: 0,
      lateralMovementBonus: 0,
      edgeEscapeBonus: 0,
      beltTorqueBonus: 0,
      pushVelocityBonus: 0,
    },
    bodyTypeBehavior: {
      tachiaiSpeedBonus: 0,
      lateralMovementBonus: 0,
      beltTorqueBonus: 0,
      pushVelocityBonus: 0,
      edgeFinishBonus: 0,
    },
  };
}

/** West crisis-side defender at the west rope, belt-origin crisis. */
function beltCrisisFixture(o: {
  attackerMomentum?: number;
  defenderForce?: number;
  defenderAngle?: number;
  defenderStats?: Record<string, number>;
  torqueEast?: number;
  torqueWest?: number;
}): { st: EngineStateV2; east: Rikishi; west: Rikishi } {
  const west = mockRikishi("west", {
    stats: {
      power: 50, speed: 50, balance: 50, mental: 50, technique: 50, stamina: 90,
      ...(o.defenderStats ?? {}),
    },
    combatProfile: profileOverrides(),
  });
  const east = mockRikishi("east", {
    stats: { power: 50, speed: 50, balance: 50, mental: 50, technique: 50, stamina: 90 },
    combatProfile: profileOverrides(),
  });
  const foot = EDGE_THRESHOLD + 0.05;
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
  const belt = makeBeltBattleState({
    torqueEast: o.torqueEast ?? 30,
    torqueWest: o.torqueWest ?? 15,
  });
  st.phase = buildEdgeCrisis("west", push, belt, "belt_battle", st);
  return { st, east, west };
}

describe("edge reversal — genuine utchari path", () => {
  it("a high-angle pivot at the rope can reverse into a defender-side utchari", () => {
    let reversals = 0;
    for (let i = 0; i < 60; i++) {
      const { st, east, west } = beltCrisisFixture({
        attackerMomentum: 60,
        defenderForce: 40,
        defenderAngle: 0.35,
        defenderStats: { technique: 85, balance: 80, mental: 75 },
      });
      const log: BoutLogEntry[] = [];
      const rng = new SeededRNG(`rev-${i}`);
      let outcome: { winner?: Side; kimarite?: KimariteId; escaped?: true } | undefined;
      for (let t = 0; t < 20; t++) {
        outcome = tickEdgeCrisis(rng, east, west, st, log);
        if (outcome?.winner || outcome?.escaped) break;
      }
      // west is the crisis-side defender; a reversal means the DEFENDER wins.
      if (outcome?.winner === "west" && outcome.kimarite === "utchari") reversals++;
    }
    expect(reversals).toBeGreaterThan(0);
  });

  it("the crisis-side defender never wins by force-out classification in the attacker's direction", () => {
    // Sanity guard on the reversal contract: when the defender wins at the
    // rope it must be through a reversal technique, not a mirrored force-out.
    const reversalFamily = new Set(["utchari", "yobimodoshi", "ushiromotare"]);
    for (let i = 0; i < 60; i++) {
      const { st, east, west } = beltCrisisFixture({
        attackerMomentum: 60,
        defenderForce: 40,
        defenderAngle: 0.35,
        defenderStats: { technique: 85, balance: 80, mental: 75 },
      });
      const log: BoutLogEntry[] = [];
      const rng = new SeededRNG(`revf-${i}`);
      let outcome: { winner?: Side; kimarite?: KimariteId; escaped?: true } | undefined;
      for (let t = 0; t < 20; t++) {
        outcome = tickEdgeCrisis(rng, east, west, st, log);
        if (outcome?.winner || outcome?.escaped) break;
      }
      if (outcome?.winner === "west") {
        expect(reversalFamily.has(outcome.kimarite as string)).toBe(true);
      }
    }
  });
});

describe("edge reversal — failed stands are never utchari", () => {
  it("classifyEdgeExitKimarite never returns utchari for a losing defender", () => {
    for (let i = 0; i < 30; i++) {
      const { st } = beltCrisisFixture({ defenderAngle: 0.5 });
      if (st.phase.tag !== "edge_crisis") throw new Error("fixture must be in crisis");
      // Satisfy the legacy branch conditions: high angle, long crisis — this
      // is exactly the situation the inverted branch mislabels today.
      st.phase.crisis.ticksInCrisis = 5;
      const rng = new SeededRNG(`cls-${i}`);
      const kimarite = classifyEdgeExitKimarite(st.phase.crisis, st, rng);
      expect(kimarite).not.toBe("utchari");
    }
  });
});

describe("edge reversal — reversal techniques are edge-bound", () => {
  function beltFallDraws(winnerFootX: number, winnerCog: number, count: number) {
    const counts = new Map<string, number>();
    for (let i = 0; i < count; i++) {
      // east is the winner (west fell); east's own posture/position is what
      // the desperation gate reads.
      const east = makePhysicalBody({
        x: winnerFootX,
        leadingFootX: winnerFootX,
        cogOffset: winnerCog,
      });
      const west = makePhysicalBody({ x: -1.0, leadingFootX: -1.0, cogOffset: 0.5 });
      const st = makeEngineStateV2({ east, west });
      const belt = makeBeltBattleState();
      st.phase = { tag: "belt_battle", state: belt, push: makePushBattleState() };
      const rng = new SeededRNG(`bf-${winnerFootX}-${i}`);
      const kimarite = classifyBeltFallKimarite(belt, st, "west", rng);
      counts.set(kimarite, (counts.get(kimarite) ?? 0) + 1);
    }
    return counts;
  }

  it("a center-ring belt collapse never produces the edge-reversal tail", () => {
    // Winner off-balance (cog beyond footSpread/3) but mid-ring at |x| = 1.0 —
    // posture desperation without any rope involvement.
    const counts = beltFallDraws(1.0, 0.3, 400);
    expect(counts.get("utchari") ?? 0).toBe(0);
    expect(counts.get("yobimodoshi") ?? 0).toBe(0);
    expect(counts.get("ushiromotare") ?? 0).toBe(0);
  });

  it("edge-proximate desperation still allows the reversal tail (guard)", () => {
    // Winner backing over the rope themselves at |x| = 3.9 — the reversal
    // tail is physically plausible here and must remain reachable.
    const counts = beltFallDraws(EDGE_THRESHOLD + 0.1, 0.3, 400);
    const tail =
      (counts.get("utchari") ?? 0) +
      (counts.get("yobimodoshi") ?? 0) +
      (counts.get("ushiromotare") ?? 0);
    expect(tail).toBeGreaterThan(0);
  });
});
