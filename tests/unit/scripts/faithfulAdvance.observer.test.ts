import { describe, it, expect } from "vitest";
import { advanceDaysFaithful } from "../../../scripts/lib/faithfulAdvance";
import { setupSimWorld } from "../../../scripts/lib/simSetup";
import type { WorldState } from "@/engine/types/world";

/**
 * Measurement-harness observer contract (T0/D26 probe infrastructure).
 *
 * The probes observe at daily resolution while driving in 7-day faithful
 * chunks. This pins the exact callback semantics: once per advanced day,
 * dayIndexGlobal strictly +1 per callback, final observed reference is the
 * returned world — and the freeze guard: when `gameOver` halts consumption
 * (`advanceOneDay` early-returns the unchanged world), the harness must throw
 * an instrumentation error rather than deliver repeated frozen callbacks that
 * would silently corrupt daily-resolution measurement.
 */

describe("advanceDaysFaithful observer contract", () => {
  it("fires exactly once per advanced day with strictly incrementing dayIndexGlobal", async () => {
    const world0 = await setupSimWorld("faithful-observer-red");
    const seen: number[] = [];
    const refs: WorldState[] = [];
    const finalWorld = advanceDaysFaithful(world0, 3, {
      onDay: (w) => {
        seen.push(w.dayIndexGlobal);
        refs.push(w);
      },
    });
    expect(seen.length).toBe(3);
    for (let i = 1; i < seen.length; i++) {
      expect(seen[i] - seen[i - 1]).toBe(1);
    }
    // The final observed world reference is exactly the returned final world.
    expect(refs[refs.length - 1]).toBe(finalWorld);
  });

  it("zero-day advance fires no callback", async () => {
    const world0 = await setupSimWorld("faithful-observer-red");
    let fired = 0;
    const out = advanceDaysFaithful(world0, 0, { onDay: () => fired++ });
    expect(fired).toBe(0);
    expect(out).toBe(world0);
  });

  it("frozen world (gameOver) throws an instrumentation error instead of non-incrementing callbacks", async () => {
    const world0 = await setupSimWorld("faithful-observer-red");
    const frozen: WorldState = {
      ...world0,
      gameOver: { reason: "test", oyakataName: "test", year: world0.year },
    };
    let fired = 0;
    expect(() =>
      advanceDaysFaithful(frozen, 1, { onDay: () => fired++ })
    ).toThrow(/dayIndexGlobal|instrumentation|frozen/i);
  });
});
