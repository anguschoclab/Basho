/**
 * battleRace.test.ts — D13 architectural contract tests for the shared
 * collapse-vs-exit race in belt and push battles.
 *
 * Validated structural defects under test:
 *  - torque dominance teleports into edge crisis anywhere on the dohyo
 *    (|torqueAdvantage| > 15 with no positional condition) — center-ring
 *    "rope" endings are spatially incoherent;
 *  - the displacement/instability race ratio is structurally losing
 *    (belt ~7.1 vs ~14.6 needed; push 16.1 square but 11.3 glancing), so
 *    collapse pre-empts genuine rope arrivals;
 *  - instability is one-way damage — cogOffset never recovers when pressure
 *    reverses, so sign-flipping noise guarantees eventual collapse
 *    independent of sustained dominance;
 *  - glancing push engagement reduces displacement but not destabilization.
 *
 * Isolation: the kimarite strategy pool is mocked empty so mid-fight attempts
 * cannot resolve bouts — these tests measure pure physics channels.
 *
 * RED verification: teleport test, spatial-entry invariant, spatial race
 * outcome share, reversal recovery, and glancing consistency all fail on
 * current code. The anti-stalemate timeout ceiling is a guard test that must
 * keep passing after the repair.
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("@/engine/bout/kimarite/kimariteStrategies", async (importOriginal) => {
  const orig = await importOriginal<typeof import("@/engine/bout/kimarite/kimariteStrategies")>();
  return { ...orig, KIMARITE_STRATEGIES: [] };
});

import { tickBeltBattle } from "@/engine/bout/physics/tickBeltBattle";
import { tickPushBattle } from "@/engine/bout/physics/tickPushBattle";
import { resolveBoutPhysics } from "@/engine/bout/boutPhysics";
import { makeEngineStateV2, makePhysicalBody, makePushBattleState, makeBeltBattleState } from "@tests/unit/engine/utils";
import { createRikishiFixture as mockRikishi, createBashoFixture as makeMockBasho } from "@tests/helpers/utils/factoryCore";
import { SeededRNG } from "@/engine/core/rng";
import { EDGE_THRESHOLD } from "@/engine/types/combat-spatial";
import type { EngineStateV2 } from "@/engine/types/combat-spatial";
import type { BoutLogEntry } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";
import type { KimariteId } from "@/engine/types/combat";
import type { Side } from "@/engine/types/banzuke";

const META = { tone: "classic", drift: {} };

type BattleOutcome = { winner?: Side; kimarite?: KimariteId } | undefined;

interface BattleFixtureOpts {
  eastStats?: Record<string, number>;
  westStats?: Record<string, number>;
  eastFoot?: number;
  westFoot?: number;
  tick?: number;
}

function battleRikishi(id: string, stats: Record<string, number> = {}): Rikishi {
  return mockRikishi(id, {
    stats: {
      power: 50,
      speed: 50,
      balance: 50,
      technique: 50,
      mental: 50,
      stamina: 90,
      ...stats,
    },
  });
}

function beltFixture(o: BattleFixtureOpts = {}) {
  const east = battleRikishi("east", o.eastStats);
  const west = battleRikishi("west", o.westStats);
  const eastFoot = o.eastFoot ?? 0.7;
  const westFoot = o.westFoot ?? -0.7;
  const belt = makeBeltBattleState();
  const push = makePushBattleState({
    eastForce: 50,
    westForce: 50,
    eastLeadFoot: eastFoot,
    westLeadFoot: westFoot,
    eastMomentum: 50,
    westMomentum: 50,
  });
  const st = makeEngineStateV2({
    tick: o.tick ?? 5,
    east: makePhysicalBody({ x: eastFoot, leadingFootX: eastFoot }),
    west: makePhysicalBody({ x: westFoot, leadingFootX: westFoot }),
  });
  st.phase = { tag: "belt_battle", state: belt, push };
  return { st, east, west, belt, push };
}

function pushFixture(o: BattleFixtureOpts & { eastForce?: number; westForce?: number; eastLateral?: number; westLateral?: number } = {}) {
  const east = battleRikishi("east", o.eastStats);
  const west = battleRikishi("west", o.westStats);
  const eastFoot = o.eastFoot ?? 0.7;
  const westFoot = o.westFoot ?? -0.7;
  const push = makePushBattleState({
    eastForce: o.eastForce ?? 50,
    westForce: o.westForce ?? 50,
    eastLeadFoot: eastFoot,
    westLeadFoot: westFoot,
    eastMomentum: o.eastForce ?? 50,
    westMomentum: o.westForce ?? 50,
    eastLateral: o.eastLateral ?? 0,
    westLateral: o.westLateral ?? 0,
  });
  const st = makeEngineStateV2({
    tick: o.tick ?? 5,
    east: makePhysicalBody({ x: eastFoot, leadingFootX: eastFoot }),
    west: makePhysicalBody({ x: westFoot, leadingFootX: westFoot }),
  });
  st.phase = { tag: "push_battle", state: push };
  return { st, east, west, push };
}

/** Drive belt ticks until a resolution, a phase change out of belt, or the cap. */
function driveBelt(
  st: EngineStateV2,
  east: Rikishi,
  west: Rikishi,
  rng: SeededRNG,
  log: BoutLogEntry[],
  maxTicks = 80
): BattleOutcome {
  let outcome: BattleOutcome;
  for (let t = 0; t < maxTicks && st.phase.tag === "belt_battle"; t++) {
    st.tick++;
    outcome = tickBeltBattle(rng, east, west, st, log, "makuuchi", META);
    if (outcome?.winner) return outcome;
  }
  return outcome;
}

