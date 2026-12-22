import { describe, it, expect } from "vitest";
import { onBoutResolved } from "@/engine/narrative/rivalry/bout";
import {
  createRivalryAccumulator,
  makeRivalryKey,
} from "@/engine/narrative/rivalry/state";
import { createRikishiFixture, createWorldFixture } from "@tests/helpers/utils/factoryCore";
import type { WorldState } from "@/engine/types/world";
import type { BoutResult } from "@/engine/types/basho";

/**
 * D12 — rivalry delta-accumulation contracts.
 *
 * The measured defect: onBoutResolved copies the entire pair dictionary per
 * bout ({ ...state.pairs }, ~7.7k keys after one sim year) because the
 * resolver wholesale-replaces narrative segment keys — quadratic-in-time
 * scaling at ~48% of diagnostic CPU. The structural fix is the loop-carried
 * accumulator: the hook writes key-level deltas (O(1)) and the day loop
 * flushes one merged copy at day end.
 *
 * Byte-equivalence argument these tests pin piecewise:
 *  - pair writes within a day are key-disjoint from same-day reads (a pair
 *    only updates when it fights, and a pair fights at most once per day),
 *    so deferring application cannot change any observed value;
 *  - heya pairs DO receive multiple same-day updates, so the accumulator
 *    must read-your-writes or heat increments are lost;
 *  - events are bout-level and must still fire per bout in order.
 */

function baseWorld(): WorldState {
  const east = createRikishiFixture("r-east", { shikona: "Eastho", heyaId: "heya-1" });
  const west = createRikishiFixture("r-west", { shikona: "Westzan", heyaId: "heya-2" });
  const north = createRikishiFixture("r-north", { shikona: "Northama", heyaId: "heya-1" });
  const south = createRikishiFixture("r-south", { shikona: "Southake", heyaId: "heya-3" });
  return createWorldFixture({
    rikishi: new Map([
      [east.id, east],
      [west.id, west],
      [north.id, north],
      [south.id, south],
    ]),
    activeRikishiIds: new Set([east.id, west.id, north.id, south.id]),
    calendar: undefined,
  });
}

function boutResult(overrides: Partial<BoutResult> = {}): BoutResult {
  return {
    boutId: "rb-bout",
    winner: "east",
    winnerRikishiId: "r-east",
    loserRikishiId: "r-west",
    winnerHeyaId: "heya-1",
    loserHeyaId: "heya-2",
    kimarite: "yorikiri",
    upset: false,
    log: [],
    ...overrides,
  } as BoutResult;
}

