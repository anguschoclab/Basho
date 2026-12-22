/**
 * battleShared.characterization.test.ts
 * =====================================
 * Focused numeric characterization for the step-sequencing shared by
 * tickBeltBattle and tickPushBattle — written BEFORE the battleShared.ts
 * extraction (messiness-audit dedup, Step 1). Pins, through the public tick
 * API:
 *
 *   (a) exact per-tick bout-fatigue accumulation for fixed stamina values
 *   (b) lateral integrate/clamp/decay numeric outcomes on seeded states
 *   (c) kimarite-attempt success/failure sequencing for fixed seeds
 *
 * Must pass byte-identical before AND after the extraction — any drift is a
 * behavioral regression, since the extraction is a pure refactor.
 */
import { describe, it, expect } from "vitest";
import { SeededRNG } from "@/engine/core/rng";
import { resolveTachiaiV2 } from "@/engine/bout/physics/tachiai";
import { tickBeltBattle } from "@/engine/bout/physics/tickBeltBattle";
import { tickPushBattle } from "@/engine/bout/physics/tickPushBattle";
import { initEngineStateV2 } from "@/engine/bout/physics/initState";
import type { BoutContext } from "@/engine/bout/boutUtils";
import type { EngineStateV2 } from "@/engine/types/combat-spatial";
import type { BoutLogEntry } from "@/engine/types/basho";
import type { Rikishi } from "@/engine/types/rikishi";
import { createRikishiFixture } from "@tests/helpers/utils/factoryCore";

const meta = { tone: "classic", drift: {} };

function makeBout(): BoutContext {
  return { id: "bout-bs", day: 1, rikishiEastId: "r-east", rikishiWestId: "r-west" };
}

function enterBattle(
  seed: string,
  east: Rikishi,
  west: Rikishi
): { st: EngineStateV2; boutLog: BoutLogEntry[]; rng: SeededRNG } {
  const bout = makeBout();
  const st = initEngineStateV2(bout, east, west);
  const boutLog: BoutLogEntry[] = [];
  const rng = new SeededRNG(seed);
  resolveTachiaiV2(rng, bout, east, west, st, boutLog);
  return { st, boutLog, rng };
}

function tickOnce(
  rng: SeededRNG,
  east: Rikishi,
  west: Rikishi,
  st: EngineStateV2,
  boutLog: BoutLogEntry[]
) {
  if (st.phase.tag === "belt_battle")
    return tickBeltBattle(rng, east, west, st, boutLog, "makuuchi", meta);
  if (st.phase.tag === "push_battle")
    return tickPushBattle(rng, east, west, st, boutLog, "makuuchi", meta);
  return null;
}

describe("shared fatigue accumulation — exact per-tick increments", () => {
  it("pins increments for fixed stamina spread across 5 ticks", () => {
    const east = createRikishiFixture("r-east", { stats: { power: 60, speed: 50, stamina: 80 } });
    const west = createRikishiFixture("r-west", { stats: { power: 55, speed: 50, stamina: 25 } });
    const { st, boutLog, rng } = enterBattle("fatigue-pin", east, west);

    const series: Array<{ tick: number; east: number; west: number }> = [];
    for (let i = 0; i < 5; i++) {
      tickOnce(rng, east, west, st, boutLog);
      series.push({ tick: st.tick, east: st.east.boutFatigue, west: st.west.boutFatigue });
      if (st.phase.tag === "resolved" || st.phase.tag === "edge_crisis") break;
    }
    expect(series).toMatchSnapshot();
  });
});

describe("shared lateral integrate/clamp/decay — numeric outcomes", () => {
  it("pins positions and lateral velocities after 6 ticks of a push battle", () => {
    const east = createRikishiFixture("r-east", { style: "oshi", stats: { power: 88, speed: 35, balance: 55 } });
    const west = createRikishiFixture("r-west", { style: "oshi", stats: { power: 42, speed: 78, balance: 55 } });
    const { st, boutLog, rng } = enterBattle("lateral-pin-push", east, west);

    const positions: Array<Record<string, number>> = [];
    for (let i = 0; i < 6; i++) {
      tickOnce(rng, east, west, st, boutLog);
      positions.push({
        ex: st.east.x,
        ez: st.east.z,
        evx: st.east.velocityX,
        evz: st.east.velocityZ,
        wx: st.west.x,
        wz: st.west.z,
        wvx: st.west.velocityX,
        wvz: st.west.velocityZ,
      });
      if (st.phase.tag === "resolved" || st.phase.tag === "edge_crisis") break;
    }
    expect(st.phase.tag).toMatchSnapshot();
    expect(positions).toMatchSnapshot();
  });

  it("pins positions and lateral velocities after 6 ticks of a belt battle", () => {
    const east = createRikishiFixture("r-east", { style: "yotsu", stats: { power: 72, speed: 40, technique: 80 } });
    const west = createRikishiFixture("r-west", { style: "yotsu", stats: { power: 70, speed: 45, technique: 76 } });
    const { st, boutLog, rng } = enterBattle("lateral-pin-belt", east, west);

    const positions: Array<Record<string, number>> = [];
    for (let i = 0; i < 6; i++) {
      tickOnce(rng, east, west, st, boutLog);
      positions.push({
        ex: st.east.x,
        ez: st.east.z,
        evz: st.east.velocityZ,
        wx: st.west.x,
        wz: st.west.z,
        wvz: st.west.velocityZ,
      });
      if (st.phase.tag === "resolved" || st.phase.tag === "edge_crisis") break;
    }
    expect(st.phase.tag).toMatchSnapshot();
    expect(positions).toMatchSnapshot();
  });
});

describe("shared kimarite-attempt sequencing — fixed seeds", () => {
  it("pins the attempt/outcome sequence for a fixed seeded battle", () => {
    const east = createRikishiFixture("r-east", { stats: { power: 80, technique: 85, speed: 60 } });
    const west = createRikishiFixture("r-west", { stats: { power: 50, technique: 40, speed: 45 } });
    const outcomes: unknown[] = [];
    for (const seed of ["kima-1", "kima-2", "kima-3"]) {
      const { st, boutLog, rng } = enterBattle(seed, east, west);
      const results: unknown[] = [];
      for (let i = 0; i < 20; i++) {
        results.push(tickOnce(rng, east, west, st, boutLog) ?? null);
        if (st.phase.tag === "resolved" || st.phase.tag === "edge_crisis") break;
      }
      outcomes.push({ seed, results });
    }
    expect(outcomes).toMatchSnapshot();
  });
});