/** Drive push ticks until a resolution, a phase change out of push, or the cap. */
function drivePush(
  st: EngineStateV2,
  east: Rikishi,
  west: Rikishi,
  rng: SeededRNG,
  log: BoutLogEntry[],
  maxTicks = 80
): BattleOutcome {
  let outcome: BattleOutcome;
  for (let t = 0; t < maxTicks && st.phase.tag === "push_battle"; t++) {
    st.tick++;
    outcome = tickPushBattle(rng, east, west, st, log, "makuuchi", META);
    if (outcome?.winner) return outcome;
  }
  return outcome;
}

describe("battle race — no center-ring crisis teleport", () => {
  it("center-ring torque dominance never enters edge crisis", () => {
    // Overwhelming sustained torque advantage (power 80 vs 40 → torque diff
    // ≈ 19 after the first grip-evolution recompute), both fighters at the
    // shikiri lines. One tick of dominance cannot spatially reach the rope.
    const { st, east, west } = beltFixture({
      eastStats: { power: 80 },
      westStats: { power: 40 },
    });
    const rng = new SeededRNG("tele-1");
    const log: BoutLogEntry[] = [];
    st.tick++;
    tickBeltBattle(rng, east, west, st, log, "makuuchi", META);
    expect(st.phase.tag).not.toBe("edge_crisis");
  });

  it("every belt-crisis entry has the crisis-side foot at the boundary", () => {
    let entries = 0;
    let violations = 0;
    for (let i = 0; i < 30; i++) {
      const { st, east, west } = beltFixture({
        eastStats: { power: 58 + (i % 20) },
        westStats: { power: 38 + ((i * 3) % 12) },
      });
      const log: BoutLogEntry[] = [];
      const rng = new SeededRNG(`inv-${i}`);
      driveBelt(st, east, west, rng, log);
      if (st.phase.tag === "edge_crisis") {
        entries++;
        const side = st.phase.crisis.side;
        const foot =
          side === "east" ? st.phase.savedPush.eastLeadFoot : st.phase.savedPush.westLeadFoot;
        if (Math.abs(foot) < EDGE_THRESHOLD) violations++;
      }
    }
    // The scenarios produce crises — the invariant is not vacuous.
    expect(entries).toBeGreaterThan(0);
    expect(violations).toBe(0);
  });
});

