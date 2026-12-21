/**
 * edgeCrisis.injury.test.ts — D13 architectural contract tests for the
 * edge-crisis in-bout injury path.
 *
 * Validated defect: the injury gate is mathematically dead — injuryRisk maxes
 * at ~(toe/2.0) × ~110 × 0.001 ≈ 0.11 against a 0.15 threshold even at
 * extreme pressure, so the engine's only in-bout injury mechanism can never
 * fire. D5 recalibrates so violent forced-outs injure occasionally while
 * staying rare (real in-bout injuries are infrequent events).
 *
 * RED verification: zero injuries fire today at any pressure, so the nonzero
 * contract fails on current code.
 */
import { describe, it, expect } from "vitest";
import { tickEdgeCrisis, buildEdgeCrisis } from "@/engine/bout/physics/edgeCrisis";
import { makeEngineStateV2, makePhysicalBody, makePushBattleState } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi } from "@tests/helpers/utils/factoryCore";
import { SeededRNG } from "@/engine/core/rng";
import { EDGE_THRESHOLD } from "@/engine/types/combat-spatial";
import type { EngineStateV2 } from "@/engine/types/combat-spatial";
import type { BoutLogEntry } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";

function neutralProfile() {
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

function injuryFixture(attackerMomentum: number, defenderForce: number) {
  const west = mockRikishi("west", {
    stats: { power: 50, speed: 40, balance: 45, mental: 45, technique: 45, stamina: 90 },
    combatProfile: neutralProfile(),
  });
  const east = mockRikishi("east", {
    stats: { power: 70, speed: 55, balance: 55, mental: 55, technique: 55, stamina: 90 },
    combatProfile: neutralProfile(),
  });
  const foot = EDGE_THRESHOLD + 0.05;
  const st = makeEngineStateV2({
    tick: 5,
    east: makePhysicalBody({ x: 2.4, leadingFootX: 2.4 }),
    west: makePhysicalBody({ x: -foot, leadingFootX: -foot }),
  });
  const push = makePushBattleState({
    eastForce: 70,
    westForce: defenderForce,
    eastLeadFoot: 2.4,
    westLeadFoot: -foot,
    eastMomentum: attackerMomentum,
    westMomentum: 40,
  });
  st.phase = buildEdgeCrisis("west", push, undefined, "push_battle", st);
  return { st, east, west };
}

function driveToEnd(st: EngineStateV2, east: Rikishi, west: Rikishi, rng: SeededRNG, log: BoutLogEntry[]) {
  for (let t = 0; t < 20; t++) {
    const outcome = tickEdgeCrisis(rng, east, west, st, log);
    if (outcome?.winner || outcome?.escaped) return outcome;
  }
  return undefined;
}

describe("edge crisis — in-bout injuries are real but rare", () => {
  it("extreme-pressure forced-outs produce injuries at a nonzero rate", () => {
    let endings = 0;
    let injuries = 0;
    for (let i = 0; i < 100; i++) {
      const { st, east, west } = injuryFixture(95, 30);
      const log: BoutLogEntry[] = [];
      const rng = new SeededRNG(`inj-extreme-${i}`);
      const outcome = driveToEnd(st, east, west, rng, log);
      if (outcome?.winner) {
        endings++;
        if (st.inBoutInjury) injuries++;
      }
    }
    expect(endings).toBeGreaterThan(0);
    expect(injuries).toBeGreaterThan(0);
  });

  it("even at maximum pressure, most rope endings do not injure (ceiling)", () => {
    let endings = 0;
    let injuries = 0;
    for (let i = 0; i < 100; i++) {
      const { st, east, west } = injuryFixture(95, 30);
      const log: BoutLogEntry[] = [];
      const rng = new SeededRNG(`inj-ceil-${i}`);
      const outcome = driveToEnd(st, east, west, rng, log);
      if (outcome?.winner) {
        endings++;
        if (st.inBoutInjury) injuries++;
      }
    }
    expect(endings).toBeGreaterThan(0);
    // Real edge injuries are dramatic exceptions, not routine outcomes —
    // even the most violent walkout scenarios stay well under half.
    expect(injuries / endings).toBeLessThan(0.3);
  });

  it("moderate-pressure endings injure strictly less than extreme-pressure endings", () => {
    const countInjuries = (momentum: number, force: number, stem: string) => {
      let injuries = 0;
      let endings = 0;
      for (let i = 0; i < 100; i++) {
        const { st, east, west } = injuryFixture(momentum, force);
        const log: BoutLogEntry[] = [];
        const rng = new SeededRNG(`${stem}-${i}`);
        const outcome = driveToEnd(st, east, west, rng, log);
        if (outcome?.winner) {
          endings++;
          if (st.inBoutInjury) injuries++;
        }
      }
      return endings > 0 ? injuries / endings : 0;
    };
    const extreme = countInjuries(95, 30, "inj-mono-hi");
    const moderate = countInjuries(40, 45, "inj-mono-lo");
    expect(extreme).toBeGreaterThan(moderate);
  });
});
