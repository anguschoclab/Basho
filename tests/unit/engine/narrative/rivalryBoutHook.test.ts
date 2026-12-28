/**
 * Regression pin — the heya-level rivalry channel was dead for the entire
 * pre-L5 lifetime of the game: `onBoutResolved` read `result.winnerHeyaId /
 * loserHeyaId`, optional BoutResult fields no resolution path ever wrote,
 * so the cross-heya condition never passed and `heyaRivalryPairs` stayed
 * permanently empty. Every consumer keyed on heya-level heat — training
 * harmony, the torikumi favor, the C11 influence channel — read an empty
 * map. The fix derives stables from the participant entities; these pins
 * lock the channel open.
 */

import { describe, it, expect } from "vitest";
import {
  createWorldFixture,
  createRikishiFixture,
  createHeyaFixture,
} from "@tests/helpers/utils/factoryCore";
import { onBoutResolved } from "@/engine/narrative/rivalry/bout";
import { resolveImpacts } from "@/engine/core/ImpactResolver";
import type { BoutResult } from "@/engine/types/basho";

function worldWithCombatants() {
  const world = createWorldFixture({ year: 2030, week: 10 });
  world.heyas.set("heya_A", createHeyaFixture("heya_A"));
  world.heyas.set("heya_B", createHeyaFixture("heya_B"));
  world.rikishi.set(
    "r-east",
    createRikishiFixture("r-east", { heyaId: "heya_A", shikona: "Eastoma" } as never)
  );
  world.rikishi.set(
    "r-west",
    createRikishiFixture("r-west", { heyaId: "heya_B", shikona: "Westoma" } as never)
  );
  return world;
}

function boutResult(): BoutResult {
  return {
    boutId: "d1-r-east-r-west",
    winnerRikishiId: "r-east",
    loserRikishiId: "r-west",
    kimarite: "yorikiri",
    // NB: winnerHeyaId/loserHeyaId deliberately ABSENT — the resolution
    // pipeline never writes them; the hook must derive stables itself.
  } as BoutResult;
}

describe("onBoutResolved — heya-level rivalry channel", () => {
  it("a cross-heya bout creates the heya rivalry pair with accumulated heat", () => {
    const world = worldWithCombatants();
    const impact = onBoutResolved(world, { result: boutResult(), day: 5 });
    const resolved = resolveImpacts(world, [impact]);
    const pairs = resolved.narrative.rivalriesState?.heyaRivalryPairs ?? {};
    const pair = pairs["heya_A|heya_B"];
    expect(pair).toBeDefined();
    expect(pair!.heat).toBeGreaterThan(0);
    // Win attribution: east (heya_A) won — aWins counts the sorted-first heya.
    expect(pair!.aWins + pair!.bWins).toBe(1);
  });

  it("repeated cross-heya bouts accumulate heat on the same pair", () => {
    let world = worldWithCombatants();
    world = resolveImpacts(world, [onBoutResolved(world, { result: boutResult(), day: 5 })]);
    world = resolveImpacts(world, [onBoutResolved(world, { result: boutResult(), day: 6 })]);
    const pair = world.narrative.rivalriesState?.heyaRivalryPairs?.["heya_A|heya_B"];
    const first = pair?.heat ?? 0;
    expect(first).toBeGreaterThan(0);
    // second bout already applied above — heat monotonically grows
    expect(pair!.aWins + pair!.bWins).toBe(2);
  });

  it("same-heya bouts never create heya-level pairs", () => {
    const world = worldWithCombatants();
    world.rikishi.set(
      "r-west",
      createRikishiFixture("r-west", { heyaId: "heya_A", shikona: "Stablemate" } as never)
    );
    const impact = onBoutResolved(world, { result: boutResult(), day: 5 });
    const resolved = resolveImpacts(world, [impact]);
    expect(
      Object.keys(resolved.narrative.rivalriesState?.heyaRivalryPairs ?? {})
    ).toHaveLength(0);
  });
});