describe("battle race — sustained dominance reaches the rope", () => {
  it("a substantial minority of sustained belt drives reach a spatial rope crisis before collapse", () => {
    let battles = 0;
    let spatialCrises = 0;
    for (let i = 0; i < 40; i++) {
      const { st, east, west } = beltFixture({
        eastStats: { power: 58 + (i % 20), balance: 45 + ((i * 5) % 25) },
        westStats: { power: 38 + ((i * 3) % 12), balance: 45 + ((i * 7) % 25) },
      });
      const log: BoutLogEntry[] = [];
      const rng = new SeededRNG(`race-${i}`);
      driveBelt(st, east, west, rng, log);
      battles++;
      if (st.phase.tag === "edge_crisis") {
        const side = st.phase.crisis.side;
        const foot =
          side === "east" ? st.phase.savedPush.eastLeadFoot : st.phase.savedPush.westLeadFoot;
        if (Math.abs(foot) >= EDGE_THRESHOLD) spatialCrises++;
      }
    }
    // Real belt endings are dominated by force-outs: the rope must be a
    // routine destination for sustained dominance, not a rarity.
    expect(spatialCrises / battles).toBeGreaterThanOrEqual(0.25);
  });

  it("sustained push drives reach the rope even when the defender slips off-axis", () => {
    let battles = 0;
    let spatialCrises = 0;
    for (let i = 0; i < 40; i++) {
      // High-speed defender slips laterally often; dominant attacker force.
      // Force gap > CLINCH_FORCE_DIFF_MAX so the measurement stays in push.
      const { st, east, west } = pushFixture({
        eastForce: 72,
        westForce: 36,
        eastStats: { power: 70, speed: 45 },
        westStats: { power: 40, speed: 85, balance: 55 + (i % 20) },
      });
      const log: BoutLogEntry[] = [];
      const rng = new SeededRNG(`pushrace-${i}`);
      drivePush(st, east, west, rng, log);
      battles++;
      if (st.phase.tag === "edge_crisis") {
        const side = st.phase.crisis.side;
        const foot =
          side === "east" ? st.phase.savedPush.eastLeadFoot : st.phase.savedPush.westLeadFoot;
        if (Math.abs(foot) >= EDGE_THRESHOLD) spatialCrises++;
      }
    }
    expect(spatialCrises / battles).toBeGreaterThanOrEqual(0.2);
  });
});

describe("battle race — instability is reversible under reversed pressure", () => {
  it("pressure reversal erodes the previously pressured fighter's cog instability", () => {
    const { st, east, west } = beltFixture({
      eastStats: { power: 72 },
      westStats: { power: 40 },
    });
    const rng = new SeededRNG("rec-1");
    const log: BoutLogEntry[] = [];
    // East-dominant phase: west instability accumulates.
    for (let t = 0; t < 4; t++) {
      st.tick++;
      tickBeltBattle(rng, east, west, st, log, "makuuchi", META);
    }
    const peakWestCog = st.west.cogOffset;
    expect(peakWestCog).toBeGreaterThan(0);
    // Reverse the dominance — west becomes the stronger belt fighter.
    east.stats.power = 38;
    west.stats.power = 74;
    for (let t = 0; t < 4; t++) {
      st.tick++;
      tickBeltBattle(rng, east, west, st, log, "makuuchi", META);
    }
    // The formerly pressured fighter must regain some stability — damage is
    // not a one-way ratchet independent of who is actually winning.
    expect(st.west.cogOffset).toBeLessThan(peakWestCog);
  });
});

describe("battle race — glancing push consistency", () => {
  function cogAfterOneTick(glancing: boolean): number {
    const { st, east, west } = pushFixture({
      eastForce: 62,
      westForce: 40,
      // Lateral offset diff > 0.3 marks the engagement as glancing.
      eastLateral: glancing ? 0.45 : 0,
      westLateral: 0,
      westStats: { speed: 20 }, // no stochastic slip — isolate the falloff path
    });
    const rng = new SeededRNG("glance-same-seed");
    const log: BoutLogEntry[] = [];
    st.tick++;
    tickPushBattle(rng, east, west, st, log, "makuuchi", META);
    return st.west.cogOffset;
  }

  it("glancing engagement destabilizes less than square engagement at equal force", () => {
    const square = cogAfterOneTick(false);
    const glance = cogAfterOneTick(true);
    expect(square).toBeGreaterThan(0);
    expect(glance).toBeLessThan(square);
  });
});

describe("battle race — anti-stalemate convergence is preserved (guard)", () => {
  it("evenly matched bouts still resolve decisively in the large majority of cases", () => {
    // With the strategy pool empty, resolution must come from pure physics —
    // the strongest test of the deadlock-breaking convergence pressure.
    let timeouts = 0;
    const N = 20;
    for (let i = 0; i < N; i++) {
      const east = battleRikishi(`e-${i}`, { power: 48 + (i % 5), technique: 48 + ((i * 3) % 5) });
      const west = battleRikishi(`w-${i}`, { power: 48 + ((i * 7) % 5), technique: 48 + ((i * 11) % 5) });
      const { result } = resolveBoutPhysics(
        { id: `even-${i}`, day: 1, rikishiEastId: east.id, rikishiWestId: west.id },
        east,
        west,
        makeMockBasho()
      );
      if (result.isTimeout) timeouts++;
    }
    // Loose ceiling: catches a catastrophic return of the pre-drift stalemate
    // regime (~14% hikiwake was the measured disaster; majority-timeout is broken).
    expect(timeouts / N).toBeLessThan(0.3);
  });
});