describe("rivalry delta accumulation (D12)", () => {
  it("hook with accumulator writes the delta to the accumulator, NOT the impact narrative channel (T-D12-A)", () => {
    const world = baseWorld();
    const acc = createRivalryAccumulator();
    const impact = onBoutResolved(world, { result: boutResult(), day: 5 }, acc);
    const key = makeRivalryKey("r-east", "r-west");

    // The delta lands in the accumulator with real content
    expect(acc.pairs[key]).toBeDefined();
    expect(acc.pairs[key].meetings).toBe(1);

    // The impact must NOT carry the full-copy narrative write — that copy is
    // the measured quadratic cost. Events/other channels may still be present.
    const narrativeUpdates = (impact as { narrativeUpdates?: { rivalriesState?: unknown } })
      .narrativeUpdates;
    expect(narrativeUpdates?.rivalriesState).toBeUndefined();
  });

  it("heat-spike events still fire per bout when accumulating (T-D12-B)", () => {
    // Seed a pair just below the first spike threshold (25); a title-stakes
    // upset crosses it. The events must ride the per-bout impact even though
    // the pair write is deferred — events are bout-ordered output.
    const key = makeRivalryKey("r-east", "r-west");
    const world = baseWorld();
    const seededPair = {
      key,
      aId: "r-east",
      bId: "r-west",
      heat: 20,
      meetings: 3,
      lastMetWeek: 0,
      aWins: 1,
      bWins: 2,
      sameHeya: false,
    };
    (world.narrative as { rivalriesState?: unknown }).rivalriesState = {
      version: "1.0.0",
      pairs: { [key]: seededPair },
    };
    const acc = createRivalryAccumulator();
    const impact = onBoutResolved(
      world,
      { result: boutResult({ isTitleStakes: true, upset: true, isKinboshi: true }), day: 5 },
      acc
    );
    const events = (impact as { events?: Array<{ type?: string }> }).events ?? [];
    // threshold may or may not cross depending on exact gain arithmetic —
    // the contract is that IF the pair heats past a threshold, the event is
    // present in the SAME bout's impact rather than deferred to the flush.
    const updatedHeat = acc.pairs[key]?.heat ?? 20;
    const crossed = [25, 50, 75].some((t) => 20 <= t && updatedHeat > t);
    expect(events.some((e) => e.type === "RIVALRY_HEAT_SPIKE")).toBe(crossed);
  });

  it("heya pairs read-your-writes: two same-heya bouts accumulate heat twice (T-D12-C)", () => {
    const world = baseWorld();
    const acc = createRivalryAccumulator();
    // bout 1: heya-1 beats heya-2
    onBoutResolved(world, { result: boutResult(), day: 5 }, acc);
    // bout 2: heya-1 (north) beats heya-3 (south) — different heya pair key
    onBoutResolved(
      world,
      {
        result: boutResult({
          winnerRikishiId: "r-north",
          loserRikishiId: "r-south",
          winnerHeyaId: "heya-1",
          loserHeyaId: "heya-3",
        }),
        day: 5,
      },
      acc
    );
    // bout 3: heya-2 beats heya-1 — SAME heya pair as bout 1 reversed — the
    // accumulator must merge, not restart from base state
    onBoutResolved(
      world,
      {
        result: boutResult({
          winnerRikishiId: "r-west",
          loserRikishiId: "r-east",
          winnerHeyaId: "heya-2",
          loserHeyaId: "heya-1",
        }),
        day: 5,
      },
      acc
    );
    const hKey = makeRivalryKey("heya-1", "heya-2");
    const hPair = acc.heyaPairs[hKey];
    expect(hPair).toBeDefined();
    // two bouts on this heya pair: heat gained twice, one win per side
    expect(hPair.aWins + hPair.bWins).toBe(2);
    expect(hPair.heat).toBeGreaterThan(0);
    // independent regression check: a single-bout gain is smaller
    const soloAcc = createRivalryAccumulator();
    onBoutResolved(world, { result: boutResult(), day: 5 }, soloAcc);
    expect(hPair.heat).toBeGreaterThan(soloAcc.heyaPairs[hKey]?.heat ?? 0);
  });

  it("disjoint rikishi pairs all land in the accumulator (T-D12-D)", () => {
    const world = baseWorld();
    const acc = createRivalryAccumulator();
    onBoutResolved(world, { result: boutResult(), day: 5 }, acc);
    onBoutResolved(
      world,
      {
        result: boutResult({ winnerRikishiId: "r-north", loserRikishiId: "r-south" }),
        day: 5,
      },
      acc
    );
    expect(Object.keys(acc.pairs).sort()).toEqual(
      [makeRivalryKey("r-east", "r-west"), makeRivalryKey("r-north", "r-south")].sort()
    );
  });

  it("hook WITHOUT accumulator preserves the legacy full-copy impact (no-accumulator regression pin)", () => {
    const world = baseWorld();
    const impact = onBoutResolved(world, { result: boutResult(), day: 5 });
    const narrativeUpdates = (impact as { narrativeUpdates?: { rivalriesState?: { pairs?: Record<string, unknown> } } })
      .narrativeUpdates;
    // legacy path still writes the whole rivalriesState through the impact
    expect(narrativeUpdates?.rivalriesState?.pairs).toBeDefined();
  });
});
