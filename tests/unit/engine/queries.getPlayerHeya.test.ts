import { describe, it, expect } from "vitest";
import { getPlayerHeya } from "@/engine/core/queries";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import { makeMockWorld } from "@tests/unit/engine/utils";
import { createHeyaFixture as makeMockHeya } from "@tests/helpers/utils/factoryCore";

function makeWorld(playerHeyaId?: string, heyas?: Map<string, Heya>): WorldState {
  return makeMockWorld({
    playerHeyaId,
    heyas: heyas ?? new Map(),
  });
}

describe("getPlayerHeya", () => {
  it("returns the player's heya when playerHeyaId is set", () => {
    const heya = makeMockHeya("h1", { id: "h1", name: "Test Heya" });
    const world = makeWorld("h1", new Map([["h1", heya]]));
    expect(getPlayerHeya(world)).toBe(heya);
  });

  it("returns undefined when playerHeyaId is not set", () => {
    const world = makeWorld(undefined, new Map());
    expect(getPlayerHeya(world)).toBeUndefined();
  });

  it("returns undefined when heya not found", () => {
    const world = makeWorld("nonexistent", new Map());
    expect(getPlayerHeya(world)).toBeUndefined();
  });
});
